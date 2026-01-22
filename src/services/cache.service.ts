import { redis } from '../lib/redis';

export class CacheService {
  private static readonly USER_PREFIX = 'user:';
  private static readonly DEFAULT_TTL = 3600; // 1 hour in seconds

  static async getUser(userId: number) {
    const data = await redis.get(`${this.USER_PREFIX}${userId}`);
    return data ? JSON.parse(data) : null;
  }

  static async setUser(userId: number, userData: any) {
    await redis.set(
      `${this.USER_PREFIX}${userId}`,
      JSON.stringify(userData),
      'EX',
      this.DEFAULT_TTL
    );
  }

  static async invalidateUser(userId: number) {
    await redis.del(`${this.USER_PREFIX}${userId}`);
  }
}