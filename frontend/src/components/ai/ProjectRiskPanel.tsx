import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Sparkles,
  AlertCircle,
  Loader2,
  Users,
  Clock,
  Bug,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Project, getProjects } from '../../services/project.service';
import { aiService, ProjectRiskResponse } from '../../services/ai.service';
import { AIResponseCard } from './AIResponseCard';

interface ProjectRiskPanelProps {
  defaultProjectId?: string;
}

export const ProjectRiskPanel: React.FC<ProjectRiskPanelProps> = ({
  defaultProjectId,
}) => {
  const { activeOrg } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(defaultProjectId || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProjectRiskResponse | null>(null);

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

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) {
      setError('Please select a project to analyze.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await aiService.analyzeProjectRisks(selectedProjectId);
      setResult(response);
    } catch (err: any) {
      setError(
        err.response?.data?.error?.message ||
          err.message ||
          'Failed to analyze project risks'
      );
    } finally {
      setLoading(false);
    }
  };

  const getSeverityBadge = (sev: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL') => {
    switch (sev) {
      case 'CRITICAL':
        return 'bg-red-50 text-[#DC2626] border-red-200';
      case 'HIGH':
        return 'bg-orange-50 text-orange-700 border-orange-200';
      case 'MEDIUM':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      default:
        return 'bg-blue-50 text-[#2563EB] border-blue-200';
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAnalyze}
        className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 shadow-xs"
      >
        <div>
          <h3 className="text-base font-bold text-[#101C2C] flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#14B8A6]" />
            <span>AI Project Risk Detector</span>
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Inspects overdue tasks, unresolved urgent/critical bugs, sprint schedules, and developer workload distribution to highlight potential delivery risks.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626] flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-end gap-4">
          <div className="flex-1 min-w-[240px]">
            <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
              Select Authorized Project *
            </label>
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

          <button
            type="submit"
            disabled={loading || !selectedProjectId}
            className="inline-flex items-center gap-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{loading ? 'Detecting Project Risks...' : 'Detect Project Risks'}</span>
          </button>
        </div>
      </form>

      {result && (
        <AIResponseCard
          title={`Risk Assessment: [${result.projectFacts.projectKey}] ${result.projectFacts.projectName}`}
          subtitle="Evidence-based engineering risk indicators"
          model={result.model}
          usage={result.usage}
          disclaimer={result.disclaimer}
          copyText={JSON.stringify(result, null, 2)}
        >
          <div className="space-y-6 text-xs">
            {/* Observed Factual Indicators */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] text-[#64748B] flex items-center gap-1">
                  <Clock className="h-3 w-3 text-[#DC2626]" /> Overdue Tasks
                </span>
                <p className="text-xl font-bold text-[#DC2626] mt-1">
                  {result.projectFacts.overdueTasksCount}
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] text-[#64748B] flex items-center gap-1">
                  <Bug className="h-3 w-3 text-[#F59E0B]" /> High/Urgent Open Bugs
                </span>
                <p className="text-xl font-bold text-amber-700 mt-1">
                  {result.projectFacts.highPriorityUnresolvedBugsCount}
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] text-[#64748B]">Unassigned Tasks</span>
                <p className="text-xl font-bold text-[#101C2C] mt-1">
                  {result.projectFacts.unassignedActiveTasks}
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <span className="text-[11px] text-[#64748B] flex items-center gap-1">
                  <Users className="h-3 w-3 text-[#0D9488]" /> Team Members
                </span>
                <p className="text-xl font-bold text-[#0D9488] mt-1">
                  {result.projectFacts.workloadByDeveloper.length}
                </p>
              </div>
            </div>

            {/* Overall Assessment */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5">
              <h4 className="font-bold text-[#101C2C]">Analytical Overview</h4>
              <p className="text-[#1E293B] leading-relaxed">
                {result.riskAnalysis.overallAssessment}
              </p>
            </div>

            {/* Identified Risks */}
            <div className="space-y-3">
              <h4 className="font-bold text-[#101C2C]">
                Identified Risks & Evidence ({result.riskAnalysis.risks.length})
              </h4>
              {result.riskAnalysis.risks.length === 0 ? (
                <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-[#16A34A]">
                  No critical delivery risks flagged from current project data.
                </div>
              ) : (
                <div className="space-y-3">
                  {result.riskAnalysis.risks.map((risk, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#101C2C] text-sm">{risk.title}</span>
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 text-[10px] font-mono text-[#64748B]">
                            {risk.category}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${getSeverityBadge(
                              risk.severity
                            )}`}
                          >
                            {risk.severity}
                          </span>
                        </div>
                      </div>
                      <p className="text-[#1E293B]">
                        <strong className="text-[#101C2C]">Why identified:</strong> {risk.reason}
                      </p>
                      <p className="text-[#0D9488]">
                        <strong>Mitigation:</strong> {risk.recommendation}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Developer Workload Snapshot */}
            {result.projectFacts.workloadByDeveloper.length > 0 && (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
                <h4 className="font-bold text-[#101C2C]">Observed Active Workload per Member</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {result.projectFacts.workloadByDeveloper.map((dev, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 flex items-center justify-between"
                    >
                      <span className="font-medium text-[#101C2C] truncate pr-2">
                        {dev.developerName}
                      </span>
                      <span className="font-mono text-[11px] text-[#0D9488] shrink-0">
                        {dev.activeTaskCount} tasks • {dev.activeBugCount} bugs
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </AIResponseCard>
      )}
    </div>
  );
};
