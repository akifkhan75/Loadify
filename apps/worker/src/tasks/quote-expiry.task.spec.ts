import { Test, TestingModule } from '@nestjs/testing';
import { QuoteExpiryTask } from './quote-expiry.task.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { mockAdvisoryLock } from '../testing/lock-mock.js';

describe('QuoteExpiryTask', () => {
  let task: QuoteExpiryTask;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      priceQuote: {
        findMany: vi.fn(),
      },
    };

    mockAdvisoryLock(prisma);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuoteExpiryTask,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    task = module.get<QuoteExpiryTask>(QuoteExpiryTask);
  });

  it('should find expired quotes based on current time', async () => {
    const expiredList = [
      { id: 'q-1', shipmentId: 's-1', expiresAt: new Date(Date.now() - 1000) },
      { id: 'q-2', shipmentId: 's-2', expiresAt: new Date(Date.now() - 5000) },
    ];
    prisma.priceQuote.findMany.mockResolvedValue(expiredList);

    const result = await task.handleExpiredQuotes();

    expect(result.processedCount).toBe(2);
    expect(prisma.priceQuote.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          expiresAt: {
            lt: expect.any(Date),
          },
        },
        take: 100,
      }),
    );
  });

  it('should handle zero expired quotes gracefully', async () => {
    prisma.priceQuote.findMany.mockResolvedValue([]);

    const result = await task.handleExpiredQuotes();

    expect(result.processedCount).toBe(0);
  });

  it('should catch database errors gracefully without crashing', async () => {
    prisma.priceQuote.findMany.mockRejectedValue(new Error('DB connection lost'));

    const result = await task.handleExpiredQuotes();

    expect(result.processedCount).toBe(0);
  });

  it('does nothing when the advisory lock is held elsewhere', async () => {
    mockAdvisoryLock(prisma, false);
    expect(await task.handleExpiredQuotes()).toEqual({ processedCount: 0 });
  });
});
