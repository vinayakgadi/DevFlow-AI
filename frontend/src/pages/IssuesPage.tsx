import React, { useState, useEffect, useCallback } from 'react';
import {
  Bug,
  Plus,
  Flame,
  CheckCircle2,
  Clock,
  RefreshCw,
  FolderGit2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  issueService,
  Issue,
  IssueAnalytics,
  IssueQueryParams,
} from '../services/issue.service';
import { projectService, Project } from '../services/project.service';
import { IssueTable } from '../components/issues/IssueTable';
import { IssueFilters } from '../components/issues/IssueFilters';
import { CreateIssueModal } from '../components/issues/CreateIssueModal';

export const IssuesPage: React.FC = () => {
  const { activeOrg } = useAuth();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [analytics, setAnalytics] = useState<IssueAnalytics | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Filters State
  const [filters, setFilters] = useState<IssueQueryParams>({
    page: 1,
    limit: 50,
    sortBy: 'updatedAt',
    sortOrder: 'desc',
  });

  const loadData = useCallback(async () => {
    if (!activeOrg) return;
    try {
      setLoading(true);

      const projRes = await projectService.getProjects({ organizationId: activeOrg.id });
      setProjects(projRes.projects || []);

      const issuesRes = await issueService.getIssues({
        ...filters,
        organizationId: activeOrg.id,
      });
      setIssues(issuesRes.issues || []);

      const analyticsRes = await issueService.getAnalytics({
        organizationId: activeOrg.id,
        projectId: filters.projectId,
      });
      setAnalytics(analyticsRes);
    } catch (err: any) {
      console.error('Failed to load issues dashboard:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeOrg, filters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleClearFilters = () => {
    setFilters({
      page: 1,
      limit: 50,
      sortBy: 'updatedAt',
      sortOrder: 'desc',
    });
  };

  const handleIssueCreated = (_newIssue: Issue) => {
    loadData();
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#101C2C] text-[#14B8A6]">
            <Bug className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#101C2C] tracking-tight">
              Bug & Issue Tracking
            </h1>
            <p className="text-xs text-[#64748B]">
              Track defects, reproduction steps, technical notes, and resolution verification in{' '}
              <span className="text-[#0D9488] font-medium">{activeOrg?.name}</span>.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="p-2 bg-white hover:bg-[#F8FAFC] text-[#64748B] hover:text-[#101C2C] rounded-lg border border-[#E2E8F0] transition-colors"
            title="Refresh issues"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-[#14B8A6]' : ''}`} />
          </button>

          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#14B8A6] hover:bg-[#0D9488] shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Report Defect</span>
          </button>
        </div>
      </div>

      {/* Analytics Metric Cards */}
      {analytics && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {/* Total Defects */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#64748B]">Total Defects</span>
              <div className="p-1.5 rounded-lg bg-slate-100 text-[#101C2C]">
                <FolderGit2 className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-[#101C2C]">{analytics.total}</div>
            <div className="text-[11px] text-[#64748B] mt-1">Across all project repositories</div>
          </div>

          {/* Active Defects */}
          <div className="bg-white border border-[#14B8A6]/40 ring-1 ring-[#14B8A6]/10 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#0D9488]">Unresolved Active</span>
              <div className="p-1.5 rounded-lg bg-teal-50 text-[#0D9488]">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-[#0D9488]">
              {analytics.open + analytics.inProgress + analytics.inReview}
            </div>
            <div className="text-[11px] text-[#64748B] mt-1">
              {analytics.open} Open • {analytics.inProgress} In Progress • {analytics.inReview} In Review
            </div>
          </div>

          {/* Critical Impact */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#DC2626]">Critical Blockers</span>
              <div className="p-1.5 rounded-lg bg-red-50 text-[#DC2626]">
                <Flame className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-[#DC2626]">{analytics.critical}</div>
            <div className="text-[11px] text-[#64748B] mt-1">
              {analytics.unresolvedHighPriority} urgent/high priority
            </div>
          </div>

          {/* Resolved & Closed */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#16A34A]">Fixed & Closed</span>
              <div className="p-1.5 rounded-lg bg-green-50 text-[#16A34A]">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-[#16A34A]">
              {analytics.resolved + analytics.closed}
            </div>
            <div className="text-[11px] text-[#64748B] mt-1">
              {analytics.resolved} Verified • {analytics.closed} Closed
            </div>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <IssueFilters
        filters={filters}
        projects={projects}
        onFilterChange={setFilters}
        onClearFilters={handleClearFilters}
      />

      {/* Issues Table */}
      <IssueTable issues={issues} loading={loading} />

      {/* Create Issue Modal */}
      <CreateIssueModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onIssueCreated={handleIssueCreated}
        organizationId={activeOrg?.id}
        defaultProjectId={filters.projectId}
      />
    </div>
  );
};
