import Redis, { RedisOptions } from 'ioredis';
import { config } from '../config/envSchema';

// 1. Define the options explicitly
const REDIS_URL = process.env.REDIS_URL;

const redisConfig: RedisOptions = {
  host: process.env.REDIS_HOST || '127.0.0.1',
  port: Number(process.env.REDIS_PORT) || 6379,
  maxRetriesPerRequest: null, // Required for BullMQ
};

// 2. Initialize based on available config
// This approach specifically fixes the "No overload matches this call" error
export const redis = REDIS_URL 
  ? new Redis(REDIS_URL, { maxRetriesPerRequest: null }) 
  : new Redis(redisConfig);

redis.on('error', (err) => console.error('❌ Redis Error:', err));
redis.on('connect', () => console.log('🚀 Redis Connected'));