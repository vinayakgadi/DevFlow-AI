import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  FolderKanban,
  Gauge,
  Users,
  Bug,
  Calendar,
  AlertCircle,
  Loader2,
  Info,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Download,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getProjects, Project } from '../services/project.service';
import {
  analyticsService,
  BugAnalyticsResponse,
  ProjectAnalyticsResponse,
  SprintAnalyticsResponse,
  TeamAnalyticsResponse,
} from '../services/analytics.service';
import { DonutChartCard, LineTrendChartCard } from '../components/analytics/AnalyticsCharts';

type AnalyticsTab = 'projects' | 'sprints' | 'team' | 'bugs';

export const AnalyticsPage: React.FC = () => {
  const { activeOrg } = useAuth();
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('projects');
  const [projects, setProjects] = useState<Project[]>([]);

  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedSprintId, setSelectedSprintId] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const [projectAnalytics, setProjectAnalytics] = useState<ProjectAnalyticsResponse | null>(null);
  const [sprintAnalytics, setSprintAnalytics] = useState<SprintAnalyticsResponse | null>(null);
  const [teamAnalytics, setTeamAnalytics] = useState<TeamAnalyticsResponse | null>(null);
  const [bugAnalytics, setBugAnalytics] = useState<BugAnalyticsResponse | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [exportingType, setExportingType] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    if (!activeOrg?.id) return;
    try {
      setLoading(true);
      setError(null);
      const baseParams = {
        organizationId: activeOrg.id,
        projectId: selectedProjectId || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      };

      const [projList, projRes, sprintRes, teamRes, bugRes] = await Promise.all([
        getProjects(activeOrg.id),
        analyticsService.getProjectAnalytics(baseParams),
        analyticsService.getSprintAnalytics({
          ...baseParams,
          sprintId: selectedSprintId || undefined,
        }),
        analyticsService.getTeamAnalytics(baseParams),
        analyticsService.getBugAnalytics(baseParams),
      ]);

      setProjects(projList);
      setProjectAnalytics(projRes);
      setSprintAnalytics(sprintRes);
      setTeamAnalytics(teamRes);
      setBugAnalytics(bugRes);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, selectedProjectId, selectedSprintId, startDate, endDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleExportCsv = async (
    type: 'projects' | 'tasks' | 'sprints' | 'team' | 'bugs',
    label: string
  ) => {
    if (!activeOrg?.id) return;
    try {
      setExportingType(type);
      setExportSuccess(null);
      setExportError(null);
      const filename = await analyticsService.exportCsv(type, {
        organizationId: activeOrg.id,
        projectId: selectedProjectId || undefined,
        sprintId: selectedSprintId || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setExportSuccess(`Exported ${label} (${filename}).`);
    } catch (err: any) {
      setExportError(
        err.response?.data?.error?.message || err.message || `Failed to export ${label}`
      );
    } finally {
      setExportingType(null);
    }
  };

  if (!activeOrg) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
        Select an organization to view analytics.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#101C2C] px-3 py-1 text-[11px] font-semibold text-white mb-2">
            <BarChart3 className="h-3.5 w-3.5 text-[#14B8A6]" />
            <span>Analytics &amp; Insights</span>
          </div>
          <h1 className="text-2xl font-bold text-[#101C2C]">
            Engineering &amp; Delivery Analytics
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Real-time metrics calculated from {activeOrg.name} projects, sprints, tasks, and bugs.
          </p>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-xs">
          <div>
            <label className="block text-[10px] font-semibold uppercase text-[#64748B] mb-1">
              Project
            </label>
            <select
              value={selectedProjectId}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setSelectedSprintId('');
              }}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none"
            >
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.key}] {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-[#64748B] mb-1 flex items-center gap-1">
              <Calendar className="h-3 w-3" /> Start Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-[#64748B] mb-1 flex items-center gap-1">
              <Calendar className="h-3 w-3" /> End Date
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none"
            />
          </div>

          {(selectedProjectId || startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setSelectedProjectId('');
                setSelectedSprintId('');
                setStartDate('');
                setEndDate('');
              }}
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#101C2C]"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {exportSuccess && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-[#16A34A]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{exportSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportSuccess(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {exportError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{exportError}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportError(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Module Tabs + Contextual CSV Export Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#E2E8F0] pb-1">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { id: 'projects', label: 'Project Analytics', icon: FolderKanban },
            { id: 'sprints', label: 'Sprint Analytics', icon: Gauge },
            { id: 'team', label: 'Team Workload', icon: Users },
            { id: 'bugs', label: 'Bug Analytics', icon: Bug },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as AnalyticsTab)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#14B8A6] text-[#0D9488] font-semibold'
                    : 'border-transparent text-[#64748B] hover:text-[#101C2C]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 pb-1">
          {activeTab === 'projects' && (
            <>
              <button
                type="button"
                disabled={Boolean(exportingType)}
                onClick={() => handleExportCsv('projects', 'Project Analytics CSV')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#101C2C] hover:border-[#14B8A6] hover:text-[#0D9488] disabled:opacity-50 transition-colors"
              >
                {exportingType === 'projects' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#14B8A6]" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-[#14B8A6]" />
                )}
                <span>Export Projects CSV</span>
              </button>
              <button
                type="button"
                disabled={Boolean(exportingType)}
                onClick={() => handleExportCsv('tasks', 'Task Reports CSV')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#101C2C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#182940] disabled:opacity-50 transition-colors"
              >
                {exportingType === 'tasks' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#14B8A6]" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-[#14B8A6]" />
                )}
                <span>Export Task Reports CSV</span>
              </button>
            </>
          )}
          {activeTab === 'sprints' && (
            <button
              type="button"
              disabled={Boolean(exportingType)}
              onClick={() => handleExportCsv('sprints', 'Sprint Analytics CSV')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#101C2C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#182940] disabled:opacity-50 transition-colors"
            >
              {exportingType === 'sprints' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#14B8A6]" />
              ) : (
                <Download className="h-3.5 w-3.5 text-[#14B8A6]" />
              )}
              <span>Export Sprint CSV</span>
            </button>
          )}
          {activeTab === 'team' && (
            <button
              type="button"
              disabled={Boolean(exportingType)}
              onClick={() => handleExportCsv('team', 'Team Workload CSV')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#101C2C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#182940] disabled:opacity-50 transition-colors"
            >
              {exportingType === 'team' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#14B8A6]" />
              ) : (
                <Download className="h-3.5 w-3.5 text-[#14B8A6]" />
              )}
              <span>Export Team Workload CSV</span>
            </button>
          )}
          {activeTab === 'bugs' && (
            <button
              type="button"
              disabled={Boolean(exportingType)}
              onClick={() => handleExportCsv('bugs', 'Bug Analytics CSV')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#101C2C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#182940] disabled:opacity-50 transition-colors"
            >
              {exportingType === 'bugs' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#14B8A6]" />
              ) : (
                <Download className="h-3.5 w-3.5 text-[#14B8A6]" />
              )}
              <span>Export Bug Analytics CSV</span>
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-xs text-[#64748B]">
          <Loader2 className="h-5 w-5 animate-spin text-[#14B8A6]" />
          <span>Calculating live analytics from PostgreSQL...</span>
        </div>
      ) : (
        <>
          {/* MODULE 1: PROJECT ANALYTICS */}
          {activeTab === 'projects' && projectAnalytics && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: 'Total Projects', value: projectAnalytics.summary.totalProjects, accent: 'text-[#101C2C]' },
                  { label: 'Active Projects', value: projectAnalytics.summary.activeProjects, accent: 'text-[#14B8A6]' },
                  { label: 'Completed Projects', value: projectAnalytics.summary.completedProjects, accent: 'text-[#16A34A]' },
                  { label: 'Completion Rate', value: `${projectAnalytics.summary.projectCompletionPercentage}%`, accent: 'text-[#0D9488]' },
                  { label: 'Total Tasks', value: projectAnalytics.summary.totalTasks, accent: 'text-[#101C2C]' },
                  { label: 'Completed Tasks', value: projectAnalytics.summary.completedTasks, accent: 'text-[#16A34A]' },
                  { label: 'Pending Tasks', value: projectAnalytics.summary.pendingTasks, accent: 'text-[#2563EB]' },
                  { label: 'Overdue Tasks', value: projectAnalytics.summary.overdueTasks, accent: 'text-[#DC2626]' },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs"
                  >
                    <p className="text-[11px] font-medium text-[#64748B]">{kpi.label}</p>
                    <p className={`text-2xl font-bold mt-1 ${kpi.accent}`}>{kpi.value}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <DonutChartCard
                  title="Task Status Distribution"
                  subtitle="Breakdown across all workflow stages"
                  segments={[
                    { label: 'Done', value: projectAnalytics.taskStatusDistribution.DONE, color: '#16A34A' },
                    { label: 'In Review', value: projectAnalytics.taskStatusDistribution.IN_REVIEW, color: '#2563EB' },
                    { label: 'In Progress', value: projectAnalytics.taskStatusDistribution.IN_PROGRESS, color: '#14B8A6' },
                    { label: 'To Do', value: projectAnalytics.taskStatusDistribution.TODO, color: '#F59E0B' },
                    { label: 'Backlog', value: projectAnalytics.taskStatusDistribution.BACKLOG, color: '#64748B' },
                  ]}
                />

                <DonutChartCard
                  title="Task Priority Distribution"
                  subtitle="Relative urgency across tracked work items"
                  segments={[
                    { label: 'Urgent', value: projectAnalytics.taskPriorityDistribution.URGENT, color: '#DC2626' },
                    { label: 'High', value: projectAnalytics.taskPriorityDistribution.HIGH, color: '#F59E0B' },
                    { label: 'Medium', value: projectAnalytics.taskPriorityDistribution.MEDIUM, color: '#14B8A6' },
                    { label: 'Low', value: projectAnalytics.taskPriorityDistribution.LOW, color: '#64748B' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Project Progress Comparison */}
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#101C2C]">
                      Project Progress Comparison
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Completion ratio and overdue items per project
                    </p>
                  </div>
                  {projectAnalytics.projectProgressComparison.length === 0 ? (
                    <p className="text-xs text-[#64748B] py-6 text-center">No projects in scope.</p>
                  ) : (
                    <div className="space-y-3">
                      {projectAnalytics.projectProgressComparison.map((p) => (
                        <div key={p.projectId} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-semibold text-[#101C2C] truncate">
                              [{p.key}] {p.name}
                            </span>
                            <span className="font-mono text-[#64748B] shrink-0">
                              {p.completedTasks}/{p.totalTasks} ({p.completionPercentage}%)
                              {p.overdueTasks > 0 && (
                                <span className="text-[#DC2626] ml-2">
                                  · {p.overdueTasks} overdue
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#14B8A6] transition-all"
                              style={{ width: `${p.completionPercentage}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <LineTrendChartCard
                  title="Task Completion Trends"
                  subtitle="Daily created vs completed tasks"
                  primaryLabel="Completed"
                  secondaryLabel="Created"
                  primaryColor="#14B8A6"
                  secondaryColor="#101C2C"
                  points={projectAnalytics.taskCompletionTrends.map((d) => ({
                    label: d.date,
                    primary: d.completedCount,
                    secondary: d.createdCount,
                  }))}
                />
              </div>
            </div>
          )}

          {/* MODULE 2: SPRINT ANALYTICS */}
          {activeTab === 'sprints' && sprintAnalytics && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-[#64748B]">Total Sprints</p>
                  <p className="text-2xl font-bold text-[#101C2C] mt-1">
                    {sprintAnalytics.totalSprints}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-[#64748B]">Completed Sprints</p>
                  <p className="text-2xl font-bold text-[#16A34A] mt-1">
                    {sprintAnalytics.completedSprintsCount}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Sprint Velocity (Story Points)
                  </p>
                  <p className="text-2xl font-bold text-[#14B8A6] mt-1">
                    {sprintAnalytics.averageVelocityPoints !== null
                      ? `${sprintAnalytics.averageVelocityPoints} pts`
                      : 'N/A'}
                  </p>
                  {!sprintAnalytics.sufficientVelocityData && (
                    <p className="text-[10px] text-[#64748B] mt-0.5">
                      Needs completed sprints with story points
                    </p>
                  )}
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-[#64748B]">Avg Completed Tasks/Sprint</p>
                  <p className="text-2xl font-bold text-[#101C2C] mt-1">
                    {sprintAnalytics.averageCompletedTasksPerSprint !== null
                      ? sprintAnalytics.averageCompletedTasksPerSprint
                      : 'N/A'}
                  </p>
                </div>
              </div>

              {sprintAnalytics.sprintHistory.length > 0 && (
                <div className="flex items-center gap-3">
                  <label className="text-xs font-semibold text-[#101C2C]">Inspect Sprint:</label>
                  <select
                    value={sprintAnalytics.selectedSprint?.id || ''}
                    onChange={(e) => setSelectedSprintId(e.target.value)}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none"
                  >
                    {sprintAnalytics.sprintHistory.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        [{sp.project.key}] {sp.name} ({sp.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {sprintAnalytics.selectedSprint ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Selected Sprint Overview */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-[#101C2C]">
                          {sprintAnalytics.selectedSprint.name}
                        </h3>
                        <p className="text-xs text-[#64748B]">
                          {sprintAnalytics.selectedSprint.project.name} ·{' '}
                          {sprintAnalytics.selectedSprint.status}
                        </p>
                      </div>
                      <span className="text-lg font-bold text-[#0D9488]">
                        {sprintAnalytics.selectedSprint.completionPercentage}%
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                        <span className="text-[#64748B] block">Tasks Completed</span>
                        <span className="text-base font-bold text-[#101C2C]">
                          {sprintAnalytics.selectedSprint.completedTasks} /{' '}
                          {sprintAnalytics.selectedSprint.totalTasks}
                        </span>
                      </div>
                      <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                        <span className="text-[#64748B] block">Planned vs Completed Points</span>
                        <span className="text-base font-bold text-[#101C2C]">
                          {sprintAnalytics.selectedSprint.hasStoryPoints
                            ? `${sprintAnalytics.selectedSprint.completedStoryPoints ?? 0} / ${
                                sprintAnalytics.selectedSprint.plannedStoryPoints ?? 0
                              } pts`
                            : 'No story points set'}
                        </span>
                      </div>
                    </div>

                    <DonutChartCard
                      title="Sprint Task Distribution"
                      segments={[
                        { label: 'Done', value: sprintAnalytics.selectedSprint.taskDistribution.DONE || 0, color: '#16A34A' },
                        { label: 'In Review', value: sprintAnalytics.selectedSprint.taskDistribution.IN_REVIEW || 0, color: '#2563EB' },
                        { label: 'In Progress', value: sprintAnalytics.selectedSprint.taskDistribution.IN_PROGRESS || 0, color: '#14B8A6' },
                        { label: 'To Do', value: sprintAnalytics.selectedSprint.taskDistribution.TODO || 0, color: '#F59E0B' },
                        { label: 'Backlog', value: sprintAnalytics.selectedSprint.taskDistribution.BACKLOG || 0, color: '#64748B' },
                      ]}
                    />
                  </div>

                  {/* Burndown or Insufficient Data Notice */}
                  {sprintAnalytics.selectedSprint.burndown.available ? (
                    <LineTrendChartCard
                      title={`Sprint Burndown (${sprintAnalytics.selectedSprint.burndown.unit})`}
                      subtitle="Actual remaining work vs ideal pace"
                      primaryLabel="Actual Remaining"
                      secondaryLabel="Ideal Pace"
                      primaryColor="#14B8A6"
                      secondaryColor="#64748B"
                      points={sprintAnalytics.selectedSprint.burndown.series.map((pt) => ({
                        label: pt.date,
                        primary: pt.actualRemaining,
                        secondary: pt.idealRemaining,
                      }))}
                    />
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-white p-6 flex flex-col items-center justify-center text-center space-y-2">
                      <Info className="h-7 w-7 text-[#F59E0B]" />
                      <h4 className="text-sm font-semibold text-[#101C2C]">
                        Burndown Chart Unavailable
                      </h4>
                      <p className="text-xs text-[#64748B] max-w-md">
                        {sprintAnalytics.selectedSprint.burndown.insufficientDataReason}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-white p-8 text-center text-xs text-[#64748B]">
                  No sprints found for the selected project/date filter.
                </div>
              )}

              {/* Sprint History Table */}
              {sprintAnalytics.sprintHistory.length > 0 && (
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs overflow-x-auto">
                  <h3 className="text-sm font-semibold text-[#101C2C] mb-3">
                    Sprint History &amp; Delivery Trends
                  </h3>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                        <th className="py-2 pr-4">Sprint</th>
                        <th className="py-2 pr-4">Project</th>
                        <th className="py-2 pr-4">Status</th>
                        <th className="py-2 pr-4">Tasks</th>
                        <th className="py-2 pr-4">Story Points (Done/Planned)</th>
                        <th className="py-2">Completion</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {sprintAnalytics.sprintHistory.map((sp) => (
                        <tr key={sp.id}>
                          <td className="py-2.5 pr-4 font-semibold text-[#101C2C]">{sp.name}</td>
                          <td className="py-2.5 pr-4 font-mono text-[#64748B]">{sp.project.key}</td>
                          <td className="py-2.5 pr-4">{sp.status}</td>
                          <td className="py-2.5 pr-4">
                            {sp.completedTasks} / {sp.totalTasks}
                          </td>
                          <td className="py-2.5 pr-4">
                            {sp.hasStoryPoints
                              ? `${sp.completedStoryPoints ?? 0} / ${sp.plannedStoryPoints ?? 0}`
                              : '—'}
                          </td>
                          <td className="py-2.5 font-semibold text-[#0D9488]">
                            {sp.completionPercentage}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* MODULE 3: TEAM PERFORMANCE ANALYTICS */}
          {activeTab === 'team' && teamAnalytics && (
            <div className="space-y-6">
              <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 flex items-start gap-3 text-xs text-[#1E293B]">
                <Info className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#101C2C]">Metric Interpretation: </span>
                  {teamAnalytics.methodologyNote}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-[#64748B]">Authorized Team Members</p>
                  <p className="text-2xl font-bold text-[#101C2C] mt-1">
                    {teamAnalytics.totalMembers}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-[#64748B]">Assigned Tasks</p>
                  <p className="text-2xl font-bold text-[#14B8A6] mt-1">
                    {teamAnalytics.totalAssignedTasks}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-[#64748B]">Unassigned Tasks</p>
                  <p className="text-2xl font-bold text-[#F59E0B] mt-1">
                    {teamAnalytics.unassignedTasks}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs space-y-3">
                  <h3 className="text-sm font-semibold text-[#101C2C]">Workload Distribution</h3>
                  {teamAnalytics.members.length === 0 ? (
                    <p className="text-xs text-[#64748B]">No team members in selected scope.</p>
                  ) : (
                    teamAnalytics.members.map((m) => (
                      <div key={m.userId} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#101C2C]">{m.name}</span>
                          <span className="font-mono text-[#64748B]">
                            {m.assignedTasks} assigned ({m.workloadSharePct}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#101C2C]"
                            style={{ width: `${m.workloadSharePct}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <LineTrendChartCard
                  title="Developer Activity Trends"
                  subtitle="Recorded project & task actions across authorized scope"
                  primaryLabel="Activity Events"
                  primaryColor="#14B8A6"
                  points={teamAnalytics.developerActivityTrends.map((d) => ({
                    label: d.date,
                    primary: d.actions,
                  }))}
                />
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs overflow-x-auto">
                <h3 className="text-sm font-semibold text-[#101C2C] mb-3">
                  Developer Workload Breakdown
                </h3>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                      <th className="py-2 pr-4">Member</th>
                      <th className="py-2 pr-4">Org Role</th>
                      <th className="py-2 pr-4">Assigned</th>
                      <th className="py-2 pr-4">Completed</th>
                      <th className="py-2 pr-4">Pending</th>
                      <th className="py-2 pr-4">Overdue</th>
                      <th className="py-2 pr-4">Completion %</th>
                      <th className="py-2">Activity Events</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {teamAnalytics.members.map((m) => (
                      <tr key={m.userId}>
                        <td className="py-2.5 pr-4">
                          <div className="font-semibold text-[#101C2C]">{m.name}</div>
                          <div className="text-[10px] text-[#64748B]">{m.email}</div>
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[#64748B]">{m.role}</td>
                        <td className="py-2.5 pr-4 font-semibold">{m.assignedTasks}</td>
                        <td className="py-2.5 pr-4 text-[#16A34A] font-semibold">
                          {m.completedTasks}
                        </td>
                        <td className="py-2.5 pr-4 text-[#2563EB]">{m.pendingTasks}</td>
                        <td className="py-2.5 pr-4 text-[#DC2626]">{m.overdueTasks}</td>
                        <td className="py-2.5 pr-4">{m.completionRate}%</td>
                        <td className="py-2.5 font-mono">{m.activityCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MODULE 4: BUG ANALYTICS */}
          {activeTab === 'bugs' && bugAnalytics && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-[#64748B]">Total Bugs</p>
                  <p className="text-2xl font-bold text-[#101C2C] mt-1">
                    {bugAnalytics.summary.totalBugs}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-[#64748B] flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3 text-[#DC2626]" /> Open / Reopened
                  </p>
                  <p className="text-2xl font-bold text-[#DC2626] mt-1">
                    {bugAnalytics.summary.openBugs}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-[#64748B] flex items-center gap-1">
                    <Clock className="h-3 w-3 text-[#F59E0B]" /> In Progress / Review
                  </p>
                  <p className="text-2xl font-bold text-[#F59E0B] mt-1">
                    {bugAnalytics.summary.inProgressBugs}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-medium text-[#64748B] flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-[#16A34A]" /> Resolved / Closed
                  </p>
                  <p className="text-2xl font-bold text-[#16A34A] mt-1">
                    {bugAnalytics.summary.resolvedBugs}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs col-span-2 sm:col-span-1">
                  <p className="text-[11px] font-medium text-[#64748B]">Avg Resolution Time</p>
                  <p className="text-2xl font-bold text-[#0D9488] mt-1">
                    {bugAnalytics.summary.averageResolutionHours !== null
                      ? `${bugAnalytics.summary.averageResolutionHours}h`
                      : 'N/A'}
                  </p>
                  {!bugAnalytics.summary.sufficientResolutionData && (
                    <p className="text-[10px] text-[#64748B] mt-0.5">
                      No resolved bug timestamps yet
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <DonutChartCard
                  title="Bugs by Severity"
                  segments={[
                    { label: 'Critical', value: bugAnalytics.bySeverity.CRITICAL, color: '#DC2626' },
                    { label: 'High', value: bugAnalytics.bySeverity.HIGH, color: '#F59E0B' },
                    { label: 'Medium', value: bugAnalytics.bySeverity.MEDIUM, color: '#14B8A6' },
                    { label: 'Low', value: bugAnalytics.bySeverity.LOW, color: '#64748B' },
                  ]}
                />

                <DonutChartCard
                  title="Bugs by Priority"
                  segments={[
                    { label: 'Urgent', value: bugAnalytics.byPriority.URGENT, color: '#DC2626' },
                    { label: 'High', value: bugAnalytics.byPriority.HIGH, color: '#F59E0B' },
                    { label: 'Medium', value: bugAnalytics.byPriority.MEDIUM, color: '#2563EB' },
                    { label: 'Low', value: bugAnalytics.byPriority.LOW, color: '#64748B' },
                  ]}
                />
              </div>

              <LineTrendChartCard
                title="Bug Resolution Trends"
                subtitle="Daily reported vs resolved/closed defects"
                primaryLabel="Resolved"
                secondaryLabel="Reported"
                primaryColor="#16A34A"
                secondaryColor="#DC2626"
                points={bugAnalytics.resolutionTrends.map((d) => ({
                  label: d.date,
                  primary: d.resolvedCount,
                  secondary: d.reportedCount,
                }))}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
};
