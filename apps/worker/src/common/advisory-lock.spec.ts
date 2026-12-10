import { hashToInt32, withAdvisoryLock } from './advisory-lock.js';
import { mockAdvisoryLock } from '../testing/lock-mock.js';

describe('withAdvisoryLock', () => {
  it('runs the work and returns its value when the lock is won', async () => {
    const prisma: any = {};
    mockAdvisoryLock(prisma, true);
    const work = vi.fn().mockResolvedValue(42);
    expect(await withAdvisoryLock(prisma, 'job', work)).toEqual({ ran: true, value: 42 });
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('skips the work when another instance holds the lock', async () => {
    const prisma: any = {};
    mockAdvisoryLock(prisma, false);
    const work = vi.fn();
    expect(await withAdvisoryLock(prisma, 'job', work)).toEqual({ ran: false });
    expect(work).not.toHaveBeenCalled();
  });

  it('treats an empty lock result as not acquired', async () => {
    const prisma: any = {};
    const tx = mockAdvisoryLock(prisma);
    tx.$queryRaw.mockResolvedValue([]);
    const work = vi.fn();
    expect(await withAdvisoryLock(prisma, 'job', work)).toEqual({ ran: false });
    expect(work).not.toHaveBeenCalled();
  });

  it('takes a transaction-scoped lock on the transaction client, with a bounded timeout', async () => {
    const prisma: any = {};
    const tx = mockAdvisoryLock(prisma);
    await withAdvisoryLock(prisma, 'job', async () => 1, 1234);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw.mock.calls[0][0].join('')).toContain('pg_try_advisory_xact_lock');
    expect(tx.$queryRaw.mock.calls[0][1]).toBe(hashToInt32('job'));
    expect(prisma.$transaction.mock.calls[0][1]).toEqual({ timeout: 1234, maxWait: 5000 });
  });

  it('propagates errors from the work so the transaction rolls back and the lock is released', async () => {
    const prisma: any = {};
    mockAdvisoryLock(prisma);
    await expect(withAdvisoryLock(prisma, 'job', async () => { throw new Error('boom'); })).rejects.toThrow('boom');
  });
});

describe('hashToInt32', () => {
  it('is deterministic, 32-bit, and distinct for our task names', () => {
    const names = ['offer-timeout', 'quote-expiry', 'session-cleanup', 'outbox-relay', 'location-retention'];
    const ids = names.map(hashToInt32);
    expect(new Set(ids).size).toBe(names.length);
    for (const id of ids) {
      expect(Number.isInteger(id)).toBe(true);
      expect(id).toBeGreaterThanOrEqual(-(2 ** 31));
      expect(id).toBeLessThan(2 ** 31);
    }
    expect(hashToInt32('outbox-relay')).toBe(hashToInt32('outbox-relay'));
  });
});
