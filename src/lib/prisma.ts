import { PrismaClient } from '@prisma/client'
import { config } from '../config/envSchema';
import { redis } from './redis';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

const prismaClient = globalForPrisma.prisma ?? new PrismaClient()

// 🚀 The "Magic" Part: Automatically clear Redis when a user changes
export const prisma = prismaClient.$extends({
  query: {
    user: {
      async update({ args, query }) {
        const result = await query(args);
        if (result?.id) await redis.del(`user:${result.id}`);
        return result;
      },
      async delete({ args, query }) {
        const result = await query(args);
        if (result?.id) await redis.del(`user:${result.id}`);
        return result;
      }
    }
  }
});

if (config.NODE_ENV !== 'PRODUCTION') globalForPrisma.prisma = prismaClient;