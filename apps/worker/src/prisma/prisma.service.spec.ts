import { PrismaService } from './prisma.service.js';

describe('PrismaService (worker)', () => {
  it('connects on module init', async () => {
    const svc = new PrismaService();
    const connect = vi.spyOn(svc, '$connect').mockResolvedValue(undefined as any);
    await svc.onModuleInit();
    expect(connect).toHaveBeenCalled();
  });

  it('does not crash the worker when the database is unreachable at startup', async () => {
    const svc = new PrismaService();
    vi.spyOn(svc, '$connect').mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(svc.onModuleInit()).resolves.toBeUndefined();
  });

  it('disconnects on module destroy', async () => {
    const svc = new PrismaService();
    const disconnect = vi.spyOn(svc, '$disconnect').mockResolvedValue(undefined as any);
    await svc.onModuleDestroy();
    expect(disconnect).toHaveBeenCalled();
  });
});
