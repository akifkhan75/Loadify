import { LocationRetentionTask } from './location-retention.task.js';
import { mockAdvisoryLock } from '../testing/lock-mock.js';

describe('LocationRetentionTask', () => {
  let prisma: any;
  let task: LocationRetentionTask;

  beforeEach(() => {
    prisma = { locationEvent: { findMany: vi.fn(), deleteMany: vi.fn() } };
    mockAdvisoryLock(prisma);
    task = new LocationRetentionTask(prisma);
  });

  it('does nothing when another instance holds the lock', async () => {
    mockAdvisoryLock(prisma, false);
    expect(await task.pruneOldLocationEvents()).toEqual({ deletedCount: 0 });
    expect(prisma.locationEvent.findMany).not.toHaveBeenCalled();
  });

  it('only prunes old events of finished shipments, never active ones', async () => {
    prisma.locationEvent.findMany.mockResolvedValue([]);
    await task.pruneOldLocationEvents();
    const where = prisma.locationEvent.findMany.mock.calls[0][0].where;
    expect(where.shipment.status.in.sort()).toEqual(['CANCELLED', 'DELIVERED', 'FAILED']);
    const ageMs = Date.now() - where.timestamp.lt.getTime();
    expect(ageMs).toBeGreaterThan(89 * 24 * 3600 * 1000);
    expect(ageMs).toBeLessThan(91 * 24 * 3600 * 1000);
  });

  it('deletes in batches until a short batch signals completion', async () => {
    const full = Array.from({ length: 5000 }, (_, i) => ({ id: `a${i}` }));
    const rest = Array.from({ length: 10 }, (_, i) => ({ id: `b${i}` }));
    prisma.locationEvent.findMany.mockResolvedValueOnce(full).mockResolvedValueOnce(rest);
    prisma.locationEvent.deleteMany.mockResolvedValueOnce({ count: 5000 }).mockResolvedValueOnce({ count: 10 });
    expect(await task.pruneOldLocationEvents()).toEqual({ deletedCount: 5010 });
    expect(prisma.locationEvent.deleteMany).toHaveBeenCalledTimes(2);
    expect(prisma.locationEvent.deleteMany.mock.calls[1][0].where.id.in).toHaveLength(10);
  });

  it('reports what it deleted before a failure', async () => {
    const full = Array.from({ length: 5000 }, (_, i) => ({ id: `a${i}` }));
    prisma.locationEvent.findMany.mockResolvedValueOnce(full).mockRejectedValueOnce(new Error('db gone'));
    prisma.locationEvent.deleteMany.mockResolvedValueOnce({ count: 5000 });
    expect(await task.pruneOldLocationEvents()).toEqual({ deletedCount: 5000 });
  });
});
