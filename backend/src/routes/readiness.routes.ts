import { Router, Request, Response } from 'express';
import { env } from '../config/env';
import { checkDatabaseConnection } from '../config/database';

const router = Router();

/**
 * GET /api/health/ready
 * Readiness probe verifying PostgreSQL connectivity, latency, and integration readiness flags
 * (never returns secret values).
 */
router.get('/', async (_req: Request, res: Response) => {
  const startedAt = Date.now();
  const dbCheck = await checkDatabaseConnection();
  const probeMs = Date.now() - startedAt;

  const isReady = dbCheck.connected;

  res.status(isReady ? 200 : 503).json({
    success: isReady,
    status: isReady ? 'ready' : 'not_ready',
    environment: env.NODE_ENV,
    uptimeSeconds: Math.round(process.uptime()),
    database: {
      status: dbCheck.connected ? 'connected' : 'disconnected',
      latencyMs: dbCheck.latencyMs ?? probeMs,
    },
    integrations: {
      geminiConfigured: Boolean(env.GEMINI_API_KEY),
      githubAppConfigured: Boolean(
        env.GITHUB_APP_ID && env.GITHUB_APP_SLUG && env.GITHUB_APP_PRIVATE_KEY
      ),
      githubWebhookConfigured: Boolean(env.GITHUB_WEBHOOK_SECRET),
      sentryConfigured: Boolean(env.SENTRY_DSN),
    },
    timestamp: new Date().toISOString(),
  });
});

export default router;
