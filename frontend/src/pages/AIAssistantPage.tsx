import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bot,
  MessageSquare,
  ListPlus,
  Bug,
  FlaskConical,
  Layers,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { aiService, AIStatus } from '../services/ai.service';
import { AIChatInterface } from '../components/ai/AIChatInterface';
import { TaskGenerationPanel } from '../components/ai/TaskGenerationPanel';
import { BugAnalysisPanel } from '../components/ai/BugAnalysisPanel';
import { TestCasePanel } from '../components/ai/TestCasePanel';
import { SprintSummaryPanel } from '../components/ai/SprintSummaryPanel';
import { ProjectRiskPanel } from '../components/ai/ProjectRiskPanel';

type AITab = 'chat' | 'tasks' | 'bug' | 'tests' | 'sprint' | 'risks';

export const AIAssistantPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as AITab) || 'chat';
  const defaultProjectId = searchParams.get('projectId') || undefined;
  const defaultIssueId = searchParams.get('issueId') || undefined;

  const [activeTab, setActiveTab] = useState<AITab>(initialTab);
  const [status, setStatus] = useState<AIStatus | null>(null);

  useEffect(() => {
    aiService.getStatus().then(setStatus).catch(() => {});
  }, []);

  const handleTabChange = (tab: AITab) => {
    setActiveTab(tab);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', tab);
    setSearchParams(nextParams, { replace: true });
  };

  const tabs: { id: AITab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'chat', label: 'Engineering Chat', icon: MessageSquare },
    { id: 'tasks', label: 'Task Generator', icon: ListPlus },
    { id: 'bug', label: 'Bug Analyzer', icon: Bug },
    { id: 'tests', label: 'Test Case Generator', icon: FlaskConical },
    { id: 'sprint', label: 'Sprint Summarizer', icon: Layers },
    { id: 'risks', label: 'Risk Detector', icon: ShieldAlert },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#101C2C] text-[#14B8A6] shadow-xs">
            <Bot className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#101C2C] tracking-tight">
              AI Engineering Assistant
            </h1>
            <p className="text-xs text-[#64748B]">
              Powered by Google Gemini SDK — Generate tasks, diagnose bugs, design QA suites, and inspect sprint/project risks.
            </p>
          </div>
        </div>

        {/* Safe Model & Configuration Badge (Never exposes API key) */}
        {status && (
          <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs shadow-xs">
            {status.configured ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#16A34A]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Gemini Ready</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
                <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B]" />
                <span>API Key Not Configured</span>
              </span>
            )}
            <span className="text-[#CBD5E1]">|</span>
            <span className="font-mono text-[11px] text-[#0D9488] font-semibold">
              {status.model}
            </span>
          </div>
        )}
      </div>

      {/* Warning banner when GEMINI_API_KEY is not configured */}
      {status && !status.configured && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#101C2C]">
              Google Gemini API key is not configured on the backend server
            </p>
            <p className="mt-0.5 leading-relaxed">
              Set <code className="rounded bg-white px-1.5 py-0.5 border border-amber-200 font-mono">GEMINI_API_KEY</code> in{' '}
              <code className="rounded bg-white px-1.5 py-0.5 border border-amber-200 font-mono">backend/.env</code> and restart the backend server to run live AI generations.
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-xs">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-[#101C2C] text-white shadow-xs'
                  : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#101C2C]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-[#14B8A6]' : 'text-[#64748B]'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      <div>
        {activeTab === 'chat' && <AIChatInterface defaultProjectId={defaultProjectId} />}
        {activeTab === 'tasks' && <TaskGenerationPanel defaultProjectId={defaultProjectId} />}
        {activeTab === 'bug' && <BugAnalysisPanel fixedIssueId={defaultIssueId} />}
        {activeTab === 'tests' && <TestCasePanel defaultProjectId={defaultProjectId} />}
        {activeTab === 'sprint' && <SprintSummaryPanel defaultProjectId={defaultProjectId} />}
        {activeTab === 'risks' && <ProjectRiskPanel defaultProjectId={defaultProjectId} />}
      </div>
    </div>
  );
};
