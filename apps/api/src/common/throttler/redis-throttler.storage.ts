import { Injectable, OnModuleDestroy, Logger } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface.js';

/**
 * Redis-backed throttler storage for multi-instance deployments.
 * Falls back to in-memory Map when REDIS_URL is not set.
 *
 * Uses a simple Redis INCR + EXPIRE pattern per throttler key.
 */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage, OnModuleDestroy {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private redis: any = null;
  private fallback = new Map<string, { totalHits: number; expiresAt: number }>();

  constructor() {
    const redisUrl = process.env.REDIS_URL;
    if (redisUrl) {
      try {
        // Dynamic import avoids hard dependency when Redis is unavailable
        const IORedis = require('ioredis');
        this.redis = new IORedis(redisUrl, { maxRetriesPerRequest: 3, lazyConnect: true });
        this.redis.connect().catch((err: Error) => {
          this.logger.warn(`Redis throttler connect failed, using in-memory: ${err.message}`);
          this.redis = null;
        });
        this.logger.log('Throttler storage using Redis');
      } catch {
        this.logger.warn('ioredis not available, throttler using in-memory storage');
      }
    }
  }

  async onModuleDestroy() {
    await this.redis?.disconnect();
  }

  async increment(key: string, ttl: number, _limit: number, _blockDuration: number, _throttlerName: string): Promise<ThrottlerStorageRecord> {
    if (this.redis) {
      return this.redisIncrement(key, ttl);
    }
    return this.memoryIncrement(key, ttl);
  }

  private async redisIncrement(key: string, ttlMs: number): Promise<ThrottlerStorageRecord> {
    const ttlSec = Math.ceil(ttlMs / 1000);
    const rKey = `throttle:${key}`;

    const pipeline = this.redis.pipeline();
    pipeline.incr(rKey);
    pipeline.pttl(rKey);
    const results = await pipeline.exec();

    const totalHits = results[0][1] as number;
    const currentTtl = results[1][1] as number;

    if (currentTtl < 0) {
      await this.redis.expire(rKey, ttlSec);
    }

    const timeToExpire = currentTtl > 0 ? currentTtl : ttlMs;
    return {
      totalHits,
      timeToExpire,
      isBlocked: false,
      timeToBlockExpire: 0,
    };
  }

  private async memoryIncrement(key: string, ttlMs: number): Promise<ThrottlerStorageRecord> {
    const now = Date.now();
    const existing = this.fallback.get(key);

    if (existing && existing.expiresAt > now) {
      existing.totalHits++;
      return {
        totalHits: existing.totalHits,
        timeToExpire: existing.expiresAt - now,
        isBlocked: false,
        timeToBlockExpire: 0,
      };
    }

    const record = { totalHits: 1, expiresAt: now + ttlMs };
    this.fallback.set(key, record);
    return {
      totalHits: 1,
      timeToExpire: ttlMs,
      isBlocked: false,
      timeToBlockExpire: 0,
    };
  }
}
