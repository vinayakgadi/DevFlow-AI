import React, { useEffect, useState, useCallback } from 'react';
import {
  Server,
  Database,
  Globe,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Clock,
  Cpu,
  Activity,
} from 'lucide-react';
import { fetchHealthStatus, HealthCheckData } from '../../services/health.service';

export const ApiHealthStatus: React.FC = () => {
  const [data, setData] = useState<HealthCheckData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<Date>(new Date());

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchHealthStatus();
      setData(result);
    } catch (err: any) {
      setError(err.message || 'Unable to reach backend service');
      setData(null);
    } finally {
      setLoading(false);
      setLastChecked(new Date());
    }
  }, []);

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 30000);
    return () => clearInterval(interval);
  }, [checkHealth]);

  const formatUptime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const hrs = Math.floor(mins / 60);
    if (hrs > 0) return `${hrs}h ${mins % 60}m`;
    if (mins > 0) return `${mins}m ${seconds % 60}s`;
    return `${seconds}s`;
  };

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488] border border-teal-200">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-semibold text-[#101C2C] tracking-tight flex items-center gap-2">
              System Infrastructure & Health Matrix
              {loading && <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#64748B]" />}
            </h3>
            <p className="text-xs text-[#64748B]">
              Live telemetry across Frontend, Express API, and PostgreSQL layers
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-[#64748B] flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            Last checked: {lastChecked.toLocaleTimeString()}
          </span>
          <button
            onClick={checkHealth}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg bg-white hover:bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#1E293B] transition-colors border border-[#E2E8F0] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-[#14B8A6]' : 'text-[#64748B]'}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Error Alert if Offline */}
      {error && (
        <div className="mt-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-[#DC2626]">
          <XCircle className="h-5 w-5 text-[#DC2626] shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-[#DC2626]">Backend Communication Error</p>
            <p className="mt-0.5 text-xs text-red-700">{error}</p>
            <p className="mt-2 text-xs text-[#64748B]">
              Check if the backend is running at{' '}
              <code className="bg-white border border-[#E2E8F0] px-1.5 py-0.5 rounded text-[#1E293B]">
                http://localhost:5000
              </code>{' '}
              and CORS allows{' '}
              <code className="bg-white border border-[#E2E8F0] px-1.5 py-0.5 rounded text-[#1E293B]">
                http://localhost:5173
              </code>.
            </p>
          </div>
        </div>
      )}

      {/* 3-Tier Status Grid */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Tier 1: Frontend Status */}
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition-colors hover:border-slate-300">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-50 text-[#2563EB] border border-blue-200">
                <Globe className="h-4 w-4" />
              </div>
              <span className="font-medium text-sm text-[#1E293B]">Frontend Layer</span>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-[#16A34A] border border-green-200">
              <CheckCircle2 className="h-3 w-3" />
              Operational
            </span>
          </div>

          <div className="mt-4 space-y-2 text-xs">
            <div className="flex justify-between text-[#64748B]">
              <span>Framework:</span>
              <span className="text-[#1E293B] font-mono">React 19 + Vite</span>
            </div>
            <div className="flex justify-between text-[#64748B]">
              <span>TypeScript:</span>
              <span className="text-[#16A34A] font-mono font-medium">Strict Mode</span>
            </div>
            <div className="flex justify-between text-[#64748B]">
              <span>Port:</span>
              <span className="text-[#1E293B] font-mono">5173</span>
            </div>
          </div>
        </div>

        {/* Tier 2: Backend Status */}
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition-colors hover:border-slate-300">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#101C2C] text-white">
                <Server className="h-4 w-4" />
              </div>
              <span className="font-medium text-sm text-[#1E293B]">Express API</span>
            </div>
            {data ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium border ${
                  data.status === 'healthy'
                    ? 'bg-green-50 text-[#16A34A] border-green-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                {data.status === 'healthy' ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <AlertTriangle className="h-3 w-3" />
                )}
                {data.status === 'healthy' ? 'Healthy' : 'Degraded'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-[#DC2626] border border-red-200">
                <XCircle className="h-3 w-3" />
                Offline
              </span>
            )}
          </div>

          <div className="mt-4 space-y-2 text-xs">
            <div className="flex justify-between text-[#64748B]">
              <span>Endpoint:</span>
              <span className="text-[#1E293B] font-mono">/api/health</span>
            </div>
            <div className="flex justify-between text-[#64748B]">
              <span>Uptime:</span>
              <span className="text-[#1E293B] font-mono">
                {data ? formatUptime(data.uptimeSeconds) : '—'}
              </span>
            </div>
            <div className="flex justify-between text-[#64748B]">
              <span>Memory (Heap):</span>
              <span className="text-[#1E293B] font-mono">
                {data ? `${data.system.memoryUsageMB.heapUsed} MB` : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Tier 3: Database Status */}
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition-colors hover:border-slate-300">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-teal-50 text-[#0D9488] border border-teal-200">
                <Database className="h-4 w-4" />
              </div>
              <span className="font-medium text-sm text-[#1E293B]">Database Layer</span>
            </div>
            {data?.database.status === 'connected' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-[#16A34A] border border-green-200">
                <CheckCircle2 className="h-3 w-3" />
                Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-[#DC2626] border border-red-200">
                <XCircle className="h-3 w-3" />
                Disconnected
              </span>
            )}
          </div>

          <div className="mt-4 space-y-2 text-xs">
            <div className="flex justify-between text-[#64748B]">
              <span>Engine:</span>
              <span className="text-[#1E293B] font-mono">PostgreSQL</span>
            </div>
            <div className="flex justify-between text-[#64748B]">
              <span>Database:</span>
              <span className="text-[#1E293B] font-mono">devflow_db</span>
            </div>
            <div className="flex justify-between text-[#64748B]">
              <span>Query Latency:</span>
              <span className="text-[#16A34A] font-mono font-medium">
                {data?.database.latencyMs !== undefined ? `${data.database.latencyMs} ms` : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Diagnostic Metadata Footer */}
      {data && (
        <div className="mt-5 pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between text-xs text-[#64748B] gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-3.5 w-3.5 text-[#14B8A6]" />
            <span>
              Host Runtime:{' '}
              <span className="text-[#1E293B] font-mono">
                {data.system.platform} ({data.system.nodeVersion})
              </span>
            </span>
          </div>
          <div>
            <span>
              Prisma ORM Client: <span className="text-[#16A34A] font-mono font-medium">Active</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
