import { Injectable, Logger } from '@nestjs/common';

export type NotificationChannel = 'PUSH' | 'SMS' | 'EMAIL' | 'WEBHOOK';

export interface NotificationJob {
  id: string;
  idempotencyKey: string;
  recipientId: string;
  channel: NotificationChannel;
  title: string;
  body: string;
  data?: Record<string, any>;
  attempts: number;
  maxAttempts: number;
  createdAt: Date;
  lastAttemptAt?: Date;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'DEAD_LETTER';
  lastError?: string;
}

export interface DeadLetterRecord {
  job: NotificationJob;
  failedAt: Date;
  reason: string;
}

@Injectable()
export class NotificationQueueService {
  private readonly logger = new Logger(NotificationQueueService.name);
  private queue: Map<string, NotificationJob> = new Map();
  private processedKeys: Set<string> = new Set();
  private deadLetterQueue: Map<string, DeadLetterRecord> = new Map();

  async enqueue(jobInput: {
    idempotencyKey: string;
    recipientId: string;
    channel: NotificationChannel;
    title: string;
    body: string;
    data?: Record<string, any>;
    maxAttempts?: number;
  }): Promise<{ accepted: boolean; jobId?: string; message: string }> {
    // Check idempotency
    if (this.processedKeys.has(jobInput.idempotencyKey)) {
      this.logger.debug(`Deduplicated notification with idempotencyKey: ${jobInput.idempotencyKey}`);
      return { accepted: false, message: 'Already processed (idempotent)' };
    }

    const jobId = `job-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const job: NotificationJob = {
      id: jobId,
      idempotencyKey: jobInput.idempotencyKey,
      recipientId: jobInput.recipientId,
      channel: jobInput.channel,
      title: jobInput.title,
      body: jobInput.body,
      data: jobInput.data,
      attempts: 0,
      maxAttempts: jobInput.maxAttempts ?? 3,
      createdAt: new Date(),
      status: 'PENDING',
    };

    this.queue.set(jobId, job);
    this.logger.log(`Enqueued notification job ${jobId} for recipient ${jobInput.recipientId} via ${jobInput.channel}`);
    return { accepted: true, jobId, message: 'Enqueued successfully' };
  }

  async processJob(jobId: string, simulateFailure = false): Promise<NotificationJob> {
    const job = this.queue.get(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found in queue`);
    }

    job.status = 'PROCESSING';
    job.attempts += 1;
    job.lastAttemptAt = new Date();

    try {
      if (simulateFailure) {
        throw new Error('Simulated delivery network failure');
      }

      // Simulate channel dispatch
      this.logger.log(`[${job.channel}] Dispatched to ${job.recipientId}: "${job.title}"`);
      job.status = 'COMPLETED';
      this.processedKeys.add(job.idempotencyKey);
      this.queue.delete(jobId);
      return job;
    } catch (err) {
      const errorMessage = (err as Error).message;
      job.lastError = errorMessage;

      if (job.attempts >= job.maxAttempts) {
        job.status = 'DEAD_LETTER';
        this.deadLetterQueue.set(jobId, {
          job,
          failedAt: new Date(),
          reason: errorMessage,
        });
        this.queue.delete(jobId);
        this.logger.error(`Job ${jobId} exceeded max attempts (${job.maxAttempts}) and was moved to Dead Letter Queue: ${errorMessage}`);
      } else {
        job.status = 'FAILED';
        this.logger.warn(`Job ${jobId} attempt ${job.attempts}/${job.maxAttempts} failed: ${errorMessage}. Will retry.`);
      }

      return job;
    }
  }

  getPendingJobs(): NotificationJob[] {
    return Array.from(this.queue.values()).filter((j) => j.status === 'PENDING' || j.status === 'FAILED');
  }

  getDeadLetterQueue(): DeadLetterRecord[] {
    return Array.from(this.deadLetterQueue.values());
  }

  retryDeadLetter(jobId: string): boolean {
    const record = this.deadLetterQueue.get(jobId);
    if (!record) return false;

    this.deadLetterQueue.delete(jobId);
    record.job.status = 'PENDING';
    record.job.attempts = 0;
    record.job.lastError = undefined;
    this.queue.set(jobId, record.job);
    this.logger.log(`Re-queued job ${jobId} from Dead Letter Queue`);
    return true;
  }
}
