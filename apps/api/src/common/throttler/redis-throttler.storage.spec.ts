import { RedisThrottlerStorage } from './redis-throttler.storage.js';

describe('RedisThrottlerStorage (in-memory fallback)', () => {
  beforeEach(() => {
    delete process.env.REDIS_URL;
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('counts hits within a window and reports remaining time', async () => {
    const s = new RedisThrottlerStorage();
    const a = await s.increment('k', 60_000, 10, 0, 'default');
    expect(a).toMatchObject({ totalHits: 1, timeToExpire: 60_000, isBlocked: false });
    vi.advanceTimersByTime(10_000);
    const b = await s.increment('k', 60_000, 10, 0, 'default');
    expect(b.totalHits).toBe(2);
    expect(b.timeToExpire).toBe(50_000);
  });

  it('resets the counter once the window has expired', async () => {
    const s = new RedisThrottlerStorage();
    await s.increment('k', 1000, 10, 0, 'default');
    await s.increment('k', 1000, 10, 0, 'default');
    vi.advanceTimersByTime(1001);
    expect((await s.increment('k', 1000, 10, 0, 'default')).totalHits).toBe(1);
  });

  it('tracks keys independently', async () => {
    const s = new RedisThrottlerStorage();
    await s.increment('a', 1000, 10, 0, 'default');
    expect((await s.increment('b', 1000, 10, 0, 'default')).totalHits).toBe(1);
  });

  it('disconnect on destroy is safe without Redis', async () => {
    await expect(new RedisThrottlerStorage().onModuleDestroy()).resolves.toBeUndefined();
  });
});

describe('RedisThrottlerStorage (Redis path)', () => {
  function withFakeRedis(pttl: number, hits = 3) {
    const s = new RedisThrottlerStorage();
    const pipeline = {
      incr: vi.fn(),
      pttl: vi.fn(),
      exec: vi.fn().mockResolvedValue([[null, hits], [null, pttl]]),
    };
    const redis = {
      pipeline: vi.fn(() => pipeline),
      expire: vi.fn().mockResolvedValue(1),
      disconnect: vi.fn().mockResolvedValue(undefined),
    };
    (s as any).redis = redis;
    return { s, redis, pipeline };
  }

  it('uses INCR + PTTL and returns the Redis TTL when the key already expires', async () => {
    const { s, redis, pipeline } = withFakeRedis(42_000);
    const res = await s.increment('k', 60_000, 10, 0, 'default');
    expect(pipeline.incr).toHaveBeenCalledWith('throttle:k');
    expect(res).toMatchObject({ totalHits: 3, timeToExpire: 42_000, isBlocked: false });
    expect(redis.expire).not.toHaveBeenCalled();
  });

  it('sets an expiry on a fresh key so counters cannot live forever', async () => {
    const { s, redis } = withFakeRedis(-1, 1);
    const res = await s.increment('k', 60_000, 10, 0, 'default');
    expect(redis.expire).toHaveBeenCalledWith('throttle:k', 60);
    expect(res.timeToExpire).toBe(60_000);
  });

  it('disconnects Redis on module destroy', async () => {
    const { s, redis } = withFakeRedis(1);
    await s.onModuleDestroy();
    expect(redis.disconnect).toHaveBeenCalled();
  });
});
