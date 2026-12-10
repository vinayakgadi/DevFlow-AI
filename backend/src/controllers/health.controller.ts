import { Request, Response, NextFunction } from 'express';
import { getSystemHealth } from '../services/health.service';

export async function healthCheckController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const health = await getSystemHealth();
    const httpStatus = health.status === 'healthy' ? 200 : 503;
    res.status(httpStatus).json(health);
  } catch (error) {
    next(error);
  }
}
