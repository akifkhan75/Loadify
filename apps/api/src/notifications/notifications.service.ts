import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

const PAGE = 50;
const MAX_TOKENS_PER_ACCOUNT = 10;

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService) {}

  /** The caller's own notifications, newest first. Never anyone else's: the account id comes from the session. */
  async listMine(accountId: string) {
    const [items, unread] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId: accountId },
        orderBy: { createdAt: 'desc' },
        take: PAGE,
        select: { id: true, title: true, body: true, data: true, readAt: true, createdAt: true },
      }),
      this.prisma.notification.count({ where: { userId: accountId, readAt: null } }),
    ]);
    return { items, unread };
  }

  async markAllRead(accountId: string) {
    const res = await this.prisma.notification.updateMany({ where: { userId: accountId, readAt: null }, data: { readAt: new Date() } });
    return { updated: res.count };
  }

  /**
   * Registers a push destination for the caller. If the token was registered by another account (shared or
   * handed-down device) it moves to the caller, so a previous user stops receiving this user's notifications.
   */
  async registerDevice(accountId: string, token: string, platform: string) {
    await this.prisma.deviceToken.upsert({
      where: { token },
      update: { accountId, platform, lastSeenAt: new Date() },
      create: { accountId, token, platform },
    });
    // Keep only the newest tokens per account so abandoned devices cannot accumulate forever.
    const all = await this.prisma.deviceToken.findMany({ where: { accountId }, orderBy: { lastSeenAt: 'desc' }, select: { id: true } });
    if (all.length > MAX_TOKENS_PER_ACCOUNT) {
      await this.prisma.deviceToken.deleteMany({ where: { id: { in: all.slice(MAX_TOKENS_PER_ACCOUNT).map((t) => t.id) } } });
    }
    return { registered: true };
  }

  /** Only the owner can remove a token (a stranger's token string is not enough). */
  async unregisterDevice(accountId: string, token: string) {
    const res = await this.prisma.deviceToken.deleteMany({ where: { token, accountId } });
    return { removed: res.count };
  }
}
