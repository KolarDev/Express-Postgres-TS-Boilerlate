import { ConnectionOptions } from 'bullmq';

export const redisConfig: ConnectionOptions = process.env.REDIS_URL 
  ? { url: process.env.REDIS_URL, maxRetriesPerRequest: null }
  : {
      host: process.env.REDIS_HOST || '127.0.0.1',
      port: Number(process.env.REDIS_PORT) || 6379,
      maxRetriesPerRequest: null,
    };