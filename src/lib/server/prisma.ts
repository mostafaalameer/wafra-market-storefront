import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  __alamirStorefrontPrisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.__alamirStorefrontPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__alamirStorefrontPrisma = prisma;
}
