import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  CheckSquare,
  AlertCircle,
  Loader2,
  CheckCircle2,
  ListChecks,
  Layers,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Project, getProjects } from '../../services/project.service';
import { createTask } from '../../services/task.service';
import {
  aiService,
  GeneratedTaskDraft,
  TaskGenerationResponse,
} from '../../services/ai.service';
import { AIResponseCard } from './AIResponseCard';

interface TaskGenerationPanelProps {
  defaultProjectId?: string;
}

export const TaskGenerationPanel: React.FC<TaskGenerationPanelProps> = ({
  defaultProjectId,
}) => {
  const { activeOrg } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(defaultProjectId || '');
  const [requirement, setRequirement] = useState('');
  const [taskCount, setTaskCount] = useState<number>(4);

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [result, setResult] = useState<TaskGenerationResponse | null>(null);
  const [selectedIndices, setSelectedIndices] = useState<Record<number, boolean>>({});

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

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || requirement.trim().length < 10) {
      setError('Please enter a detailed requirement (at least 10 characters).');
      return;
    }

    setGenerating(true);
    setError(null);
    setSaveSuccess(null);

    try {
      const data = await aiService.generateTasks({
        organizationId: activeOrg.id,
        projectId: selectedProjectId || null,
        requirement: requirement.trim(),
        count: taskCount,
      });

      setResult(data);
      const initialSelection: Record<number, boolean> = {};
      data.tasks.forEach((_, idx) => {
        initialSelection[idx] = true;
      });
      setSelectedIndices(initialSelection);
    } catch (err: any) {
      setError(
        err.response?.data?.error?.message ||
          err.message ||
          'Failed to generate tasks from requirement'
      );
    } finally {
      setGenerating(false);
    }
  };

  const toggleSelect = (index: number) => {
    setSelectedIndices((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  const handleConfirmAndSave = async () => {
    if (!result || !selectedProjectId) {
      setError('Please select a target project before saving generated tasks.');
      return;
    }

    const tasksToSave = result.tasks.filter((_, idx) => selectedIndices[idx]);
    if (tasksToSave.length === 0) {
      setError('Select at least one generated task to save.');
      return;
    }

    setSaving(true);
    setError(null);
    setSaveSuccess(null);

    try {
      for (const draft of tasksToSave) {
        const formattedDesc = [
          draft.description,
          '',
          `Estimated Complexity: ${draft.estimatedComplexity}`,
          '',
          'Acceptance Criteria:',
          ...draft.acceptanceCriteria.map((c) => `- ${c}`),
          '',
          ...(draft.suggestedSubtasks.length > 0
            ? ['Suggested Subtasks:', ...draft.suggestedSubtasks.map((s) => `- [ ] ${s}`), '']
            : []),
          ...(draft.implementationSteps.length > 0
            ? [
                'Implementation Steps:',
                ...draft.implementationSteps.map((step, i) => `${i + 1}. ${step}`),
              ]
            : []),
        ].join('\n');

        await createTask({
          projectId: selectedProjectId,
          title: draft.title,
          description: formattedDesc,
          priority: draft.suggestedPriority,
          status: 'TODO',
        });
      }

      setSaveSuccess(
        `Confirmed & saved ${tasksToSave.length} task(s) to project [${
          projects.find((p) => p.id === selectedProjectId)?.key || 'Project'
        }].`
      );
    } catch (err: any) {
      setError(
        err?.response?.data?.error?.message || err?.message || 'Failed while saving confirmed tasks to project'
      );
    } finally {
      setSaving(false);
    }
  };

  const getPriorityBadge = (priority: GeneratedTaskDraft['suggestedPriority']) => {
    switch (priority) {
      case 'URGENT':
        return 'bg-red-50 text-[#DC2626] border-red-200';
      case 'HIGH':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'MEDIUM':
        return 'bg-teal-50 text-[#0D9488] border-teal-200';
      default:
        return 'bg-slate-100 text-[#64748B] border-[#E2E8F0]';
    }
  };

  const selectedCount = result
    ? result.tasks.filter((_, idx) => selectedIndices[idx]).length
    : 0;

  return (
    <div className="space-y-6">
      {/* Input Form */}
      <form
        onSubmit={handleGenerate}
        className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 shadow-xs"
      >
        <div>
          <h3 className="text-base font-bold text-[#101C2C]">Requirement-to-Task Generator</h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Describe a feature or product requirement. AI generates structured tasks for your explicit review before saving anything to PostgreSQL.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626] flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {saveSuccess && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-xs text-[#16A34A] flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{saveSuccess}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
              Target Project
            </label>
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
            >
              <option value="">No Specific Project (Preview Only)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.key}] {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
              Tasks to Draft (1-10)
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={taskCount}
              onChange={(e) => setTaskCount(Number(e.target.value) || 4)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
            Software Requirement Specification *
          </label>
          <textarea
            rows={4}
            required
            value={requirement}
            onChange={(e) => setRequirement(e.target.value)}
            placeholder="e.g. Build an audit export module allowing organization managers to export sprint task history and bug resolution metrics as CSV and JSON with RBAC authorization and rate limiting..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{generating ? 'Generating Task Drafts...' : 'Generate Task Drafts'}</span>
          </button>
        </div>
      </form>

      {/* Review & Confirm Generated Tasks */}
      {result && (
        <AIResponseCard
          title="Generated Task Drafts (Review Required)"
          subtitle={result.summary}
          model={result.model}
          usage={result.usage}
          disclaimer="These tasks have NOT been saved to the database yet. Review, uncheck any unwanted items, and click Confirm & Save Selected Tasks."
          copyText={JSON.stringify(result.tasks, null, 2)}
          headerRight={
            <button
              type="button"
              onClick={handleConfirmAndSave}
              disabled={saving || selectedCount === 0 || !selectedProjectId}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] px-3 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-50"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              <span>
                {saving
                  ? 'Saving...'
                  : `Confirm & Save ${selectedCount} Selected Task${selectedCount === 1 ? '' : 's'}`}
              </span>
            </button>
          }
        >
          <div className="space-y-4">
            {result.tasks.map((draft, idx) => (
              <div
                key={idx}
                className={`rounded-xl border p-4 transition-colors ${
                  selectedIndices[idx]
                    ? 'border-[#14B8A6]/50 bg-[#F8FAFC]'
                    : 'border-[#E2E8F0] bg-white opacity-60'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedIndices[idx])}
                      onChange={() => toggleSelect(idx)}
                      className="mt-1 h-4 w-4 rounded border-[#CBD5E1] text-[#14B8A6] focus:ring-[#14B8A6]"
                    />
                    <div>
                      <h4 className="text-sm font-bold text-[#101C2C]">{draft.title}</h4>
                      <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                        {draft.description}
                      </p>
                    </div>
                  </label>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${getPriorityBadge(
                        draft.suggestedPriority
                      )}`}
                    >
                      {draft.suggestedPriority}
                    </span>
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-[#101C2C] text-white">
                      Size: {draft.estimatedComplexity}
                    </span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 pl-6 text-xs">
                  <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                    <div className="font-semibold text-[#101C2C] mb-1.5 flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                      <span>Acceptance Criteria</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-[#64748B] text-[11px]">
                      {draft.acceptanceCriteria.map((ac, i) => (
                        <li key={i}>{ac}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                    <div className="font-semibold text-[#101C2C] mb-1.5 flex items-center gap-1.5">
                      <ListChecks className="h-3.5 w-3.5 text-[#14B8A6]" />
                      <span>Suggested Subtasks</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-[#64748B] text-[11px]">
                      {draft.suggestedSubtasks.map((sub, i) => (
                        <li key={i}>{sub}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                    <div className="font-semibold text-[#101C2C] mb-1.5 flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-[#2563EB]" />
                      <span>Implementation Steps</span>
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-[#64748B] text-[11px]">
                      {draft.implementationSteps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </AIResponseCard>
      )}
    </div>
  );
};
