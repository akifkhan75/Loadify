import { PrismaService } from '../prisma/prisma.service.js';

/**
 * PostgreSQL advisory lock wrapper for cron task deduplication.
 * Each task gets a unique int64 lock ID (derived from a hash).
 * Only one worker instance can hold the lock at a time.
 *
 * Usage:
 *   const release = await tryAdvisoryLock(prisma, 'offer-timeout');
 *   if (!release) return; // another instance is running this task
 *   try { ... } finally { await release(); }
 */
export async function tryAdvisoryLock(
  prisma: PrismaService,
  taskName: string,
): Promise<(() => Promise<void>) | null> {
  const lockId = hashToInt32(taskName);

  const [result] = await prisma.$queryRawUnsafe<{ pg_try_advisory_lock: boolean }[]>(
    `SELECT pg_try_advisory_lock($1)`,
    lockId,
  );

  if (!result?.pg_try_advisory_lock) return null;

  return async () => {
    await prisma.$queryRawUnsafe(`SELECT pg_advisory_unlock($1)`, lockId);
  };
}

function hashToInt32(s: string): number {
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  return hash;
}
