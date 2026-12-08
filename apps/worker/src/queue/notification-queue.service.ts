import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker, type Job } from 'bullmq';
import IORedis from 'ioredis';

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

type JobPayload = {
  idempotencyKey: string;
  recipientId: string;
  channel: NotificationChannel;
  title: string;
  body: string;
  data?: Record<string, any>;
  maxAttempts?: number;
};

@Injectable()
export class NotificationQueueService implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationQueueService.name);
  private queue: Map<string, NotificationJob> = new Map();
  private processedKeys: Set<string> = new Set();
  private deadLetterQueue: Map<string, DeadLetterRecord> = new Map();
  private bullQueue: Queue | null = null;
  private bullWorker: Worker | null = null;
  private redis: IORedis | null = null;
  private useBull = false;

  constructor() {
    const redisUrl = process.env.REDIS_URL;
    if (redisUrl) {
      try {
        this.redis = new IORedis(redisUrl, { maxRetriesPerRequest: null });
        this.bullQueue = new Queue('notifications', { connection: this.redis });
        this.bullWorker = new Worker(
          'notifications',
          async (job: Job<JobPayload>) => {
            await this.dispatch(job.data);
            this.processedKeys.add(job.data.idempotencyKey);
          },
          { connection: this.redis },
        );
        this.useBull = true;
        this.logger.log('Notification queue using BullMQ + Redis');
      } catch (err) {
        this.logger.warn(
          `BullMQ init failed, falling back to in-memory queue: ${(err as Error).message}`,
        );
        this.useBull = false;
      }
    } else {
      this.logger.warn('REDIS_URL not set — using in-memory notification queue');
    }
  }

  async onModuleDestroy() {
    await this.bullWorker?.close();
    await this.bullQueue?.close();
    this.redis?.disconnect();
  }

  private async dispatch(jobInput: JobPayload) {
    this.logger.log(
      `[${jobInput.channel}] Dispatched to ${jobInput.recipientId}: "${jobInput.title}"`,
    );
  }

  async enqueue(jobInput: {
    idempotencyKey: string;
    recipientId: string;
    channel: NotificationChannel;
    title: string;
    body: string;
    data?: Record<string, any>;
    maxAttempts?: number;
  }): Promise<{ accepted: boolean; jobId?: string; message: string }> {
    if (this.processedKeys.has(jobInput.idempotencyKey)) {
      this.logger.debug(`Deduplicated notification with idempotencyKey: ${jobInput.idempotencyKey}`);
      return { accepted: false, message: 'Already processed (idempotent)' };
    }

    if (this.useBull && this.bullQueue) {
      const job = await this.bullQueue.add('notify', jobInput, {
        jobId: jobInput.idempotencyKey,
        attempts: jobInput.maxAttempts ?? 3,
        removeOnComplete: true,
      });
      return { accepted: true, jobId: String(job.id), message: 'Enqueued successfully' };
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
    this.logger.log(
      `Enqueued notification job ${jobId} for recipient ${jobInput.recipientId} via ${jobInput.channel}`,
    );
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

      await this.dispatch(job);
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
        this.logger.error(
          `Job ${jobId} exceeded max attempts (${job.maxAttempts}) and was moved to Dead Letter Queue: ${errorMessage}`,
        );
      } else {
        job.status = 'FAILED';
        this.logger.warn(
          `Job ${jobId} attempt ${job.attempts}/${job.maxAttempts} failed: ${errorMessage}. Will retry.`,
        );
      }
      return job;
    }
  }

  getPendingJobs(): NotificationJob[] {
    return Array.from(this.queue.values()).filter(
      (j) => j.status === 'PENDING' || j.status === 'FAILED',
    );
  }

  getDeadLetterQueue(): DeadLetterRecord[] {
    return Array.from(this.deadLetterQueue.values());
  }

  retryDeadLetter(jobId: string): boolean {
    const record = this.deadLetterQueue.get(jobId);
    if (!record) return false;

    this.deadLetterQueue.delete(jobId);
    this.processedKeys.delete(record.job.idempotencyKey);
    record.job.status = 'PENDING';
    record.job.attempts = 0;
    record.job.lastError = undefined;
    this.queue.set(jobId, record.job);
    this.logger.log(`Re-queued job ${jobId} from Dead Letter Queue`);
    return true;
  }
}
