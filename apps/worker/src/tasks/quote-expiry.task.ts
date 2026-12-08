import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { withAdvisoryLock } from '../common/advisory-lock.js';

@Injectable()
export class QuoteExpiryTask {
  private readonly logger = new Logger(QuoteExpiryTask.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleExpiredQuotes(): Promise<{ processedCount: number }> {
    const locked = await withAdvisoryLock(this.prisma, 'quote-expiry', () => this.findExpiredQuotes());
    return locked.ran ? locked.value : { processedCount: 0 };
  }

  private async findExpiredQuotes(): Promise<{ processedCount: number }> {
    const now = new Date();
    try {
      // Find quotes that have expired
      const expiredQuotes = await this.prisma.priceQuote.findMany({
        where: {
          expiresAt: {
            lt: now,
          },
        },
        select: {
          id: true,
          shipmentId: true,
          expiresAt: true,
        },
        take: 100, // Batch limit to avoid locking
      });

      if (expiredQuotes.length > 0) {
        this.logger.log(`Found ${expiredQuotes.length} expired price quotes as of ${now.toISOString()}`);
      }

      return { processedCount: expiredQuotes.length };
    } catch (error) {
      this.logger.error(`Error processing expired quotes: ${(error as Error).message}`);
      return { processedCount: 0 };
    }
  }
}
