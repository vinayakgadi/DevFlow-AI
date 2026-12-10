import { PrismaClient } from '@prisma/client';
import { env } from './env';

declare global {
  // Allow global `var` declarations for development hot reloading
  // eslint-disable-next-line no-var
  var __prismaClient: PrismaClient | undefined;
}

export const prisma =
  global.__prismaClient ||
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  global.__prismaClient = prisma;
}

export async function checkDatabaseConnection(): Promise<{ connected: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    // Perform a fast roundtrip query
    await prisma.$queryRaw`SELECT 1`;
    const latencyMs = Date.now() - start;
    return { connected: true, latencyMs };
  } catch (error: any) {
    const latencyMs = Date.now() - start;
    return {
      connected: false,
      latencyMs,
      error: error?.message || 'Database connection failed',
    };
  }
}
