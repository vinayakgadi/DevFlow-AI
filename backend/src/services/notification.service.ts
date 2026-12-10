import { NotificationType, Prisma, TaskStatus } from '@prisma/client';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { UpdateNotificationPreferencesInput } from '../validations/notification.validation';

type PreferenceField =
  | 'taskAssigned'
  | 'taskStatusUpdated'
  | 'taskDueReminder'
  | 'projectMembership'
  | 'mentions'
  | 'issueAssigned'
  | 'sprintEvents'
  | 'githubPrLinked';

const TYPE_TO_PREF_FIELD: Record<NotificationType, PreferenceField> = {
  TASK_ASSIGNED: 'taskAssigned',
  TASK_STATUS_UPDATED: 'taskStatusUpdated',
  TASK_DUE_SOON: 'taskDueReminder',
  TASK_OVERDUE: 'taskDueReminder',
  PROJECT_INVITATION: 'projectMembership',
  PROJECT_MEMBER_ADDED: 'projectMembership',
  COMMENT_MENTION: 'mentions',
  ISSUE_ASSIGNED: 'issueAssigned',
  SPRINT_STARTED: 'sprintEvents',
  SPRINT_COMPLETED: 'sprintEvents',
  GITHUB_PR_LINKED: 'githubPrLinked',
};

const DEFAULT_PREFERENCES = {
  inAppEnabled: true,
  taskAssigned: true,
  taskStatusUpdated: true,
  taskDueReminder: true,
  projectMembership: true,
  mentions: true,
  issueAssigned: true,
  sprintEvents: true,
  githubPrLinked: true,
};

export interface CreateNotificationPayload {
  userId: string;
  actorUserId?: string;
  organizationId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  projectId?: string | null;
  taskId?: string | null;
  issueId?: string | null;
  sprintId?: string | null;
  linkUrl?: string | null;
  dedupeKey?: string | null;
  metadata?: Prisma.InputJsonValue;
}

/**
 * Creates an in-app notification if allowed by user preferences and not duplicated.
 */
export async function dispatchNotification(payload: CreateNotificationPayload) {
  try {
    if (payload.actorUserId && payload.userId === payload.actorUserId) {
      return null;
    }

    const pref = await prisma.notificationPreference.findUnique({
      where: { userId: payload.userId },
    });

    if (pref) {
      if (!pref.inAppEnabled) return null;
      const field = TYPE_TO_PREF_FIELD[payload.type];
      if (!pref[field]) return null;
    }

    if (payload.dedupeKey) {
      const existingDup = await prisma.notification.findUnique({
        where: {
          userId_dedupeKey: {
            userId: payload.userId,
            dedupeKey: payload.dedupeKey,
          },
        },
        select: { id: true },
      });
      if (existingDup) return null;
    }

    return await prisma.notification.create({
      data: {
        userId: payload.userId,
        organizationId: payload.organizationId || null,
        type: payload.type,
        title: payload.title,
        message: payload.message,
        projectId: payload.projectId || null,
        taskId: payload.taskId || null,
        issueId: payload.issueId || null,
        sprintId: payload.sprintId || null,
        linkUrl: payload.linkUrl || null,
        dedupeKey: payload.dedupeKey || null,
        metadata: payload.metadata ?? Prisma.JsonNull,
      },
    });
  } catch (err: any) {
    // Gracefully skip duplicates triggered concurrently or by retries
    if (err?.code === 'P2002') {
      return null;
    }
    console.error('Failed to dispatch notification:', err);
    return null;
  }
}

export async function dispatchNotificationsBulk(
  userIds: string[],
  base: Omit<CreateNotificationPayload, 'userId' | 'dedupeKey'> & { dedupeKeyPrefix?: string }
) {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  for (const recipientId of uniqueIds) {
    await dispatchNotification({
      ...base,
      userId: recipientId,
      dedupeKey: base.dedupeKeyPrefix ? `${base.dedupeKeyPrefix}:${recipientId}` : null,
    });
  }
}

/**
 * Extracts mentioned users in an organization from `@name` or `@email` tokens.
 */
export async function resolveMentionedUserIds(
  organizationId: string,
  content: string,
  excludeUserId?: string
): Promise<string[]> {
  if (!content || !content.includes('@')) return [];

  const members = await prisma.organizationMember.findMany({
    where: { organizationId },
    include: { user: { select: { id: true, name: true, email: true } } },
  });

  const lowerText = content.toLowerCase();
  const matchedIds = new Set<string>();

  for (const m of members) {
    if (excludeUserId && m.userId === excludeUserId) continue;
    const emailLower = m.user.email.toLowerCase();
    const emailHandle = emailLower.split('@')[0];
    const nameLower = m.user.name.toLowerCase().trim();
    const compactName = nameLower.replace(/\s+/g, '');
    const firstWord = nameLower.split(/\s+/)[0];

    const candidates = [emailLower, emailHandle, nameLower, compactName, firstWord].filter(
      (c) => c && c.length >= 2
    );

    if (candidates.some((token) => lowerText.includes(`@${token}`))) {
      matchedIds.add(m.userId);
    }
  }

  return Array.from(matchedIds);
}

/**
 * Idempotently checks due-soon (<48h) and overdue tasks assigned to a user.
 * Uses [userId, dedupeKey] uniqueness in PostgreSQL to guarantee zero duplicates.
 */
export async function syncDueAndOverdueNotifications(
  userId: string,
  organizationId?: string
) {
  const pref = await prisma.notificationPreference.findUnique({
    where: { userId },
    select: { inAppEnabled: true, taskDueReminder: true },
  });
  if (pref && (!pref.inAppEnabled || !pref.taskDueReminder)) {
    return;
  }

  const now = new Date();
  const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);

  const tasks = await prisma.task.findMany({
    where: {
      assigneeId: userId,
      status: { not: TaskStatus.DONE },
      dueDate: { not: null, lte: in48Hours },
      ...(organizationId ? { project: { organizationId } } : {}),
    },
    select: {
      id: true,
      taskKey: true,
      title: true,
      dueDate: true,
      projectId: true,
      project: { select: { organizationId: true, name: true } },
    },
    take: 25,
  });

  if (tasks.length === 0) {
    return;
  }

  const notificationsToCreate: Prisma.NotificationCreateManyInput[] = [];
  for (const t of tasks) {
    if (!t.dueDate) continue;
    const dueDay = t.dueDate.toISOString().slice(0, 10);
    if (t.dueDate < now) {
      notificationsToCreate.push({
        userId,
        organizationId: t.project.organizationId,
        type: NotificationType.TASK_OVERDUE,
        title: `Task Overdue: ${t.taskKey}`,
        message: `"${t.title}" in ${t.project.name} was due on ${dueDay}.`,
        projectId: t.projectId,
        taskId: t.id,
        linkUrl: `/projects/${t.projectId}`,
        dedupeKey: `overdue:${t.id}:${dueDay}`,
      });
    } else {
      notificationsToCreate.push({
        userId,
        organizationId: t.project.organizationId,
        type: NotificationType.TASK_DUE_SOON,
        title: `Due Date Approaching: ${t.taskKey}`,
        message: `"${t.title}" in ${t.project.name} is due on ${dueDay}.`,
        projectId: t.projectId,
        taskId: t.id,
        linkUrl: `/projects/${t.projectId}`,
        dedupeKey: `due_soon:${t.id}:${dueDay}`,
      });
    }
  }

  if (notificationsToCreate.length > 0) {
    await prisma.notification.createMany({
      data: notificationsToCreate,
      skipDuplicates: true,
    });
  }
}

export async function listUserNotifications(
  userId: string,
  params: { organizationId?: string; unreadOnly?: boolean; page: number; limit: number }
) {
  await syncDueAndOverdueNotifications(userId, params.organizationId);

  const where: Prisma.NotificationWhereInput = {
    userId,
    isDeleted: false,
    ...(params.organizationId ? { organizationId: params.organizationId } : {}),
    ...(params.unreadOnly ? { isRead: false } : {}),
  };

  const skip = (params.page - 1) * params.limit;

  const [notifications, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: params.limit,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({
      where: {
        userId,
        isDeleted: false,
        ...(params.organizationId ? { organizationId: params.organizationId } : {}),
        isRead: false,
      },
    }),
  ]);

  return {
    notifications,
    unreadCount,
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function getUnreadNotificationCount(userId: string, organizationId?: string) {
  await syncDueAndOverdueNotifications(userId, organizationId);

  const unreadCount = await prisma.notification.count({
    where: {
      userId,
      isDeleted: false,
      ...(organizationId ? { organizationId } : {}),
      isRead: false,
    },
  });

  return { unreadCount };
}

export async function markNotificationRead(userId: string, notificationId: string) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });
  if (!existing || existing.isDeleted) {
    throw new AppError('Notification not found', 404);
  }
  if (existing.userId !== userId) {
    throw new AppError('Forbidden: You cannot modify another user’s notification', 403);
  }

  return prisma.notification.update({
    where: { id: notificationId },
    data: {
      isRead: true,
      readAt: existing.readAt || new Date(),
    },
  });
}

export async function markAllNotificationsRead(userId: string, organizationId?: string) {
  const result = await prisma.notification.updateMany({
    where: {
      userId,
      isDeleted: false,
      ...(organizationId ? { organizationId } : {}),
      isRead: false,
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });

  return { updatedCount: result.count };
}

export async function deleteUserNotification(userId: string, notificationId: string) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });
  if (!existing || existing.isDeleted) {
    throw new AppError('Notification not found', 404);
  }
  if (existing.userId !== userId) {
    throw new AppError('Forbidden: You cannot delete another user’s notification', 403);
  }

  if (existing.dedupeKey) {
    // Preserve dedupeKey row as soft-deleted so periodic syncs do not re-create a dismissed alert
    await prisma.notification.update({
      where: { id: notificationId },
      data: { isDeleted: true, isRead: true },
    });
  } else {
    await prisma.notification.delete({ where: { id: notificationId } });
  }
  return { id: notificationId };
}

export async function getUserNotificationPreferences(userId: string) {
  const pref = await prisma.notificationPreference.findUnique({
    where: { userId },
  });
  if (pref) return pref;

  return prisma.notificationPreference.create({
    data: {
      userId,
      ...DEFAULT_PREFERENCES,
    },
  });
}

export async function updateUserNotificationPreferences(
  userId: string,
  input: UpdateNotificationPreferencesInput
) {
  return prisma.notificationPreference.upsert({
    where: { userId },
    update: input,
    create: {
      userId,
      ...DEFAULT_PREFERENCES,
      ...input,
    },
  });
}
