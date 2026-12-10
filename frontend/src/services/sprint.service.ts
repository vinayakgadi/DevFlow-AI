import { apiClient } from './api';
import { Task } from './task.service';

export type SprintStatus = 'PLANNED' | 'ACTIVE' | 'COMPLETED';

export interface Sprint {
  id: string;
  projectId: string;
  name: string;
  goal: string | null;
  status: SprintStatus;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  updatedAt: string;
  tasks?: Task[];
  _count?: {
    tasks?: number;
  };
}

export interface CreateSprintInput {
  name: string;
  goal?: string;
  startDate?: string;
  endDate?: string;
}

export interface UpdateSprintInput {
  name?: string;
  goal?: string | null;
  status?: SprintStatus;
  startDate?: string | null;
  endDate?: string | null;
}

export async function getProjectSprints(projectId: string): Promise<Sprint[]> {
  const response = await apiClient.get<{ success: boolean; data: { sprints: Sprint[] } }>(
    `/projects/${projectId}/sprints`
  );
  return response.data.data.sprints;
}

export async function getSprintById(sprintId: string): Promise<Sprint> {
  const response = await apiClient.get<{ success: boolean; data: { sprint: Sprint } }>(
    `/sprints/${sprintId}`
  );
  return response.data.data.sprint;
}

export async function createSprint(projectId: string, data: CreateSprintInput): Promise<Sprint> {
  const response = await apiClient.post<{ success: boolean; data: { sprint: Sprint } }>(
    `/projects/${projectId}/sprints`,
    data
  );
  return response.data.data.sprint;
}

export async function updateSprint(sprintId: string, data: UpdateSprintInput): Promise<Sprint> {
  const response = await apiClient.patch<{ success: boolean; data: { sprint: Sprint } }>(
    `/sprints/${sprintId}`,
    data
  );
  return response.data.data.sprint;
}

export async function deleteSprint(sprintId: string): Promise<void> {
  await apiClient.delete(`/sprints/${sprintId}`);
}

export async function addTasksToSprint(sprintId: string, taskIds: string[]): Promise<number> {
  const response = await apiClient.post<{ success: boolean; data: { count: number } }>(
    `/sprints/${sprintId}/tasks`,
    { taskIds }
  );
  return response.data.data.count;
}

export async function removeTaskFromSprint(sprintId: string, taskId: string): Promise<void> {
  await apiClient.delete(`/sprints/${sprintId}/tasks/${taskId}`);
}
