import React, { useState, useEffect } from 'react';
import {
  Bug,
  Sparkles,
  AlertCircle,
  Loader2,
  Search,
  Wrench,
  Cpu,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { issueService, Issue } from '../../services/issue.service';
import { aiService, AnalyzeIssueResponse } from '../../services/ai.service';
import { AIResponseCard } from './AIResponseCard';
import { SeverityBadge } from '../issues/SeverityBadge';
import { PriorityBadge } from '../issues/PriorityBadge';

interface BugAnalysisPanelProps {
  fixedIssueId?: string;
  fixedIssueKey?: string;
}

export const BugAnalysisPanel: React.FC<BugAnalysisPanelProps> = ({
  fixedIssueId,
  fixedIssueKey,
}) => {
  const { activeOrg } = useAuth();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [selectedIssueId, setSelectedIssueId] = useState<string>(fixedIssueId || '');
  const [additionalContext, setAdditionalContext] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeIssueResponse | null>(null);

  useEffect(() => {
    if (fixedIssueId) {
      setSelectedIssueId(fixedIssueId);
      return;
    }
    if (!activeOrg) return;
    issueService
      .getIssues({ organizationId: activeOrg.id, limit: 50 })
      .then((res) => {
        setIssues(res.issues || []);
        if (res.issues?.length > 0 && !selectedIssueId) {
          setSelectedIssueId(res.issues[0].id);
        }
      })
      .catch(() => {});
  }, [activeOrg, fixedIssueId]);

  const handleAnalyze = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedIssueId) {
      setError('Please select a bug report to analyze.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await aiService.analyzeIssue({
        issueId: selectedIssueId,
        additionalContext: additionalContext.trim() || undefined,
      });
      setResult(response);
    } catch (err: any) {
      setError(
        err.response?.data?.error?.message ||
          err.message ||
          'Failed to analyze issue with Gemini AI'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleAnalyze}
        className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#101C2C] flex items-center gap-2">
              <Bug className="h-4 w-4 text-[#14B8A6]" />
              <span>AI Bug Analyzer {fixedIssueKey ? `(${fixedIssueKey})` : ''}</span>
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Generates root-cause hypotheses, investigation steps, and suggested severity/priority without modifying the issue record.
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626] flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!fixedIssueId && (
          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
              Select Reported Bug *
            </label>
            <select
              value={selectedIssueId}
              onChange={(e) => setSelectedIssueId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
            >
              <option value="">Select an issue...</option>
              {issues.map((issue) => (
                <option key={issue.id} value={issue.id}>
                  [{issue.issueKey}] {issue.title} ({issue.status})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
            Extra Stack Trace / Debugging Notes (Optional)
          </label>
          <textarea
            rows={2}
            value={additionalContext}
            onChange={(e) => setAdditionalContext(e.target.value)}
            placeholder="Paste optional console errors, recent commit context, or environment observations..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading || !selectedIssueId}
            className="inline-flex items-center gap-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{loading ? 'Analyzing Bug Context...' : 'Analyze Bug with AI'}</span>
          </button>
        </div>
      </form>

      {result && (
        <AIResponseCard
          title={`Diagnostic Suggestions for ${result.issueKey}`}
          subtitle="AI-generated engineering analysis"
          model={result.model}
          usage={result.usage}
          disclaimer={result.disclaimer}
          copyText={JSON.stringify(result.analysis, null, 2)}
        >
          <div className="space-y-5 text-xs">
            {/* Suggested Triage Badges */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#101C2C]">Suggested Severity</span>
                  <SeverityBadge severity={result.analysis.suggestedSeverity} size="sm" />
                </div>
                <p className="text-[#64748B] leading-relaxed">
                  {result.analysis.severityReasoning}
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#101C2C]">Suggested Priority</span>
                  <PriorityBadge priority={result.analysis.suggestedPriority} size="sm" />
                </div>
                <p className="text-[#64748B] leading-relaxed">
                  {result.analysis.priorityReasoning}
                </p>
              </div>
            </div>

            {/* Possible Root Causes & Affected Components */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                <h4 className="font-semibold text-[#101C2C] flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-[#DC2626]" />
                  <span>Possible Root Causes</span>
                </h4>
                <ul className="list-disc list-inside space-y-1.5 text-[#1E293B]">
                  {result.analysis.possibleRootCauses.map((cause, i) => (
                    <li key={i}>{cause}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                <h4 className="font-semibold text-[#101C2C] flex items-center gap-1.5">
                  <Cpu className="h-4 w-4 text-[#2563EB]" />
                  <span>Potential Affected Components</span>
                </h4>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {result.analysis.affectedComponents.map((comp, i) => (
                    <span
                      key={i}
                      className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 font-mono text-[11px] text-[#101C2C]"
                    >
                      {comp}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Debugging Approach */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5">
              <h4 className="font-semibold text-[#101C2C] flex items-center gap-1.5">
                <Search className="h-4 w-4 text-[#14B8A6]" />
                <span>Recommended Debugging Approach</span>
              </h4>
              <p className="text-[#1E293B] leading-relaxed">
                {result.analysis.debuggingApproach}
              </p>
            </div>

            {/* Investigation Steps & Potential Fixes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                <h4 className="font-semibold text-[#101C2C]">Suggested Investigation Steps</h4>
                <ol className="list-decimal list-inside space-y-1.5 text-[#1E293B]">
                  {result.analysis.investigationSteps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>

              <div className="rounded-xl border border-green-200 bg-green-50/50 p-4 space-y-2">
                <h4 className="font-semibold text-[#16A34A] flex items-center gap-1.5">
                  <Wrench className="h-4 w-4" />
                  <span>Potential Fixes (Verify Before Applying)</span>
                </h4>
                <ul className="list-disc list-inside space-y-1.5 text-[#1E293B]">
                  {result.analysis.potentialFixes.map((fix, i) => (
                    <li key={i}>{fix}</li>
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
