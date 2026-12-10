import { NotificationType, TaskStatus, TaskPriority, Prisma } from '@prisma/client';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logActivity } from './activity.service';
import { dispatchNotification } from './notification.service';

export async function createTask(
  userId: string,
  input: {
    title: string;
    description?: string | null;
    projectId: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    storyPoints?: number | null;
    dueDate?: string | null;
    assigneeId?: string | null;
    sprintId?: string | null;
    order?: number;
  }
) {
  // 1. Verify project exists and user belongs to its organization
  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    select: { id: true, key: true, organizationId: true },
  });

  if (!project) {
    throw new AppError('Project not found', 404);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: project.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: You do not have access to this project', 403);
  }

  // 2. Validate assignee belongs to the organization if provided
  if (input.assigneeId) {
    const assigneeMember = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId: input.assigneeId,
          organizationId: project.organizationId,
        },
      },
    });

    if (!assigneeMember) {
      throw new AppError('Assigned user does not belong to this organization', 400);
    }
  }

  // 3. Validate sprint belongs to the same project if provided
  if (input.sprintId) {
    const sprint = await prisma.sprint.findUnique({
      where: { id: input.sprintId },
    });
    if (!sprint || sprint.projectId !== project.id) {
      throw new AppError('Invalid sprint for this project', 400);
    }
  }

  // 4. Generate next taskKey (e.g. "DEV-1", "DEV-2") in atomic transaction
  const task = await prisma.$transaction(async (tx) => {
    const taskCount = await tx.task.count({
      where: { projectId: project.id },
    });
    const taskKey = `${project.key}-${taskCount + 1}`;

    const newTask = await tx.task.create({
      data: {
        taskKey,
        title: input.title,
        description: input.description,
        status: input.status || TaskStatus.TODO,
        priority: input.priority || TaskPriority.MEDIUM,
        storyPoints: input.storyPoints ?? null,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        completedAt: input.status === TaskStatus.DONE ? new Date() : null,
        order: input.order !== undefined ? input.order : taskCount,
        projectId: project.id,
        creatorId: userId,
        assigneeId: input.assigneeId || null,
        sprintId: input.sprintId || null,
      },
      include: {
        creator: { select: { id: true, name: true, email: true, avatarUrl: true } },
        assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
        sprint: { select: { id: true, name: true, status: true } },
        project: { select: { id: true, key: true, name: true } },
      },
    });

    return newTask;
  });

  await logActivity({
    organizationId: project.organizationId,
    projectId: project.id,
    taskId: task.id,
    sprintId: task.sprintId,
    userId,
    action: 'TASK_CREATED',
    details: `Created task ${task.taskKey}: "${task.title}"`,
  });

  if (task.assigneeId) {
    await dispatchNotification({
      userId: task.assigneeId,
      actorUserId: userId,
      organizationId: project.organizationId,
      type: NotificationType.TASK_ASSIGNED,
      title: `Task Assigned: ${task.taskKey}`,
      message: `You were assigned task "${task.title}" in ${task.project.name}.`,
      projectId: project.id,
      taskId: task.id,
      sprintId: task.sprintId,
      linkUrl: `/projects/${project.id}`,
    });
  }

  return task;
}

export async function getTasks(
  userId: string,
  filter: {
    projectId?: string;
    organizationId?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    assigneeId?: string;
    sprintId?: string;
    search?: string;
    sortBy?: 'createdAt' | 'dueDate' | 'priority' | 'order';
    sortOrder?: 'asc' | 'desc';
    limit?: number;
  }
) {
  // Enforce tenant boundary
  const where: Prisma.TaskWhereInput = {};

  if (filter.projectId) {
    const project = await prisma.project.findUnique({
      where: { id: filter.projectId },
      select: { organizationId: true },
    });
    if (!project) throw new AppError('Project not found', 404);

    const member = await prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId, organizationId: project.organizationId } },
    });
    if (!member) throw new AppError('Forbidden: Access denied', 403);

    where.projectId = filter.projectId;
  } else if (filter.organizationId) {
    const member = await prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId, organizationId: filter.organizationId } },
    });
    if (!member) throw new AppError('Forbidden: Access denied', 403);

    where.project = { organizationId: filter.organizationId };
  } else {
    // If neither projectId nor organizationId is specified, restrict to all organizations user belongs to
    const memberships = await prisma.organizationMember.findMany({
      where: { userId },
      select: { organizationId: true },
    });
    const orgIds = memberships.map((m) => m.organizationId);
    where.project = { organizationId: { in: orgIds } };
  }

  if (filter.status) where.status = filter.status;
  if (filter.priority) where.priority = filter.priority;
  if (filter.assigneeId) where.assigneeId = filter.assigneeId;
  if (filter.sprintId) where.sprintId = filter.sprintId;
  if (filter.search) {
    where.OR = [
      { title: { contains: filter.search, mode: 'insensitive' } },
      { taskKey: { contains: filter.search, mode: 'insensitive' } },
      { description: { contains: filter.search, mode: 'insensitive' } },
    ];
  }

  const orderBy: Prisma.TaskOrderByWithRelationInput = {};
  const sortField = filter.sortBy || 'order';
  const orderDirection = filter.sortOrder || 'asc';
  (orderBy as any)[sortField] = orderDirection;

  const tasks = await prisma.task.findMany({
    where,
    include: {
      creator: { select: { id: true, name: true, email: true, avatarUrl: true } },
      assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
      sprint: { select: { id: true, name: true, status: true } },
      project: { select: { id: true, key: true, name: true } },
      _count: { select: { comments: true } },
    },
    orderBy: [orderBy, { order: 'asc' }],
    take: Math.min(Math.max(filter.limit ?? 250, 1), 500),
  });

  return tasks;
}

export async function getTaskById(taskId: string, userId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      project: {
        include: {
          organization: { select: { id: true, name: true, slug: true } },
        },
      },
      creator: { select: { id: true, name: true, email: true, avatarUrl: true } },
      assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
      sprint: { select: { id: true, name: true, status: true } },
      comments: {
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
        },
        orderBy: { createdAt: 'asc' },
      },
      activities: {
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      },
    },
  });

  if (!task) {
    throw new AppError('Task not found', 404);
  }

  // Tenant access verification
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

  return task;
}

export async function updateTask(
  taskId: string,
  userId: string,
  input: {
    title?: string;
    description?: string | null;
    status?: TaskStatus;
    priority?: TaskPriority;
    storyPoints?: number | null;
    dueDate?: string | null;
    assigneeId?: string | null;
    sprintId?: string | null;
    order?: number;
  }
) {
  const existing = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      project: { select: { id: true, organizationId: true } },
      assignee: true,
    },
  });

  if (!existing) {
    throw new AppError('Task not found', 404);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: existing.project.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied to task', 403);
  }

  // If assigning to a user, verify assignee belongs to the organization
  if (input.assigneeId && input.assigneeId !== existing.assigneeId) {
    const assigneeMember = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId: input.assigneeId,
          organizationId: existing.project.organizationId,
        },
      },
    });

    if (!assigneeMember) {
      throw new AppError('Assigned user is not part of this organization', 400);
    }
  }

  // If changing sprint, verify sprint belongs to this project
  if (input.sprintId !== undefined && input.sprintId !== null) {
    const sprint = await prisma.sprint.findUnique({ where: { id: input.sprintId } });
    if (!sprint || sprint.projectId !== existing.projectId) {
      throw new AppError('Sprint does not belong to this project', 400);
    }
  }

  const completedAtUpdate =
    input.status && input.status !== existing.status
      ? input.status === TaskStatus.DONE
        ? new Date()
        : existing.status === TaskStatus.DONE
        ? null
        : undefined
      : undefined;

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      title: input.title,
      description: input.description,
      status: input.status,
      priority: input.priority,
      storyPoints: input.storyPoints !== undefined ? input.storyPoints : undefined,
      dueDate: input.dueDate !== undefined ? (input.dueDate ? new Date(input.dueDate) : null) : undefined,
      completedAt: completedAtUpdate,
      assigneeId: input.assigneeId !== undefined ? input.assigneeId : undefined,
      sprintId: input.sprintId !== undefined ? input.sprintId : undefined,
      order: input.order,
    },
    include: {
      creator: { select: { id: true, name: true, email: true, avatarUrl: true } },
      assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
      sprint: { select: { id: true, name: true, status: true } },
      project: { select: { id: true, key: true, name: true } },
    },
  });

  // Track important changes in activity logs & dispatch notifications
  if (input.status && input.status !== existing.status) {
    await logActivity({
      organizationId: existing.project.organizationId,
      projectId: existing.projectId,
      taskId: existing.id,
      sprintId: updated.sprintId,
      userId,
      action: 'TASK_STATUS_CHANGED',
      details: `Moved ${existing.taskKey} from ${existing.status} to ${input.status}`,
    });

    const recipients = Array.from(
      new Set([updated.assigneeId, existing.creatorId].filter((id): id is string => Boolean(id)))
    );
    for (const recipientId of recipients) {
      await dispatchNotification({
        userId: recipientId,
        actorUserId: userId,
        organizationId: existing.project.organizationId,
        type: NotificationType.TASK_STATUS_UPDATED,
        title: `Task Updated: ${existing.taskKey}`,
        message: `"${updated.title}" moved from ${existing.status} to ${input.status}.`,
        projectId: existing.projectId,
        taskId: existing.id,
        sprintId: updated.sprintId,
        linkUrl: `/projects/${existing.projectId}`,
      });
    }
  }

  if (input.assigneeId !== undefined && input.assigneeId !== existing.assigneeId) {
    await logActivity({
      organizationId: existing.project.organizationId,
      projectId: existing.projectId,
      taskId: existing.id,
      sprintId: updated.sprintId,
      userId,
      action: 'TASK_ASSIGNED',
      details: input.assigneeId ? `Assigned ${existing.taskKey} to user` : `Unassigned ${existing.taskKey}`,
    });

    if (input.assigneeId) {
      await dispatchNotification({
        userId: input.assigneeId,
        actorUserId: userId,
        organizationId: existing.project.organizationId,
        type: NotificationType.TASK_ASSIGNED,
        title: `Task Assigned: ${existing.taskKey}`,
        message: `You were assigned task "${updated.title}" in ${updated.project.name}.`,
        projectId: existing.projectId,
        taskId: existing.id,
        sprintId: updated.sprintId,
        linkUrl: `/projects/${existing.projectId}`,
      });
    }
  }

  return updated;
}

export async function deleteTask(taskId: string, userId: string) {
  const existing = await prisma.task.findUnique({
    where: { id: taskId },
    include: { project: { select: { organizationId: true } } },
  });

  if (!existing) {
    throw new AppError('Task not found', 404);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: existing.project.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied', 403);
  }

  await prisma.task.delete({
    where: { id: taskId },
  });

  await logActivity({
    organizationId: existing.project.organizationId,
    projectId: existing.projectId,
    userId,
    action: 'TASK_DELETED',
    details: `Deleted task ${existing.taskKey}: "${existing.title}"`,
  });

  return { message: 'Task deleted successfully' };
}
