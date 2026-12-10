import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { withAdvisoryLock } from '../common/advisory-lock.js';

/**
 * Prunes old LocationEvent rows to prevent unbounded table growth.
 *
 * GPS breadcrumbs older than the retention period are deleted in batches.
 * For completed/cancelled/failed shipments, events are deleted after
 * RETENTION_DAYS. This keeps the table manageable without losing data
 * for active shipments.
 *
 * Production note: for high-volume deployments, consider partitioning
 * LocationEvent by timestamp or archiving to cold storage instead.
 */
@Injectable()
export class LocationRetentionTask {
  private readonly logger = new Logger(LocationRetentionTask.name);
  private static readonly RETENTION_DAYS = parseInt(process.env.LOCATION_RETENTION_DAYS || '90', 10);
  private static readonly BATCH_SIZE = 5000;

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async pruneOldLocationEvents(): Promise<{ deletedCount: number }> {
    const locked = await withAdvisoryLock(this.prisma, 'location-retention', () => this.prune());
    return locked.ran ? locked.value : { deletedCount: 0 };
  }

  private async prune(): Promise<{ deletedCount: number }> {
    const cutoff = new Date(Date.now() - LocationRetentionTask.RETENTION_DAYS * 24 * 60 * 60 * 1000);
    let totalDeleted = 0;

    try {
      // Delete in batches to avoid long-running transactions
      let batchDeleted: number;
      do {
        const old = await this.prisma.locationEvent.findMany({
          where: {
            timestamp: { lt: cutoff },
            shipment: {
              status: { in: ['DELIVERED', 'CANCELLED', 'FAILED'] },
            },
          },
          select: { id: true },
          take: LocationRetentionTask.BATCH_SIZE,
        });

        if (old.length === 0) break;

        const result = await this.prisma.locationEvent.deleteMany({
          where: { id: { in: old.map((e) => e.id) } },
        });

        batchDeleted = result.count;
        totalDeleted += batchDeleted;
      } while (batchDeleted === LocationRetentionTask.BATCH_SIZE);

      if (totalDeleted > 0) {
        this.logger.log(`Pruned ${totalDeleted} location events older than ${cutoff.toISOString()}`);
      }

      return { deletedCount: totalDeleted };
    } catch (error) {
      this.logger.error(`Error pruning location events: ${(error as Error).message}`);
      return { deletedCount: totalDeleted };
    }
  }
}
