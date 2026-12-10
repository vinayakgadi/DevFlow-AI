import { apiClient } from './api';

export interface AnalyticsFilterParams {
  organizationId: string;
  projectId?: string;
  sprintId?: string;
  startDate?: string;
  endDate?: string;
}

export interface ProjectAnalyticsResponse {
  summary: {
    totalProjects: number;
    activeProjects: number;
    completedProjects: number;
    totalTasks: number;
    completedTasks: number;
    pendingTasks: number;
    overdueTasks: number;
    projectCompletionPercentage: number;
  };
  taskStatusDistribution: Record<
    'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE',
    number
  >;
  taskPriorityDistribution: Record<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT', number>;
  projectProgressComparison: Array<{
    projectId: string;
    key: string;
    name: string;
    status: string;
    totalTasks: number;
    completedTasks: number;
    pendingTasks: number;
    overdueTasks: number;
    completionPercentage: number;
  }>;
  taskCompletionTrends: Array<{
    date: string;
    createdCount: number;
    completedCount: number;
  }>;
}

export interface SprintHistoryItem {
  id: string;
  name: string;
  status: string;
  startDate: string | null;
  endDate: string | null;
  project: { id: string; key: string; name: string };
  totalTasks: number;
  completedTasks: number;
  hasStoryPoints: boolean;
  plannedStoryPoints: number | null;
  completedStoryPoints: number | null;
  completionPercentage: number;
  taskCompletionPercentage: number;
  taskDistribution: Record<string, number>;
}

export interface SprintAnalyticsResponse {
  totalSprints: number;
  completedSprintsCount: number;
  averageVelocityPoints: number | null;
  averageCompletedTasksPerSprint: number | null;
  sufficientVelocityData: boolean;
  sprintHistory: SprintHistoryItem[];
  selectedSprint:
    | (SprintHistoryItem & {
        burndown: {
          available: boolean;
          unit: 'points' | 'tasks';
          insufficientDataReason?: string;
          series: Array<{ date: string; idealRemaining: number; actualRemaining: number }>;
        };
      })
    | null;
}

export interface TeamAnalyticsResponse {
  totalMembers: number;
  totalAssignedTasks: number;
  unassignedTasks: number;
  members: Array<{
    userId: string;
    name: string;
    email: string;
    avatarUrl?: string | null;
    role: string;
    assignedTasks: number;
    completedTasks: number;
    pendingTasks: number;
    overdueTasks: number;
    completionRate: number;
    workloadSharePct: number;
    activityCount: number;
  }>;
  developerActivityTrends: Array<{ date: string; actions: number }>;
  methodologyNote: string;
}

export interface BugAnalyticsResponse {
  summary: {
    totalBugs: number;
    openBugs: number;
    inProgressBugs: number;
    resolvedBugs: number;
    averageResolutionHours: number | null;
    resolvedSampleCount: number;
    sufficientResolutionData: boolean;
  };
  byStatus: Record<string, number>;
  bySeverity: Record<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', number>;
  byPriority: Record<'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW', number>;
  resolutionTrends: Array<{
    date: string;
    reportedCount: number;
    resolvedCount: number;
  }>;
}

export const analyticsService = {
  async getProjectAnalytics(params: AnalyticsFilterParams): Promise<ProjectAnalyticsResponse> {
    const res = await apiClient.get<{ success: boolean; data: ProjectAnalyticsResponse }>(
      '/analytics/projects',
      { params }
    );
    return res.data.data;
  },

  async getSprintAnalytics(params: AnalyticsFilterParams): Promise<SprintAnalyticsResponse> {
    const res = await apiClient.get<{ success: boolean; data: SprintAnalyticsResponse }>(
      '/analytics/sprints',
      { params }
    );
    return res.data.data;
  },

  async getTeamAnalytics(params: AnalyticsFilterParams): Promise<TeamAnalyticsResponse> {
    const res = await apiClient.get<{ success: boolean; data: TeamAnalyticsResponse }>(
      '/analytics/team',
      { params }
    );
    return res.data.data;
  },

  async getBugAnalytics(params: AnalyticsFilterParams): Promise<BugAnalyticsResponse> {
    const res = await apiClient.get<{ success: boolean; data: BugAnalyticsResponse }>(
      '/analytics/bugs',
      { params }
    );
    return res.data.data;
  },

  async exportCsv(
    type: 'projects' | 'tasks' | 'sprints' | 'team' | 'bugs',
    params: AnalyticsFilterParams
  ): Promise<string> {
    const res = await apiClient.get<Blob>(`/analytics/export/${type}`, {
      params,
      responseType: 'blob',
    });

    const disposition = String(res.headers?.['content-disposition'] || '');
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const filename =
      match?.[1] || `devflow-${type}-${new Date().toISOString().slice(0, 10)}.csv`;

    const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    return filename;
  },
};
