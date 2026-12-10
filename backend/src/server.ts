import { env } from './config/env';
import { createApp } from './app';
import { prisma } from './config/database';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`
🚀 DevFlow AI Backend API running!
📡 URL:         http://localhost:${env.PORT}
🩺 Health Check: http://localhost:${env.PORT}/api/health
🌍 Environment:  ${env.NODE_ENV}
  `);
});

// Graceful shutdown handling
async function handleShutdown(signal: string) {
  console.log(`\n🛑 Received ${signal}. Initiating graceful shutdown...`);

  server.close(async () => {
    console.log('🔒 Closed HTTP server connections.');
    try {
      await prisma.$disconnect();
      console.log('💾 Disconnected from PostgreSQL via Prisma.');
    } catch (err) {
      console.error('Error disconnecting Prisma:', err);
    }
    process.exit(0);
  });

  // Force exit if not cleanly shut down within 10s
  const forceExitTimer = setTimeout(() => {
    console.error('⚠️ Forcefully terminating process after timeout.');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();
}

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  console.error('[UNHANDLED_REJECTION]:', reason instanceof Error ? reason.message : reason);
});

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT_EXCEPTION]:', err);
  handleShutdown('uncaughtException');
});
