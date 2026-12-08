import { OutboxRelayTask } from './outbox-relay.task.js';
import { mockAdvisoryLock } from '../testing/lock-mock.js';

describe('OutboxRelayTask', () => {
  let prisma: any;
  let queue: any;
  let task: OutboxRelayTask;
  const evt = (over: any = {}) => ({ id: 'e1', type: 'NOTIFICATION_SEND', payload: { userId: 'u1', title: 'T', body: 'B' }, retryCount: 0, ...over });

  beforeEach(() => {
    prisma = {
      outboxEvent: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({}),
      },
    };
    mockAdvisoryLock(prisma);
    queue = { enqueue: vi.fn().mockResolvedValue({ accepted: true }) };
    task = new OutboxRelayTask(prisma, queue);
  });

  it('does nothing when another instance holds the lock', async () => {
    mockAdvisoryLock(prisma, false);
    expect(await task.processOutbox()).toEqual({ processed: 0, failed: 0 });
    expect(prisma.outboxEvent.findMany).not.toHaveBeenCalled();
  });

  it('returns early when nothing is pending', async () => {
    expect(await task.processOutbox()).toEqual({ processed: 0, failed: 0 });
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it('re-queues stale PROCESSING claims left by a crashed worker', async () => {
    await task.processOutbox();
    const reclaim = prisma.outboxEvent.updateMany.mock.calls[0][0];
    expect(reclaim.where.status).toBe('PROCESSING');
    expect(reclaim.where.updatedAt.lt.getTime()).toBeLessThan(Date.now() - 4 * 60 * 1000);
    expect(reclaim.data).toEqual({ status: 'PENDING' });
  });

  it('claims, dispatches with a stable idempotency key, and marks events completed', async () => {
    prisma.outboxEvent.findMany.mockResolvedValue([evt()]);
    expect(await task.processOutbox()).toEqual({ processed: 1, failed: 0 });
    expect(queue.enqueue).toHaveBeenCalledWith(expect.objectContaining({ idempotencyKey: 'outbox_e1', recipientId: 'u1', channel: 'PUSH', title: 'T', body: 'B' }));
    expect(prisma.outboxEvent.update.mock.calls[0][0]).toMatchObject({ where: { id: 'e1' }, data: { status: 'COMPLETED' } });
  });

  it('applies defaults for missing title/body', async () => {
    prisma.outboxEvent.findMany.mockResolvedValue([evt({ payload: { userId: 'u1' } })]);
    await task.processOutbox();
    expect(queue.enqueue).toHaveBeenCalledWith(expect.objectContaining({ title: 'Loadify Update', body: '' }));
  });

  it('skips events another worker already claimed', async () => {
    prisma.outboxEvent.findMany.mockResolvedValue([evt()]);
    prisma.outboxEvent.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    expect(await task.processOutbox()).toEqual({ processed: 0, failed: 0 });
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it('returns failed events to PENDING with an incremented retry count', async () => {
    prisma.outboxEvent.findMany.mockResolvedValue([evt({ retryCount: 1 })]);
    queue.enqueue.mockRejectedValue(new Error('queue down'));
    expect(await task.processOutbox()).toEqual({ processed: 0, failed: 1 });
    expect(prisma.outboxEvent.update.mock.calls[0][0].data).toEqual({ status: 'PENDING', retryCount: 2, error: 'queue down' });
  });

  it('marks events FAILED once retries are exhausted', async () => {
    prisma.outboxEvent.findMany.mockResolvedValue([evt({ retryCount: 4 })]);
    queue.enqueue.mockRejectedValue(new Error('still down'));
    await task.processOutbox();
    expect(prisma.outboxEvent.update.mock.calls[0][0].data).toMatchObject({ status: 'FAILED', retryCount: 5 });
  });

  it('completes unknown event types without enqueuing', async () => {
    prisma.outboxEvent.findMany.mockResolvedValue([evt({ type: 'SOMETHING_ELSE' })]);
    expect(await task.processOutbox()).toEqual({ processed: 1, failed: 0 });
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it('survives a database error while loading the batch', async () => {
    prisma.outboxEvent.findMany.mockRejectedValue(new Error('db'));
    expect(await task.processOutbox()).toEqual({ processed: 0, failed: 0 });
  });
});
