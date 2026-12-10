import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;

  constructor(message: string, statusCode = 500, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}

function reportServerError(err: Error, req: Request): void {
  const requestId = (req as Request & { requestId?: string }).requestId;
  const payload = {
    level: 'error',
    event: 'UNHANDLED_EXCEPTION',
    requestId,
    method: req.method,
    path: req.path,
    message: err.message,
    sentryConfigured: Boolean(env.SENTRY_DSN),
  };

  if (env.NODE_ENV === 'production') {
    console.error(JSON.stringify(payload));
  } else {
    console.error('[UNHANDLED_EXCEPTION]:', err);
  }
}

export function errorHandler(
  err: Error | AppError | ZodError,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = (req as Request & { requestId?: string }).requestId;

  // Handle oversized request bodies cleanly
  if ((err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({
      success: false,
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the maximum allowed size',
      },
    });
    return;
  }

  // Handle Zod validation errors
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request input parameters',
        details: err.errors,
      },
    });
    return;
  }

  // Handle known operational AppError
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: 'APP_ERROR',
        message: err.message,
      },
    });
    return;
  }

  // Unhandled internal server errors
  reportServerError(err, req);

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: env.NODE_ENV === 'production' ? 'An unexpected server error occurred' : err.message,
      requestId,
      stack: env.NODE_ENV === 'development' ? err.stack : undefined,
    },
  });
}
