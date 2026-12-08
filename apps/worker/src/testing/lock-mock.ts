/** Test helper: makes `prisma.$transaction` behave like a won (or lost) advisory lock. */
export function mockAdvisoryLock(prisma: any, locked = true): { $queryRaw: any } {
  const tx = { $queryRaw: vi.fn().mockResolvedValue([{ locked }]) };
  prisma.$transaction = vi.fn(async (cb: (t: any) => Promise<unknown>) => cb(tx));
  return tx;
}
