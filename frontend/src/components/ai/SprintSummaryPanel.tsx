import React, { useState, useEffect } from 'react';
import {
  Layers,
  Sparkles,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Project, getProjects } from '../../services/project.service';
import { Sprint, getProjectSprints } from '../../services/sprint.service';
import { aiService, SprintSummaryResponse } from '../../services/ai.service';
import { AIResponseCard } from './AIResponseCard';

interface SprintSummaryPanelProps {
  defaultProjectId?: string;
}

export const SprintSummaryPanel: React.FC<SprintSummaryPanelProps> = ({
  defaultProjectId,
}) => {
  const { activeOrg } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(defaultProjectId || '');
  const [selectedSprintId, setSelectedSprintId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SprintSummaryResponse | null>(null);

  useEffect(() => {
    if (!activeOrg) return;
    getProjects(activeOrg.id)
      .then((list) => {
        setProjects(list);
        if (!selectedProjectId && list.length > 0) {
          setSelectedProjectId(list[0].id);
        }
      })
      .catch(() => {});
  }, [activeOrg]);

  useEffect(() => {
    if (!selectedProjectId) {
      setSprints([]);
      setSelectedSprintId('');
      return;
    }
    getProjectSprints(selectedProjectId)
      .then((list) => {
        setSprints(list);
        if (list.length > 0) {
          setSelectedSprintId(list[0].id);
        } else {
          setSelectedSprintId('');
        }
      })
      .catch(() => {});
  }, [selectedProjectId]);

  const handleSummarize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSprintId) {
      setError('Please select a sprint to summarize.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await aiService.summarizeSprint(selectedSprintId);
      setResult(response);
    } catch (err: any) {
      setError(
        err.response?.data?.error?.message || err.message || 'Failed to summarize sprint'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSummarize}
        className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 shadow-xs"
      >
        <div>
          <h3 className="text-base font-bold text-[#101C2C] flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#14B8A6]" />
            <span>AI Sprint Summarizer</span>
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Analyzes real PostgreSQL sprint task records to report completion velocity, overdue items, delivery risks, and next actions.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626] flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1.5">Project</label>
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.key}] {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1.5">Sprint *</label>
            <select
              value={selectedSprintId}
              onChange={(e) => setSelectedSprintId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
            >
              {sprints.length === 0 ? (
                <option value="">No sprints found in project</option>
              ) : (
                sprints.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.status})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading || !selectedSprintId}
            className="inline-flex items-center gap-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{loading ? 'Summarizing Sprint Data...' : 'Summarize Sprint'}</span>
          </button>
        </div>
      </form>

      {result && (
        <AIResponseCard
          title={`Sprint Summary: ${result.metrics.sprintName}`}
          subtitle={`Status: ${result.metrics.sprintStatus} • ${result.metrics.progressPercentage}% Complete`}
          model={result.model}
          usage={result.usage}
          copyText={JSON.stringify(result, null, 2)}
        >
          <div className="space-y-6 text-xs">
            {/* Actual Database Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] text-[#64748B]">Progress</span>
                <p className="text-xl font-bold text-[#0D9488] mt-0.5">
                  {result.metrics.progressPercentage}%
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] text-[#64748B]">Completed</span>
                <p className="text-xl font-bold text-[#16A34A] mt-0.5">
                  {result.metrics.completedCount}
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] text-[#64748B]">In Progress</span>
                <p className="text-xl font-bold text-[#0D9488] mt-0.5">
                  {result.metrics.inProgressCount}
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] text-[#64748B]">Pending</span>
                <p className="text-xl font-bold text-[#2563EB] mt-0.5">
                  {result.metrics.pendingCount}
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] text-[#64748B]">Overdue</span>
                <p className="text-xl font-bold text-[#DC2626] mt-0.5">
                  {result.metrics.overdueCount}
                </p>
              </div>
            </div>

            {/* Executive Summary */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5">
              <h4 className="font-bold text-[#101C2C]">Executive Summary</h4>
              <p className="text-[#1E293B] leading-relaxed">{result.aiSummary.executiveSummary}</p>
            </div>

            {/* Delivery Risks & Next Actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-2">
                <h4 className="font-bold text-amber-800 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-[#F59E0B]" />
                  <span>Potential Delivery Risks</span>
                </h4>
                {result.aiSummary.deliveryRisks.length === 0 ? (
                  <p className="text-[#64748B] italic">No major delivery risks detected.</p>
                ) : (
                  <ul className="list-disc list-inside space-y-1.5 text-[#1E293B]">
                    {result.aiSummary.deliveryRisks.map((risk, i) => (
                      <li key={i}>{risk}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 space-y-2">
                <h4 className="font-bold text-[#0D9488] flex items-center gap-1.5">
                  <ArrowRight className="h-4 w-4" />
                  <span>Suggested Next Actions</span>
                </h4>
                <ul className="list-disc list-inside space-y-1.5 text-[#1E293B]">
                  {result.aiSummary.suggestedNextActions.map((act, i) => (
                    <li key={i}>{act}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Factual Task Lists */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                <h5 className="font-semibold text-[#16A34A] flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Completed ({result.metrics.completedTasks.length})</span>
                </h5>
                <ul className="space-y-1 text-[11px] text-[#64748B]">
                  {result.metrics.completedTasks.map((t) => (
                    <li key={t.taskKey}>
                      <span className="font-mono text-[#101C2C]">{t.taskKey}</span> {t.title}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                <h5 className="font-semibold text-[#0D9488] flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  <span>In Progress ({result.metrics.inProgressTasks.length})</span>
                </h5>
                <ul className="space-y-1 text-[11px] text-[#64748B]">
                  {result.metrics.inProgressTasks.map((t) => (
                    <li key={t.taskKey}>
                      <span className="font-mono text-[#101C2C]">{t.taskKey}</span> {t.title}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                <h5 className="font-semibold text-[#2563EB]">
                  Pending ({result.metrics.pendingTasks.length})
                </h5>
                <ul className="space-y-1 text-[11px] text-[#64748B]">
                  {result.metrics.pendingTasks.map((t) => (
                    <li key={t.taskKey}>
                      <span className="font-mono text-[#101C2C]">{t.taskKey}</span> {t.title}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </AIResponseCard>
      )}
    </div>
  );
};
