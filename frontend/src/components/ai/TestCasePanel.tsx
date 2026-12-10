import React, { useState, useEffect } from 'react';
import {
  FlaskConical,
  Sparkles,
  AlertCircle,
  Loader2,
  CheckCircle2,
  XCircle,
  Sliders,
  ShieldCheck,
  Code2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Project, getProjects } from '../../services/project.service';
import { Task, getTasks } from '../../services/task.service';
import {
  aiService,
  TestCaseGenerationResponse,
  TestCaseItem,
} from '../../services/ai.service';
import { AIResponseCard } from './AIResponseCard';

interface TestCasePanelProps {
  defaultProjectId?: string;
}

export const TestCasePanel: React.FC<TestCasePanelProps> = ({ defaultProjectId }) => {
  const { activeOrg } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(defaultProjectId || '');
  const [inputMode, setInputMode] = useState<'requirement' | 'task'>('requirement');
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [requirement, setRequirement] = useState('');
  const [includeAutomation, setIncludeAutomation] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TestCaseGenerationResponse | null>(null);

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
    if (!activeOrg) return;
    getTasks(selectedProjectId ? { projectId: selectedProjectId } : {})
      .then((list) => {
        setTasks(list);
        if (list.length > 0 && !selectedTaskId) {
          setSelectedTaskId(list[0].id);
        }
      })
      .catch(() => {});
  }, [activeOrg, selectedProjectId]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;

    if (inputMode === 'task' && !selectedTaskId) {
      setError('Please select an existing task.');
      return;
    }
    if (inputMode === 'requirement' && requirement.trim().length < 5) {
      setError('Please enter a requirement (at least 5 characters).');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await aiService.generateTestCases({
        organizationId: activeOrg.id,
        projectId: selectedProjectId || null,
        taskId: inputMode === 'task' ? selectedTaskId : null,
        requirement: inputMode === 'requirement' ? requirement.trim() : undefined,
        includeAutomation,
      });
      setResult(response);
    } catch (err: any) {
      setError(
        err.response?.data?.error?.message || err.message || 'Failed to generate test cases'
      );
    } finally {
      setLoading(false);
    }
  };

  const renderTestSection = (
    title: string,
    items: TestCaseItem[],
    badgeClass: string,
    icon: React.ReactNode
  ) => (
    <div className="space-y-3">
      <h4 className="text-xs font-bold uppercase tracking-wider text-[#101C2C] flex items-center gap-2">
        {icon}
        <span>
          {title} ({items.length})
        </span>
      </h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {items.map((tc) => (
          <div
            key={tc.id}
            className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="font-semibold text-[#101C2C]">{tc.title}</span>
              <span className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded border shrink-0 ${badgeClass}`}>
                {tc.id}
              </span>
            </div>
            {tc.preconditions && (
              <p className="text-[11px] text-[#64748B]">
                <strong className="text-[#1E293B]">Preconditions:</strong> {tc.preconditions}
              </p>
            )}
            <div>
              <span className="text-[11px] font-semibold text-[#1E293B]">Steps:</span>
              <ol className="list-decimal list-inside space-y-0.5 text-[11px] text-[#64748B] mt-0.5">
                {tc.steps.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ol>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-2 text-[11px] text-[#1E293B]">
              <strong className="text-[#0D9488]">Expected:</strong> {tc.expectedResult}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleGenerate}
        className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#101C2C] flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-[#14B8A6]" />
              <span>AI Test Case Generator</span>
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Generate structured positive, negative, boundary, validation, and automation test scenarios from a requirement or task.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1 text-xs">
            <button
              type="button"
              onClick={() => setInputMode('requirement')}
              className={`px-3 py-1 rounded-md font-medium transition-colors ${
                inputMode === 'requirement'
                  ? 'bg-[#14B8A6] text-white'
                  : 'text-[#64748B] hover:text-[#101C2C]'
              }`}
            >
              From Requirement
            </button>
            <button
              type="button"
              onClick={() => setInputMode('task')}
              className={`px-3 py-1 rounded-md font-medium transition-colors ${
                inputMode === 'task'
                  ? 'bg-[#14B8A6] text-white'
                  : 'text-[#64748B] hover:text-[#101C2C]'
              }`}
            >
              From Existing Task
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626] flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
              Project Context
            </label>
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
            >
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.key}] {p.name}
                </option>
              ))}
            </select>
          </div>

          {inputMode === 'task' && (
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
                Select Existing Task *
              </label>
              <select
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
              >
                <option value="">Select a task...</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.taskKey}] {t.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {inputMode === 'requirement' && (
          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
              Feature Requirement or Acceptance Criteria *
            </label>
            <textarea
              rows={3}
              value={requirement}
              onChange={(e) => setRequirement(e.target.value)}
              placeholder="e.g. Password reset flow with single-use SHA-256 hashed tokens expiring after 15 minutes and revoking existing refresh sessions..."
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-[#1E293B] cursor-pointer">
            <input
              type="checkbox"
              checked={includeAutomation}
              onChange={(e) => setIncludeAutomation(e.target.checked)}
              className="h-4 w-4 rounded border-[#CBD5E1] text-[#14B8A6] focus:ring-[#14B8A6]"
            />
            <span>Include suggested automated test scenarios</span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{loading ? 'Generating Test Suite...' : 'Generate Test Cases'}</span>
          </button>
        </div>
      </form>

      {result && (
        <AIResponseCard
          title="Generated QA Test Suite"
          subtitle={result.overview}
          model={result.model}
          usage={result.usage}
          copyText={JSON.stringify(result, null, 2)}
        >
          <div className="space-y-6">
            {renderTestSection(
              'Positive Test Cases',
              result.positiveTestCases,
              'bg-green-50 text-[#16A34A] border-green-200',
              <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
            )}

            {renderTestSection(
              'Negative Test Cases',
              result.negativeTestCases,
              'bg-red-50 text-[#DC2626] border-red-200',
              <XCircle className="h-4 w-4 text-[#DC2626]" />
            )}

            {renderTestSection(
              'Boundary Test Cases',
              result.boundaryTestCases,
              'bg-amber-50 text-amber-700 border-amber-200',
              <Sliders className="h-4 w-4 text-[#F59E0B]" />
            )}

            {renderTestSection(
              'Validation Scenarios',
              result.validationScenarios,
              'bg-blue-50 text-[#2563EB] border-blue-200',
              <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
            )}

            {result.automationScenarios.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#101C2C] flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-[#14B8A6]" />
                  <span>Suggested Automation Scenarios ({result.automationScenarios.length})</span>
                </h4>
                <div className="space-y-3">
                  {result.automationScenarios.map((auto, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#101C2C]">{auto.testName}</span>
                        <span className="rounded bg-teal-50 border border-teal-200 px-2 py-0.5 text-[10px] font-semibold text-[#0D9488]">
                          {auto.framework}
                        </span>
                      </div>
                      <p className="text-[#64748B]">{auto.description}</p>
                      {auto.codeSnippet && (
                        <pre className="rounded-lg bg-[#101C2C] text-teal-50 p-3 overflow-x-auto font-mono text-[11px] leading-relaxed">
                          <code>{auto.codeSnippet}</code>
                        </pre>
                      )}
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
