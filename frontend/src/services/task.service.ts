import { apiClient } from './api';

export type TaskStatus = 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface TaskComment {
  id: string;
  taskId: string;
  userId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl?: string | null;
  };
}

export interface Task {
  id: string;
  taskKey: string;
  title: string;
  description: string | null;
  projectId: string;
  creatorId: string;
  assigneeId: string | null;
  sprintId: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  order: number;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  project?: {
    id: string;
    key: string;
    name: string;
  };
  assignee?: {
    id: string;
    name: string;
    email: string;
    avatarUrl?: string | null;
  } | null;
  creator?: {
    id: string;
    name: string;
    email: string;
    avatarUrl?: string | null;
  };
  sprint?: {
    id: string;
    name: string;
    status: string;
  } | null;
  comments?: TaskComment[];
  _count?: {
    comments?: number;
  };
}

export interface TaskFilterParams {
  organizationId?: string;
  projectId?: string;
  sprintId?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assigneeId?: string;
  search?: string;
  sortBy?: 'createdAt' | 'dueDate' | 'priority' | 'order';
  sortOrder?: 'asc' | 'desc';
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  projectId: string;
  assigneeId?: string | null;
  sprintId?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
  order?: number;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  assigneeId?: string | null;
  sprintId?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  order?: number;
  dueDate?: string | null;
}

export async function getTasks(filter: TaskFilterParams): Promise<Task[]> {
  const params = new URLSearchParams();
  Object.entries(filter).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.append(key, String(value));
    }
  });

  const response = await apiClient.get<{ success: boolean; data: { tasks: Task[] } }>(
    `/tasks?${params.toString()}`
  );
  return response.data.data.tasks;
}

export async function getTaskById(taskId: string): Promise<Task> {
  const response = await apiClient.get<{ success: boolean; data: { task: Task } }>(
    `/tasks/${taskId}`
  );
  return response.data.data.task;
}

export async function createTask(data: CreateTaskInput): Promise<Task> {
  const response = await apiClient.post<{ success: boolean; data: { task: Task } }>(
    '/tasks',
    data
  );
  return response.data.data.task;
}

export async function updateTask(taskId: string, data: UpdateTaskInput): Promise<Task> {
  const response = await apiClient.patch<{ success: boolean; data: { task: Task } }>(
    `/tasks/${taskId}`,
    data
  );
  return response.data.data.task;
}

export async function deleteTask(taskId: string): Promise<void> {
  await apiClient.delete(`/tasks/${taskId}`);
}
