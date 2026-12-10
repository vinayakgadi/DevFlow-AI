import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';

function redactSensitiveQuery(url: string): string {
  return url.replace(
    /([?&](?:key|token|secret|password|code|access_token|refresh_token)=)[^&]*/gi,
    '$1[REDACTED]'
  );
}

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  const { method, originalUrl } = req;
  const incomingId = req.header('x-request-id');
  const requestId =
    incomingId && /^[a-zA-Z0-9_-]{8,64}$/.test(incomingId)
      ? incomingId
      : crypto.randomUUID();

  (req as Request & { requestId?: string }).requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    const durationMs = Date.now() - start;
    const statusCode = res.statusCode;
    const safeUrl = redactSensitiveQuery(originalUrl);

    if (env.NODE_ENV === 'production') {
      if (env.LOG_LEVEL === 'error' && statusCode < 500) return;
      if (env.LOG_LEVEL === 'warn' && statusCode < 400) return;
      console.log(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info',
          requestId,
          method,
          path: safeUrl,
          statusCode,
          durationMs,
        })
      );
      return;
    }

    const color = statusCode >= 500 ? '\x1b[31m' : statusCode >= 400 ? '\x1b[33m' : '\x1b[32m';
    console.log(`[HTTP] ${method} ${safeUrl} ${color}${statusCode}\x1b[0m - ${durationMs}ms (${requestId.slice(0, 8)})`);
  });

  next();
}
