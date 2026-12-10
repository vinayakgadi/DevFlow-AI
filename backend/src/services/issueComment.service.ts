import { NotificationType, OrgRole } from '@prisma/client';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logActivity } from './activity.service';
import { dispatchNotificationsBulk, resolveMentionedUserIds } from './notification.service';

export async function addIssueComment(
  issueId: string,
  userId: string,
  content: string,
  isInvestigationNote = false
) {
  const issue = await prisma.issue.findUnique({
    where: { id: issueId },
    include: { project: { select: { organizationId: true, id: true } } },
  });

  if (!issue) {
    throw new AppError('Issue not found', 404);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: issue.project.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied to issue', 403);
  }

  const comment = await prisma.issueComment.create({
    data: {
      issueId,
      userId,
      content,
      isInvestigationNote,
    },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
  });

  await logActivity({
    organizationId: issue.project.organizationId,
    projectId: issue.project.id,
    issueId: issue.id,
    userId,
    action: isInvestigationNote ? 'INVESTIGATION_NOTE_ADDED' : 'COMMENT_ADDED',
    details: isInvestigationNote
      ? `Added investigation note to ${issue.issueKey}`
      : `Commented on issue ${issue.issueKey}`,
  });

  const mentionedIds = await resolveMentionedUserIds(issue.project.organizationId, content, userId);
  if (mentionedIds.length > 0) {
    await dispatchNotificationsBulk(mentionedIds, {
      actorUserId: userId,
      organizationId: issue.project.organizationId,
      type: NotificationType.COMMENT_MENTION,
      title: `Mentioned in ${issue.issueKey}`,
      message: `${comment.user.name} mentioned you on issue "${issue.title}".`,
      projectId: issue.project.id,
      issueId: issue.id,
      linkUrl: `/issues/${issue.id}`,
      dedupeKeyPrefix: `mention:issue:${comment.id}`,
    });
  }

  return comment;
}

export async function getIssueComments(issueId: string, userId: string) {
  const issue = await prisma.issue.findUnique({
    where: { id: issueId },
    include: { project: { select: { organizationId: true } } },
  });

  if (!issue) {
    throw new AppError('Issue not found', 404);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: issue.project.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied to issue', 403);
  }

  return prisma.issueComment.findMany({
    where: { issueId },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  });
}

export async function updateIssueComment(
  commentId: string,
  userId: string,
  content: string
) {
  const comment = await prisma.issueComment.findUnique({
    where: { id: commentId },
    include: { issue: { include: { project: true } } },
  });

  if (!comment) {
    throw new AppError('Comment not found', 404);
  }

  // Author only
  if (comment.userId !== userId) {
    throw new AppError('Forbidden: You can only edit your own comments', 403);
  }

  return prisma.issueComment.update({
    where: { id: commentId },
    data: { content },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
  });
}

export async function deleteIssueComment(commentId: string, userId: string) {
  const comment = await prisma.issueComment.findUnique({
    where: { id: commentId },
    include: { issue: { include: { project: true } } },
  });

  if (!comment) {
    throw new AppError('Comment not found', 404);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: comment.issue.project.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied', 403);
  }

  // Author, PM, or Super Admin can delete/moderate
  const canDelete =
    comment.userId === userId ||
    membership.role === OrgRole.PROJECT_MANAGER ||
    membership.role === OrgRole.SUPER_ADMIN;

  if (!canDelete) {
    throw new AppError(
      'Forbidden: Only the author or an administrator can delete this comment',
      403
    );
  }

  await prisma.issueComment.delete({
    where: { id: commentId },
  });

  return { message: 'Comment deleted successfully' };
}
