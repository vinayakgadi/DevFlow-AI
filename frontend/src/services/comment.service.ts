import { apiClient } from './api';
import { TaskComment } from './task.service';

export type { TaskComment };

export async function getTaskComments(taskId: string): Promise<TaskComment[]> {
  const response = await apiClient.get<{ success: boolean; data: { comments: TaskComment[] } }>(
    `/tasks/${taskId}/comments`
  );
  return response.data.data.comments;
}

export async function createComment(taskId: string, content: string): Promise<TaskComment> {
  const response = await apiClient.post<{ success: boolean; data: { comment: TaskComment } }>(
    `/tasks/${taskId}/comments`,
    { content }
  );
  return response.data.data.comment;
}

export async function updateComment(taskId: string, commentId: string, content: string): Promise<TaskComment> {
  const response = await apiClient.patch<{ success: boolean; data: { comment: TaskComment } }>(
    `/tasks/${taskId}/comments/${commentId}`,
    { content }
  );
  return response.data.data.comment;
}

export async function deleteComment(taskId: string, commentId: string): Promise<void> {
  await apiClient.delete(`/tasks/${taskId}/comments/${commentId}`);
}
