const mocks = vi.hoisted(() => ({
  redisInstances: [] as any[],
  queueInstances: [] as any[],
  workerInstances: [] as any[],
  failQueue: false,
}));

vi.mock('ioredis', () => ({
  Redis: class {
    exists = vi.fn().mockResolvedValue(0);
    set = vi.fn().mockResolvedValue('OK');
    disconnect = vi.fn();
    constructor(public url: string, public opts: any) {
      mocks.redisInstances.push(this);
    }
  },
}));

vi.mock('bullmq', () => ({
  Queue: class {
    add = vi.fn().mockResolvedValue({ id: 'job-1' });
    close = vi.fn().mockResolvedValue(undefined);
    constructor(public name: string, public opts: any) {
      if (mocks.failQueue) throw new Error('queue init failed');
      mocks.queueInstances.push(this);
    }
  },
  Worker: class {
    close = vi.fn().mockResolvedValue(undefined);
    constructor(public name: string, public processor: any, public opts: any) {
      mocks.workerInstances.push(this);
    }
  },
}));

import { NotificationQueueService } from './notification-queue.service.js';

describe('NotificationQueueService (Redis mode)', () => {
  const saved = process.env.REDIS_URL;
  const input = { idempotencyKey: 'k1', recipientId: 'u1', channel: 'PUSH' as const, title: 'T', body: 'B' };

  beforeEach(() => {
    mocks.redisInstances.length = 0;
    mocks.queueInstances.length = 0;
    mocks.workerInstances.length = 0;
    mocks.failQueue = false;
    process.env.REDIS_URL = 'redis://localhost:6379';
  });
  afterEach(() => {
    saved === undefined ? delete process.env.REDIS_URL : (process.env.REDIS_URL = saved);
  });

  it('enqueues through BullMQ using the idempotency key as the job id, with retries', async () => {
    const svc = new NotificationQueueService();
    const res = await svc.enqueue({ ...input, maxAttempts: 5 });
    expect(res).toEqual({ accepted: true, jobId: 'job-1', message: 'Enqueued successfully' });
    expect(mocks.queueInstances[0].add).toHaveBeenCalledWith('notify', expect.objectContaining({ idempotencyKey: 'k1' }), {
      jobId: 'k1',
      attempts: 5,
      removeOnComplete: true,
    });
  });

  it('defaults to 3 attempts', async () => {
    const svc = new NotificationQueueService();
    await svc.enqueue(input);
    expect(mocks.queueInstances[0].add.mock.calls[0][2].attempts).toBe(3);
  });

  it('rejects keys already marked processed in Redis, even from another instance or after a restart', async () => {
    const svc = new NotificationQueueService();
    mocks.redisInstances[0].exists.mockResolvedValue(1);
    expect(await svc.enqueue(input)).toEqual({ accepted: false, message: 'Already processed (idempotent)' });
    expect(mocks.redisInstances[0].exists).toHaveBeenCalledWith('notif:dedup:k1');
    expect(mocks.queueInstances[0].add).not.toHaveBeenCalled();
  });

  it('marks a key processed in Redis with a 7-day TTL after the worker delivers the job', async () => {
    const svc = new NotificationQueueService();
    await mocks.workerInstances[0].processor({ data: input });
    expect(mocks.redisInstances[0].set).toHaveBeenCalledWith('notif:dedup:k1', '1', 'EX', 7 * 24 * 60 * 60);
  });

  it('does not mark a key processed when delivery throws, so BullMQ can retry it', async () => {
    const svc = new NotificationQueueService();
    (svc as any).dispatch = vi.fn().mockRejectedValue(new Error('push provider down'));
    await expect(mocks.workerInstances[0].processor({ data: input })).rejects.toThrow('push provider down');
    expect(mocks.redisInstances[0].set).not.toHaveBeenCalled();
  });

  it('uses a connection suitable for BullMQ (no per-request retry limit)', () => {
    new NotificationQueueService();
    expect(mocks.redisInstances[0].opts).toEqual({ maxRetriesPerRequest: null });
    expect(mocks.queueInstances[0].name).toBe('notifications');
    expect(mocks.workerInstances[0].name).toBe('notifications');
  });

  it('closes the worker, queue and connection on shutdown', async () => {
    const svc = new NotificationQueueService();
    await svc.onModuleDestroy();
    expect(mocks.workerInstances[0].close).toHaveBeenCalled();
    expect(mocks.queueInstances[0].close).toHaveBeenCalled();
    expect(mocks.redisInstances[0].disconnect).toHaveBeenCalled();
  });

  it('falls back to the in-memory queue when BullMQ cannot initialise', async () => {
    mocks.failQueue = true;
    const svc = new NotificationQueueService();
    const res = await svc.enqueue(input);
    expect(res.accepted).toBe(true);
    expect(res.jobId).toMatch(/^job-/);
    expect(mocks.queueInstances).toHaveLength(0);
    expect(svc.getPendingJobs()).toHaveLength(1);
  });

  it('also records processed keys in Redis when an in-memory job completes', async () => {
    mocks.failQueue = true;
    const svc = new NotificationQueueService();
    const { jobId } = await svc.enqueue(input);
    await svc.processJob(jobId!);
    expect(mocks.redisInstances[0].set).toHaveBeenCalledWith('notif:dedup:k1', '1', 'EX', expect.any(Number));
  });
});
