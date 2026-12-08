import { Test, TestingModule } from '@nestjs/testing';
import { SessionCleanupTask } from './session-cleanup.task.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { mockAdvisoryLock } from '../testing/lock-mock.js';

describe('SessionCleanupTask', () => {
  let task: SessionCleanupTask;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      session: {
        deleteMany: vi.fn(),
      },
    };

    mockAdvisoryLock(prisma);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionCleanupTask,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    task = module.get<SessionCleanupTask>(SessionCleanupTask);
  });

  it('should delete expired and revoked sessions older than retention', async () => {
    prisma.session.deleteMany.mockResolvedValue({ count: 12 });

    const result = await task.cleanupExpiredSessions(30);

    expect(result.deletedCount).toBe(12);
    expect(prisma.session.deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [
            { expiresAt: { lt: expect.any(Date) } },
            { isRevoked: true, createdAt: { lt: expect.any(Date) } },
          ],
        }),
      }),
    );
  });

  it('should handle zero sessions deleted gracefully', async () => {
    prisma.session.deleteMany.mockResolvedValue({ count: 0 });

    const result = await task.cleanupExpiredSessions(30);

    expect(result.deletedCount).toBe(0);
  });

  it('should catch errors gracefully without throwing', async () => {
    prisma.session.deleteMany.mockRejectedValue(new Error('DB deadlock'));

    const result = await task.cleanupExpiredSessions(30);

    expect(result.deletedCount).toBe(0);
  });

  it('does nothing when the advisory lock is held elsewhere', async () => {
    mockAdvisoryLock(prisma, false);
    expect(await task.cleanupExpiredSessions()).toEqual({ deletedCount: 0 });
  });
});
