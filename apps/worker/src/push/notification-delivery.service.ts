import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { createPushProvider, safePushData, type PushProvider } from './push-provider.js';

@Injectable()
export class NotificationDeliveryService {
  private readonly logger = new Logger(NotificationDeliveryService.name);
  private readonly provider: PushProvider;

  constructor(private readonly prisma: PrismaService) {
    this.provider = createPushProvider(process.env, (m) => this.logger.warn(m));
  }

  /**
   * Records the notification in the recipient's inbox (always) and pushes it to their devices (when a provider is
   * configured). The stored/pushed data is allow-listed; device tokens are never logged.
   */
  async deliver(n: { recipientId: string; title: string; body: string; data?: Record<string, unknown> }) {
    const data = safePushData(n.data);
    await this.prisma.notification.create({
      data: { userId: n.recipientId, title: n.title.slice(0, 200), body: n.body.slice(0, 1000), data, status: 'COMPLETED' },
    });
    const devices = await this.prisma.deviceToken.findMany({ where: { accountId: n.recipientId }, select: { token: true } });
    if (devices.length === 0) return;
    const result = await this.provider.send(devices.map((d) => d.token), { title: n.title, body: n.body, data });
    if (result.invalidTokens.length > 0) {
      await this.prisma.deviceToken.deleteMany({ where: { token: { in: result.invalidTokens } } });
    }
  }
}
