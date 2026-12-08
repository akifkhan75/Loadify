import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { tryAdvisoryLock } from '../common/advisory-lock.js';

@Injectable()
export class SessionCleanupTask {
  private readonly logger = new Logger(SessionCleanupTask.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupExpiredSessions(retentionDays = 30): Promise<{ deletedCount: number }> {
    const release = await tryAdvisoryLock(this.prisma, 'session-cleanup');
    if (!release) return { deletedCount: 0 };

    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    try {
      const result = await this.prisma.session.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: new Date() } },
            { isRevoked: true, createdAt: { lt: cutoff } },
          ],
        },
      });

      if (result.count > 0) {
        this.logger.log(`Cleaned up ${result.count} expired or revoked sessions`);
      }

      return { deletedCount: result.count };
    } catch (error) {
      this.logger.error(`Error cleaning up expired sessions: ${(error as Error).message}`);
      return { deletedCount: 0 };
    } finally {
      await release();
    }
  }
}
