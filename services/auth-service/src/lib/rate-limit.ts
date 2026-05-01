import type { RedisClientType } from 'redis';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number; // unix seconds
}

/**
 * Sliding-window counter using Redis INCR + EXPIRE.
 * key:    redis key
 * limit:  max requests in window
 * windowSec: window size in seconds
 */
export async function checkRateLimit(
  redis: RedisClientType,
  key: string,
  limit: number,
  windowSec: number,
): Promise<RateLimitResult> {
  const multi = redis.multi();
  multi.incr(key);
  multi.expireNX(key, windowSec);
  multi.ttl(key);
  const [count, , ttl] = (await multi.exec()) as [number, number, number];

  const resetAt = Math.floor(Date.now() / 1000) + (ttl > 0 ? ttl : windowSec);
  const allowed = count <= limit;
  const remaining = Math.max(0, limit - count);
  return { allowed, remaining, resetAt };
}
