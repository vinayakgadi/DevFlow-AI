import { apiClient } from './api';

export interface ActivityItem {
  id: string;
  organizationId: string;
  projectId: string | null;
  taskId: string | null;
  sprintId: string | null;
  userId: string;
  action: string;
  details: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl?: string | null;
  };
  project?: {
    id: string;
    key: string;
    name: string;
  } | null;
  task?: {
    id: string;
    taskKey: string;
    title: string;
  } | null;
}

export async function getActivities(filter: {
  organizationId?: string;
  projectId?: string;
  taskId?: string;
  limit?: number;
}): Promise<ActivityItem[]> {
  const params = new URLSearchParams();
  if (filter.organizationId) params.append('organizationId', filter.organizationId);
  if (filter.projectId) params.append('projectId', filter.projectId);
  if (filter.taskId) params.append('taskId', filter.taskId);
  if (filter.limit) params.append('limit', String(filter.limit));

  const response = await apiClient.get<{ success: boolean; data: { activities: ActivityItem[] } }>(
    `/activities?${params.toString()}`
  );
  return response.data.data.activities;
}
