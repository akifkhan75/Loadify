import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationQueueService } from '../queue/notification-queue.service.js';
import { withAdvisoryLock } from '../common/advisory-lock.js';

@Injectable()
export class OutboxRelayTask {
  private readonly logger = new Logger(OutboxRelayTask.name);
  private static readonly BATCH_SIZE = 50;
  private static readonly MAX_RETRIES = 5;
  // A claim older than this is assumed orphaned by a crashed worker and is retried.
  private static readonly STALE_CLAIM_MS = 5 * 60 * 1000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationQueue: NotificationQueueService,
  ) {}

  @Cron(CronExpression.EVERY_5_SECONDS)
  async processOutbox(): Promise<{ processed: number; failed: number }> {
    const locked = await withAdvisoryLock(this.prisma, 'outbox-relay', () => this.relayBatch());
    return locked.ran ? locked.value : { processed: 0, failed: 0 };
  }

  private async relayBatch(): Promise<{ processed: number; failed: number }> {
    let processed = 0;
    let failed = 0;

    try {
      await this.prisma.outboxEvent.updateMany({
        where: {
          status: 'PROCESSING',
          updatedAt: { lt: new Date(Date.now() - OutboxRelayTask.STALE_CLAIM_MS) },
        },
        data: { status: 'PENDING' },
      });

      const pendingEvents = await this.prisma.outboxEvent.findMany({
        where: {
          status: 'PENDING',
          retryCount: { lt: OutboxRelayTask.MAX_RETRIES },
        },
        orderBy: { createdAt: 'asc' },
        take: OutboxRelayTask.BATCH_SIZE,
      });

      if (pendingEvents.length === 0) return { processed: 0, failed: 0 };

      for (const event of pendingEvents) {
        // Optimistic claim: only process if still PENDING
        const claimed = await this.prisma.outboxEvent.updateMany({
          where: { id: event.id, status: 'PENDING' },
          data: { status: 'PROCESSING' },
        });
        if (claimed.count === 0) continue; // Another worker got it

        try {
          await this.dispatch(event);
          await this.prisma.outboxEvent.update({
            where: { id: event.id },
            data: { status: 'COMPLETED', processedAt: new Date() },
          });
          processed++;
        } catch (err) {
          const errorMsg = (err as Error).message;
          this.logger.error(`Outbox event ${event.id} failed: ${errorMsg}`);

          const newRetryCount = event.retryCount + 1;
          await this.prisma.outboxEvent.update({
            where: { id: event.id },
            data: {
              status: newRetryCount >= OutboxRelayTask.MAX_RETRIES ? 'FAILED' : 'PENDING',
              retryCount: newRetryCount,
              error: errorMsg,
            },
          });
          failed++;
        }
      }

      if (processed > 0 || failed > 0) {
        this.logger.log(`Outbox relay: ${processed} processed, ${failed} failed`);
      }
    } catch (err) {
      this.logger.error(`Outbox relay batch error: ${(err as Error).message}`);
    }

    return { processed, failed };
  }

  private async dispatch(event: { id: string; type: string; payload: any }): Promise<void> {
    const payload = event.payload as Record<string, any>;

    switch (event.type) {
      case 'NOTIFICATION_SEND': {
        await this.notificationQueue.enqueue({
          idempotencyKey: `outbox_${event.id}`,
          recipientId: payload.userId,
          channel: 'PUSH',
          title: payload.title || 'Loadify Update',
          body: payload.body || '',
          data: payload,
        });
        break;
      }
      default:
        this.logger.warn(`Unknown outbox event type: ${event.type}`);
    }
  }
}
