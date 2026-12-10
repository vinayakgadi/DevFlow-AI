import { apiClient } from './api';

export type IssueSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type IssuePriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type IssueStatus = 'OPEN' | 'IN_PROGRESS' | 'IN_REVIEW' | 'RESOLVED' | 'CLOSED' | 'REOPENED';

export interface IssueUser {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
}

export interface IssueComment {
  id: string;
  issueId: string;
  userId: string;
  content: string;
  isInvestigationNote: boolean;
  createdAt: string;
  updatedAt: string;
  user: IssueUser;
}

export interface IssueAttachment {
  id: string;
  issueId: string;
  uploaderId: string;
  fileName: string;
  fileKey: string;
  fileSize: number;
  mimeType: string;
  createdAt: string;
  uploader: IssueUser;
}

export interface Issue {
  id: string;
  issueKey: string;
  title: string;
  description: string;
  stepsToReproduce?: string | null;
  expectedResult?: string | null;
  actualResult?: string | null;
  environment?: string | null;
  browser?: string | null;
  operatingSystem?: string | null;
  resolutionDetails?: string | null;
  severity: IssueSeverity;
  priority: IssuePriority;
  status: IssueStatus;
  projectId: string;
  reporterId: string;
  assigneeId?: string | null;
  createdAt: string;
  updatedAt: string;
  project: {
    id: string;
    key: string;
    name: string;
    organizationId: string;
  };
  reporter: IssueUser;
  assignee?: IssueUser | null;
  comments?: IssueComment[];
  attachments?: IssueAttachment[];
  _count?: {
    comments: number;
    attachments: number;
  };
}

export interface IssueAnalytics {
  total: number;
  open: number;
  inProgress: number;
  inReview: number;
  resolved: number;
  closed: number;
  critical: number;
  unresolvedHighPriority: number;
  bySeverity: Record<IssueSeverity, number>;
  byPriority: Record<IssuePriority, number>;
  byStatus: Record<IssueStatus, number>;
}

export interface IssueQueryParams {
  projectId?: string;
  organizationId?: string;
  status?: IssueStatus;
  severity?: IssueSeverity;
  priority?: IssuePriority;
  assigneeId?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: 'createdAt' | 'updatedAt' | 'priority' | 'severity' | 'issueKey';
  sortOrder?: 'asc' | 'desc';
}

export interface IssueListResponse {
  issues: Issue[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateIssuePayload {
  title: string;
  description: string;
  projectId: string;
  assigneeId?: string | null;
  severity?: IssueSeverity;
  priority?: IssuePriority;
  environment?: string;
  browser?: string;
  operatingSystem?: string;
  stepsToReproduce?: string;
  expectedResult?: string;
  actualResult?: string;
}

export interface UpdateIssuePayload {
  title?: string;
  description?: string;
  severity?: IssueSeverity;
  priority?: IssuePriority;
  environment?: string;
  browser?: string;
  operatingSystem?: string;
  stepsToReproduce?: string;
  expectedResult?: string;
  actualResult?: string;
  assigneeId?: string | null;
}

export interface UpdateStatusPayload {
  status: IssueStatus;
  reason?: string;
  resolutionDetails?: string;
}

export const issueService = {
  async getIssues(params?: IssueQueryParams): Promise<IssueListResponse> {
    const res = await apiClient.get<{ success: boolean; data: IssueListResponse }>('/issues', {
      params,
    });
    return res.data.data;
  },

  async getProjectIssues(projectId: string, params?: IssueQueryParams): Promise<IssueListResponse> {
    const res = await apiClient.get<{ success: boolean; data: IssueListResponse }>(
      `/projects/${projectId}/issues`,
      { params }
    );
    return res.data.data;
  },

  async getIssueById(issueId: string): Promise<Issue> {
    const res = await apiClient.get<{ success: boolean; data: { issue: Issue } }>(
      `/issues/${issueId}`
    );
    return res.data.data.issue;
  },

  async createIssue(payload: CreateIssuePayload): Promise<Issue> {
    const res = await apiClient.post<{ success: boolean; data: { issue: Issue } }>(
      '/issues',
      payload
    );
    return res.data.data.issue;
  },

  async updateIssue(issueId: string, payload: UpdateIssuePayload): Promise<Issue> {
    const res = await apiClient.patch<{ success: boolean; data: { issue: Issue } }>(
      `/issues/${issueId}`,
      payload
    );
    return res.data.data.issue;
  },

  async updateIssueStatus(issueId: string, payload: UpdateStatusPayload): Promise<Issue> {
    const res = await apiClient.patch<{ success: boolean; data: { issue: Issue } }>(
      `/issues/${issueId}/status`,
      payload
    );
    return res.data.data.issue;
  },

  async updateIssueAssignee(issueId: string, assigneeId: string | null): Promise<Issue> {
    const res = await apiClient.patch<{ success: boolean; data: { issue: Issue } }>(
      `/issues/${issueId}/assignee`,
      { assigneeId }
    );
    return res.data.data.issue;
  },

  async deleteIssue(issueId: string): Promise<void> {
    await apiClient.delete(`/issues/${issueId}`);
  },

  // Comments
  async getIssueComments(issueId: string): Promise<IssueComment[]> {
    const res = await apiClient.get<{ success: boolean; data: { comments: IssueComment[] } }>(
      `/issues/${issueId}/comments`
    );
    return res.data.data.comments;
  },

  async addIssueComment(
    issueId: string,
    content: string,
    isInvestigationNote: boolean = false
  ): Promise<IssueComment> {
    const res = await apiClient.post<{ success: boolean; data: { comment: IssueComment } }>(
      `/issues/${issueId}/comments`,
      { content, isInvestigationNote }
    );
    return res.data.data.comment;
  },

  async deleteIssueComment(issueId: string, commentId: string): Promise<void> {
    await apiClient.delete(`/issues/${issueId}/comments/${commentId}`);
  },

  // Attachments
  async uploadAttachment(
    issueId: string,
    payload: { fileName: string; mimeType: string; fileData: string }
  ): Promise<IssueAttachment> {
    const res = await apiClient.post<{
      success: boolean;
      data: { attachment: IssueAttachment };
    }>(`/issues/${issueId}/attachments`, payload);
    return res.data.data.attachment;
  },

  async downloadAttachment(issueId: string, attachmentId: string): Promise<Blob> {
    const res = await apiClient.get(`/issues/${issueId}/attachments/${attachmentId}/download`, {
      responseType: 'blob',
    });
    return res.data;
  },

  async deleteAttachment(issueId: string, attachmentId: string): Promise<void> {
    await apiClient.delete(`/issues/${issueId}/attachments/${attachmentId}`);
  },

  // Analytics & Activity
  async getAnalytics(params?: { organizationId?: string; projectId?: string }): Promise<IssueAnalytics> {
    const res = await apiClient.get<{ success: boolean; data: { analytics: IssueAnalytics } }>(
      '/issues/analytics/summary',
      { params }
    );
    return res.data.data.analytics;
  },

  async getActivities(issueId: string): Promise<any[]> {
    const res = await apiClient.get<{ success: boolean; data: { activities: any[] } }>(
      `/issues/${issueId}/activity`
    );
    return res.data.data.activities;
  },
};
