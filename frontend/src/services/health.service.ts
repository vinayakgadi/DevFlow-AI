import { apiClient } from './api';

export interface HealthCheckData {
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

export async function fetchHealthStatus(): Promise<HealthCheckData> {
  const response = await apiClient.get<HealthCheckData>('/health');
  return response.data;
}
