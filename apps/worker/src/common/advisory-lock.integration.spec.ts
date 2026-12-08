import { PrismaClient } from '@prisma/client';
import { withAdvisoryLock } from './advisory-lock.js';

// Runs against a real PostgreSQL: TEST_DATABASE_URL=postgresql://... pnpm --filter worker test
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('withAdvisoryLock (real PostgreSQL)', () => {
  let prisma: any;

  beforeAll(() => {
    prisma = new PrismaClient({ datasources: { db: { url: `${url}${url!.includes('?') ? '&' : '?'}connection_limit=5` } } });
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  const heldLocks = async (): Promise<number> => {
    const [{ count }] = await prisma.$queryRawUnsafe("SELECT count(*)::int AS count FROM pg_locks WHERE locktype = 'advisory'");
    return count;
  };

  it('is mutually exclusive across concurrent callers', async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const first = withAdvisoryLock(prisma, 'it-exclusive', async () => {
      await gate;
      return 'first';
    });
    await new Promise((r) => setTimeout(r, 300));

    const second = await withAdvisoryLock(prisma, 'it-exclusive', async () => 'second');
    expect(second).toEqual({ ran: false });

    open();
    expect(await first).toEqual({ ran: true, value: 'first' });
  });

  it('releases the lock after success and after failure, however the pool rotates connections', async () => {
    for (let i = 0; i < 25; i++) {
      const noise = [1, 2, 3].map(() => prisma.$queryRawUnsafe('SELECT pg_sleep(0.01)::text'));
      expect(await withAdvisoryLock(prisma, 'it-release', async () => i)).toEqual({ ran: true, value: i });
      await Promise.all(noise);
    }
    await expect(withAdvisoryLock(prisma, 'it-release', async () => { throw new Error('task failed'); })).rejects.toThrow('task failed');
    expect(await withAdvisoryLock(prisma, 'it-release', async () => 'after-failure')).toEqual({ ran: true, value: 'after-failure' });
    expect(await heldLocks()).toBe(0);
  });

  it('does not let different tasks block each other', async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const a = withAdvisoryLock(prisma, 'it-task-a', async () => { await gate; return 'a'; });
    await new Promise((r) => setTimeout(r, 200));
    expect(await withAdvisoryLock(prisma, 'it-task-b', async () => 'b')).toEqual({ ran: true, value: 'b' });
    open();
    await a;
  });

  it('aborts and frees the lock when the work exceeds the timeout', async () => {
    await expect(
      withAdvisoryLock(prisma, 'it-timeout', () => new Promise((r) => setTimeout(r, 1500)), 300),
    ).rejects.toThrow();
    expect(await withAdvisoryLock(prisma, 'it-timeout', async () => 'ok')).toEqual({ ran: true, value: 'ok' });
    expect(await heldLocks()).toBe(0);
  });
});
