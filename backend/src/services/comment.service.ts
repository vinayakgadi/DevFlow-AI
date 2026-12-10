import { NotificationType, OrgRole } from '@prisma/client';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logActivity } from './activity.service';
import { dispatchNotificationsBulk, resolveMentionedUserIds } from './notification.service';

export async function createComment(taskId: string, userId: string, content: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { project: { select: { id: true, organizationId: true, key: true } } },
  });

  if (!task) {
    throw new AppError('Task not found', 404);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: task.project.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied to task', 403);
  }

  const comment = await prisma.taskComment.create({
    data: {
      taskId,
      userId,
      content,
    },
    include: {
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  await logActivity({
    organizationId: task.project.organizationId,
    projectId: task.project.id,
    taskId: task.id,
    userId,
    action: 'TASK_COMMENT_ADDED',
    details: `Added a comment on ${task.taskKey}`,
  });

  const mentionedIds = await resolveMentionedUserIds(task.project.organizationId, content, userId);
  if (mentionedIds.length > 0) {
    await dispatchNotificationsBulk(mentionedIds, {
      actorUserId: userId,
      organizationId: task.project.organizationId,
      type: NotificationType.COMMENT_MENTION,
      title: `Mentioned in ${task.taskKey}`,
      message: `${comment.user.name} mentioned you in a comment on "${task.title}".`,
      projectId: task.project.id,
      taskId: task.id,
      linkUrl: `/projects/${task.project.id}`,
      dedupeKeyPrefix: `mention:task:${comment.id}`,
    });
  }

  return comment;
}

export async function getTaskComments(taskId: string, userId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { project: { select: { organizationId: true } } },
  });

  if (!task) {
    throw new AppError('Task not found', 404);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: task.project.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied to task', 403);
  }

  const comments = await prisma.taskComment.findMany({
    where: { taskId },
    include: {
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  return comments;
}

export async function updateComment(commentId: string, userId: string, content: string) {
  const comment = await prisma.taskComment.findUnique({
    where: { id: commentId },
    include: {
      task: {
        include: { project: { select: { organizationId: true } } },
      },
    },
  });

  if (!comment) {
    throw new AppError('Comment not found', 404);
  }

  // Only author can edit comment
  if (comment.userId !== userId) {
    throw new AppError('Forbidden: You can only edit your own comments', 403);
  }

  const updated = await prisma.taskComment.update({
    where: { id: commentId },
    data: { content },
    include: {
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  return updated;
}

export async function deleteComment(commentId: string, userId: string) {
  const comment = await prisma.taskComment.findUnique({
    where: { id: commentId },
    include: {
      task: {
        include: { project: { select: { organizationId: true } } },
      },
    },
  });

  if (!comment) {
    throw new AppError('Comment not found', 404);
  }

  // Author or Org Admin can delete comment
  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: comment.task.project.organizationId,
      },
    },
  });

  const isAuthorized =
    comment.userId === userId ||
    membership?.role === OrgRole.SUPER_ADMIN ||
    membership?.role === OrgRole.PROJECT_MANAGER;

  if (!isAuthorized) {
    throw new AppError('Forbidden: You do not have permission to delete this comment', 403);
  }

  await prisma.taskComment.delete({
    where: { id: commentId },
  });

  return { message: 'Comment deleted successfully' };
}
