import { NotificationsService } from './notifications.service.js';

function make() {
  const prisma: any = {
    notification: { findMany: vi.fn().mockResolvedValue([{ id: 'n1' }]), count: vi.fn().mockResolvedValue(3), updateMany: vi.fn().mockResolvedValue({ count: 3 }) },
    deviceToken: {
      upsert: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  return { prisma, service: new NotificationsService(prisma) };
}

describe('NotificationsService', () => {
  it("lists only the caller's notifications, newest first, with the unread count", async () => {
    const { prisma, service } = make();
    expect(await service.listMine('acc1')).toEqual({ items: [{ id: 'n1' }], unread: 3 });
    expect(prisma.notification.findMany.mock.calls[0][0]).toMatchObject({ where: { userId: 'acc1' }, orderBy: { createdAt: 'desc' }, take: 50 });
    expect(prisma.notification.count.mock.calls[0][0].where).toEqual({ userId: 'acc1', readAt: null });
  });

  it("marks only the caller's unread notifications read", async () => {
    const { prisma, service } = make();
    expect(await service.markAllRead('acc1')).toEqual({ updated: 3 });
    expect(prisma.notification.updateMany.mock.calls[0][0].where).toEqual({ userId: 'acc1', readAt: null });
  });

  it('registers a device for the caller, moving a token that belonged to someone else', async () => {
    const { prisma, service } = make();
    await service.registerDevice('acc2', 'tok-aaaaaaaaaaaaaaaa', 'android');
    const call = prisma.deviceToken.upsert.mock.calls[0][0];
    expect(call.where).toEqual({ token: 'tok-aaaaaaaaaaaaaaaa' });
    expect(call.update.accountId).toBe('acc2');
    expect(call.create).toMatchObject({ accountId: 'acc2', platform: 'android' });
  });

  it('keeps only the newest ten tokens per account', async () => {
    const { prisma, service } = make();
    prisma.deviceToken.findMany.mockResolvedValue(Array.from({ length: 12 }, (_, i) => ({ id: `d${i}` })));
    await service.registerDevice('acc1', 'tok-aaaaaaaaaaaaaaaa', 'ios');
    expect(prisma.deviceToken.deleteMany.mock.calls[0][0].where.id.in).toEqual(['d10', 'd11']);
  });

  it('lets only the owner unregister a token', async () => {
    const { prisma, service } = make();
    expect(await service.unregisterDevice('acc1', 'tok-aaaaaaaaaaaaaaaa')).toEqual({ removed: 1 });
    expect(prisma.deviceToken.deleteMany.mock.calls[0][0].where).toEqual({ token: 'tok-aaaaaaaaaaaaaaaa', accountId: 'acc1' });
  });
});
