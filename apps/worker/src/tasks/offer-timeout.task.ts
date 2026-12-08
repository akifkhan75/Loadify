import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { OfferStatus } from '@prisma/client';
import { withAdvisoryLock } from '../common/advisory-lock.js';

@Injectable()
export class OfferTimeoutTask {
  private readonly logger = new Logger(OfferTimeoutTask.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleTimedOutOffers(timeoutMinutes = 15): Promise<{ expiredCount: number }> {
    const locked = await withAdvisoryLock(this.prisma, 'offer-timeout', () => this.expireStaleOffers(timeoutMinutes));
    return locked.ran ? locked.value : { expiredCount: 0 };
  }

  private async expireStaleOffers(timeoutMinutes: number): Promise<{ expiredCount: number }> {
    const cutoff = new Date(Date.now() - timeoutMinutes * 60 * 1000);
    try {
      const result = await this.prisma.offer.updateMany({
        where: {
          status: OfferStatus.PENDING,
          createdAt: {
            lt: cutoff,
          },
        },
        data: {
          status: OfferStatus.EXPIRED,
        },
      });

      if (result.count > 0) {
        this.logger.log(`Expired ${result.count} stale PENDING offers created before ${cutoff.toISOString()}`);
      }

      return { expiredCount: result.count };
    } catch (error) {
      this.logger.error(`Error timing out offers: ${(error as Error).message}`);
      return { expiredCount: 0 };
    }
  }
}
