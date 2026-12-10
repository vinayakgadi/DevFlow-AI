import os from 'os';
import { checkDatabaseConnection } from '../config/database';
import { env } from '../config/env';

export interface HealthCheckResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  service: string;
  version: string;
  timestamp: string;
  uptimeSeconds: number;
  environment: string;
  system: {
    platform: string;
    nodeVersion: string;
    memoryUsageMB: {
      rss: number;
      heapTotal: number;
      heapUsed: number;
    };
  };
  database: {
    status: 'connected' | 'disconnected';
    engine: string;
    latencyMs: number;
    error?: string;
  };
}

export async function getSystemHealth(): Promise<HealthCheckResponse> {
  const dbHealth = await checkDatabaseConnection();
  const mem = process.memoryUsage();

  const toMB = (bytes: number) => Math.round((bytes / 1024 / 1024) * 100) / 100;

  const isHealthy = dbHealth.connected;

  return {
    status: isHealthy ? 'healthy' : 'degraded',
    service: 'DevFlow AI API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    environment: env.NODE_ENV,
    system: {
      platform: `${os.platform()} (${os.arch()})`,
      nodeVersion: process.version,
      memoryUsageMB: {
        rss: toMB(mem.rss),
        heapTotal: toMB(mem.heapTotal),
        heapUsed: toMB(mem.heapUsed),
      },
    },
    database: {
      status: dbHealth.connected ? 'connected' : 'disconnected',
      engine: 'PostgreSQL',
      latencyMs: dbHealth.latencyMs,
      error: dbHealth.error,
    },
  };
}
