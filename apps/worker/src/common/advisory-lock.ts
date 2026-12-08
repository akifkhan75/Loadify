import { PrismaService } from '../prisma/prisma.service.js';

export type LockedResult<T> = { ran: true; value: T } | { ran: false };

/**
 * Runs `work` only if this instance wins a PostgreSQL advisory lock for `taskName`.
 *
 * The lock is a transaction-level lock (`pg_try_advisory_xact_lock`) taken inside an
 * interactive transaction, so acquisition and release happen on the same pooled
 * connection and Postgres releases it automatically on commit, rollback or crash.
 * (A session-level lock released through a second pooled query can unlock on the
 * wrong connection and stay held forever.)
 *
 * `work` runs on the regular pool; the transaction only pins the lock. It must
 * finish within `timeoutMs`, otherwise the transaction (and lock) is aborted.
 */
export async function withAdvisoryLock<T>(
  prisma: PrismaService,
  taskName: string,
  work: () => Promise<T>,
  timeoutMs = 10 * 60 * 1000,
): Promise<LockedResult<T>> {
  const lockId = hashToInt32(taskName);

  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(${lockId}::bigint) AS locked`;
      if (!rows?.[0]?.locked) return { ran: false } as const;
      return { ran: true, value: await work() } as const;
    },
    { timeout: timeoutMs, maxWait: 5000 },
  );
}

export function hashToInt32(s: string): number {
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  return hash;
}
