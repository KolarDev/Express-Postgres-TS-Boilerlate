import { Queue } from 'bullmq';
import { redisConfig } from '../config/redis.config';
import { redis } from '../lib/redis';

export const emailQueue = new Queue('email-queue', {
  connection: redis as any,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: true, // Clean up Redis memory after success
  }
});