import { apiClient } from './api';

export type NotificationType =
  | 'TASK_ASSIGNED'
  | 'TASK_STATUS_UPDATED'
  | 'TASK_DUE_SOON'
  | 'TASK_OVERDUE'
  | 'PROJECT_INVITATION'
  | 'PROJECT_MEMBER_ADDED'
  | 'COMMENT_MENTION'
  | 'ISSUE_ASSIGNED'
  | 'SPRINT_STARTED'
  | 'SPRINT_COMPLETED'
  | 'GITHUB_PR_LINKED';

export interface NotificationItem {
  id: string;
  userId: string;
  organizationId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  readAt?: string | null;
  projectId?: string | null;
  taskId?: string | null;
  issueId?: string | null;
  sprintId?: string | null;
  linkUrl?: string | null;
  createdAt: string;
}

export interface NotificationPreference {
  id: string;
  userId: string;
  inAppEnabled: boolean;
  taskAssigned: boolean;
  taskStatusUpdated: boolean;
  taskDueReminder: boolean;
  projectMembership: boolean;
  mentions: boolean;
  issueAssigned: boolean;
  sprintEvents: boolean;
  githubPrLinked: boolean;
}

export interface NotificationsListResponse {
  notifications: NotificationItem[];
  unreadCount: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const notificationService = {
  async list(params?: {
    organizationId?: string;
    unreadOnly?: boolean;
    page?: number;
    limit?: number;
  }): Promise<NotificationsListResponse> {
    const res = await apiClient.get<{ success: boolean; data: NotificationsListResponse }>(
      '/notifications',
      { params }
    );
    return res.data.data;
  },

  async getUnreadCount(organizationId?: string): Promise<number> {
    const res = await apiClient.get<{ success: boolean; data: { unreadCount: number } }>(
      '/notifications/unread-count',
      { params: organizationId ? { organizationId } : undefined }
    );
    return res.data.data.unreadCount;
  },

  async markRead(notificationId: string): Promise<NotificationItem> {
    const res = await apiClient.patch<{
      success: boolean;
      data: { notification: NotificationItem };
    }>(`/notifications/${notificationId}/read`);
    return res.data.data.notification;
  },

  async markAllRead(organizationId?: string): Promise<number> {
    const res = await apiClient.post<{ success: boolean; data: { updatedCount: number } }>(
      '/notifications/mark-all-read',
      { organizationId }
    );
    return res.data.data.updatedCount;
  },

  async remove(notificationId: string): Promise<void> {
    await apiClient.delete(`/notifications/${notificationId}`);
  },

  async getPreferences(): Promise<NotificationPreference> {
    const res = await apiClient.get<{
      success: boolean;
      data: { preferences: NotificationPreference };
    }>('/notifications/preferences');
    return res.data.data.preferences;
  },

  async updatePreferences(
    payload: Partial<Omit<NotificationPreference, 'id' | 'userId'>>
  ): Promise<NotificationPreference> {
    const res = await apiClient.put<{
      success: boolean;
      data: { preferences: NotificationPreference };
    }>('/notifications/preferences', payload);
    return res.data.data.preferences;
  },
};
