import { Test, TestingModule } from '@nestjs/testing';
import { OfferTimeoutTask } from './offer-timeout.task.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { mockAdvisoryLock } from '../testing/lock-mock.js';
import { OfferStatus } from '@prisma/client';

describe('OfferTimeoutTask', () => {
  let task: OfferTimeoutTask;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      offer: {
        updateMany: vi.fn(),
      },
    };

    mockAdvisoryLock(prisma);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OfferTimeoutTask,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    task = module.get<OfferTimeoutTask>(OfferTimeoutTask);
  });

  it('should transition stale PENDING offers to EXPIRED status', async () => {
    prisma.offer.updateMany.mockResolvedValue({ count: 5 });

    const result = await task.handleTimedOutOffers(15);

    expect(result.expiredCount).toBe(5);
    expect(prisma.offer.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: OfferStatus.PENDING,
          createdAt: {
            lt: expect.any(Date),
          },
        },
        data: {
          status: OfferStatus.EXPIRED,
        },
      }),
    );
  });

  it('should return 0 when no offers timed out', async () => {
    prisma.offer.updateMany.mockResolvedValue({ count: 0 });

    const result = await task.handleTimedOutOffers(15);

    expect(result.expiredCount).toBe(0);
  });

  it('should catch database errors gracefully without throwing', async () => {
    prisma.offer.updateMany.mockRejectedValue(new Error('Timeout'));

    const result = await task.handleTimedOutOffers(15);

    expect(result.expiredCount).toBe(0);
  });

  it('does nothing when the advisory lock is held elsewhere', async () => {
    mockAdvisoryLock(prisma, false);
    expect(await task.handleTimedOutOffers()).toEqual({ expiredCount: 0 });
  });
});
