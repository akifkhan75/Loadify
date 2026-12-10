import { Test, TestingModule } from '@nestjs/testing';
import { NotificationQueueService } from './notification-queue.service.js';

describe('NotificationQueueService', () => {
  let service: NotificationQueueService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [NotificationQueueService],
    }).compile();

    service = module.get<NotificationQueueService>(NotificationQueueService);
  });

  it('should enqueue a notification job successfully', async () => {
    const res = await service.enqueue({
      idempotencyKey: 'notif-key-1',
      recipientId: 'user-123',
      channel: 'PUSH',
      title: 'Booking Confirmed',
      body: 'Your driver is on the way',
    });

    expect(res.accepted).toBe(true);
    expect(res.jobId).toBeDefined();
    expect(service.getPendingJobs()).toHaveLength(1);
  });

  it('should process a job successfully and complete it', async () => {
    const enq = await service.enqueue({
      idempotencyKey: 'notif-key-2',
      recipientId: 'driver-456',
      channel: 'SMS',
      title: 'New Offer',
      body: 'You have a new shipment offer',
    });

    const processed = await service.processJob(enq.jobId!);

    expect(processed.status).toBe('COMPLETED');
    expect(processed.attempts).toBe(1);
    expect(service.getPendingJobs()).toHaveLength(0);
  });

  it('should deduplicate jobs with the same idempotency key after completion', async () => {
    const enq1 = await service.enqueue({
      idempotencyKey: 'idemp-key-dup',
      recipientId: 'user-1',
      channel: 'PUSH',
      title: 'Message',
      body: 'Hello',
    });

    await service.processJob(enq1.jobId!);

    const enq2 = await service.enqueue({
      idempotencyKey: 'idemp-key-dup',
      recipientId: 'user-1',
      channel: 'PUSH',
      title: 'Message',
      body: 'Hello again',
    });

    expect(enq2.accepted).toBe(false);
    expect(enq2.message).toContain('idempotent');
  });

  it('should retry on failure and eventually route to Dead Letter Queue when maxAttempts is reached', async () => {
    const enq = await service.enqueue({
      idempotencyKey: 'failing-job-key',
      recipientId: 'user-flaky',
      channel: 'WEBHOOK',
      title: 'Payment Hook',
      body: 'payload',
      maxAttempts: 2,
    });

    const jobId = enq.jobId!;

    // First attempt fails
    const attempt1 = await service.processJob(jobId, true);
    expect(attempt1.status).toBe('FAILED');
    expect(attempt1.attempts).toBe(1);
    expect(service.getDeadLetterQueue()).toHaveLength(0);

    // Second attempt fails -> exceeds maxAttempts (2) -> DEAD_LETTER
    const attempt2 = await service.processJob(jobId, true);
    expect(attempt2.status).toBe('DEAD_LETTER');
    expect(attempt2.attempts).toBe(2);

    const dlq = service.getDeadLetterQueue();
    expect(dlq).toHaveLength(1);
    expect(dlq[0].job.id).toBe(jobId);
    expect(dlq[0].reason).toContain('Simulated delivery network failure');
  });

  it('should allow retrying a job from the Dead Letter Queue', async () => {
    const enq = await service.enqueue({
      idempotencyKey: 'dlq-retry-key',
      recipientId: 'user-retry',
      channel: 'PUSH',
      title: 'Retry Test',
      body: 'Will fail then retry',
      maxAttempts: 1,
    });

    const jobId = enq.jobId!;
    await service.processJob(jobId, true); // Fails into DLQ

    expect(service.getDeadLetterQueue()).toHaveLength(1);

    const retried = service.retryDeadLetter(jobId);
    expect(retried).toBe(true);
    expect(service.getDeadLetterQueue()).toHaveLength(0);
    expect(service.getPendingJobs()).toHaveLength(1);

    // Now process without failure
    const success = await service.processJob(jobId, false);
    expect(success.status).toBe('COMPLETED');
  });

  it('should throw error when trying to process non-existent job', async () => {
    await expect(service.processJob('non-existent')).rejects.toThrow('not found');
  });
});

describe('NotificationQueueService delivery wiring', () => {
  const job = (channel: 'PUSH' | 'EMAIL') => ({ idempotencyKey: `k-${channel}`, recipientId: 'acc1', channel, title: 'T', body: 'B', data: { bookingId: 'b1' } });

  it('hands PUSH jobs to the delivery service (inbox + devices) and leaves other channels alone', async () => {
    const delivery = { deliver: vi.fn().mockResolvedValue(undefined) };
    const service = new NotificationQueueService(delivery as any);
    for (const channel of ['PUSH', 'EMAIL'] as const) {
      const enq = await service.enqueue(job(channel));
      await service.processJob(enq.jobId!);
    }
    expect(delivery.deliver).toHaveBeenCalledTimes(1);
    expect(delivery.deliver).toHaveBeenCalledWith({ recipientId: 'acc1', title: 'T', body: 'B', data: { bookingId: 'b1' } });
  });

  it('retries when delivery fails, and succeeds once it recovers', async () => {
    const delivery = { deliver: vi.fn().mockRejectedValueOnce(new Error('fcm down')).mockResolvedValue(undefined) };
    const service = new NotificationQueueService(delivery as any);
    const enq = await service.enqueue(job('PUSH'));
    const first = await service.processJob(enq.jobId!);
    expect(first.status).not.toBe('COMPLETED');
    const second = await service.processJob(enq.jobId!);
    expect(second.status).toBe('COMPLETED');
  });
});
