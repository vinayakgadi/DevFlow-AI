import { env, parseAllowedCorsOrigins } from './config/env';
import express, { Application, Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { requestLogger } from './middlewares/requestLogger';
import { notFoundHandler } from './middlewares/notFoundHandler';
import { AppError, errorHandler } from './middlewares/errorHandler';
import apiRouter from './routes';

export function createApp(): Application {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY);

  // Security headers
  app.use(helmet());

  // Cross-Origin Resource Sharing with strict origin allowlist & credentials support
  const allowedOrigins = parseAllowedCorsOrigins(
    env.CLIENT_ORIGIN,
    env.CLIENT_ORIGINS,
    env.NODE_ENV
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalizedOrigin = origin.trim().replace(/\/+$/, '');
        if (allowedOrigins.includes(normalizedOrigin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // Request logging middleware early to attach correlation IDs to every request
  app.use(requestLogger);

  // Enforce 1MB JSON payload cap on standard routes while permitting base64 attachments (up to 15MB)
  app.use((req: Request, _res: Response, next: NextFunction) => {
    const contentLength = Number(req.headers['content-length'] || 0);
    const isAttachmentUpload = /^\/api\/issues\/[^/]+\/attachments/.test(req.originalUrl || '');
    if (!isAttachmentUpload && contentLength > 1024 * 1024) {
      next(new AppError('Request payload exceeds the 1MB limit for this endpoint', 413));
      return;
    }
    next();
  });

  // Cookie parser for secure HttpOnly refresh token extraction
  app.use(cookieParser(env.COOKIE_SECRET));

  // Body parsers (preserve rawBody for GitHub webhook HMAC-SHA256 verification)
  app.use(
    express.json({
      limit: '15mb',
      verify: (req: any, _res, buf) => {
        if (req.originalUrl && req.originalUrl.startsWith('/api/github/webhook')) {
          req.rawBody = buf;
        }
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Global API rate limiter (excludes health checks and verified webhook deliveries)
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'production' ? 600 : 5000,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path.startsWith('/health') || req.path.startsWith('/github/webhook'),
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests from this IP. Please slow down and try again shortly.',
      },
    },
  });
  app.use('/api', apiLimiter);

  // Root welcome endpoint
  app.get('/', (_req: Request, res: Response) => {
    res.json({
      name: 'DevFlow AI API',
      status: 'active',
      healthCheck: '/api/health',
      documentation: '/docs',
    });
  });

  // Mount API endpoints
  app.use('/api', apiRouter);

  // 404 handler
  app.use(notFoundHandler);

  // Centralized error handler
  app.use(errorHandler);

  return app;
}
