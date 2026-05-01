import { createClient } from 'redis';
import type { RedisClientType } from 'redis';
import { config } from '../config.js';

export let redis: RedisClientType;

export async function connectRedis(): Promise<void> {
  redis = createClient({
    url: config.REDIS_URL,
    password: config.REDIS_PASSWORD,
    socket: {
      tls: config.REDIS_TLS,
      rejectUnauthorized: false,
    },
  }) as RedisClientType;

  redis.on('error', (err) => {
    // Non-fatal — will be logged in app
    void err;
  });

  await redis.connect();
}

export async function checkRedis(): Promise<void> {
  await redis.ping();
}
