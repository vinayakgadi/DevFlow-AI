import { NotificationType, SprintStatus } from '@prisma/client';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logActivity } from './activity.service';
import { dispatchNotificationsBulk } from './notification.service';

export async function createSprint(
  projectId: string,
  userId: string,
  input: {
    name: string;
    goal?: string | null;
    startDate?: string | null;
    endDate?: string | null;
  }
) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, organizationId: true },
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
    throw new AppError('Forbidden: Access denied to project', 403);
  }

  const sprint = await prisma.sprint.create({
    data: {
      name: input.name,
      goal: input.goal,
      startDate: input.startDate ? new Date(input.startDate) : null,
      endDate: input.endDate ? new Date(input.endDate) : null,
      status: SprintStatus.PLANNED,
      projectId: project.id,
    },
    include: {
      _count: { select: { tasks: true } },
    },
  });

  await logActivity({
    organizationId: project.organizationId,
    projectId: project.id,
    sprintId: sprint.id,
    userId,
    action: 'SPRINT_CREATED',
    details: `Created sprint "${sprint.name}"`,
  });

  return sprint;
}

export async function getProjectSprints(projectId: string, userId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, organizationId: true },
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
    throw new AppError('Forbidden: Access denied to project', 403);
  }

  const sprints = await prisma.sprint.findMany({
    where: { projectId },
    include: {
      tasks: {
        select: {
          id: true,
          taskKey: true,
          title: true,
          status: true,
          priority: true,
          assignee: { select: { id: true, name: true, avatarUrl: true } },
        },
        orderBy: { order: 'asc' },
      },
      _count: { select: { tasks: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return sprints;
}

export async function getSprintById(sprintId: string, userId: string) {
  const sprint = await prisma.sprint.findUnique({
    where: { id: sprintId },
    include: {
      project: { select: { id: true, key: true, name: true, organizationId: true } },
      tasks: {
        include: {
          creator: { select: { id: true, name: true, avatarUrl: true } },
          assignee: { select: { id: true, name: true, avatarUrl: true } },
        },
        orderBy: { order: 'asc' },
      },
      _count: { select: { tasks: true } },
    },
  });

  if (!sprint) {
    throw new AppError('Sprint not found', 404);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: sprint.project.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied to sprint', 403);
  }

  return sprint;
}

export async function updateSprint(
  sprintId: string,
  userId: string,
  input: {
    name?: string;
    goal?: string | null;
    status?: SprintStatus;
    startDate?: string | null;
    endDate?: string | null;
  }
) {
  const existing = await prisma.sprint.findUnique({
    where: { id: sprintId },
    include: { project: { select: { id: true, organizationId: true } } },
  });

  if (!existing) {
    throw new AppError('Sprint not found', 404);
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
    throw new AppError('Forbidden: Access denied to sprint', 403);
  }

  // Business Rule: "A project should not have more than one active sprint at a time."
  if (input.status === SprintStatus.ACTIVE && existing.status !== SprintStatus.ACTIVE) {
    const activeSprint = await prisma.sprint.findFirst({
      where: {
        projectId: existing.projectId,
        status: SprintStatus.ACTIVE,
        id: { not: sprintId },
      },
    });

    if (activeSprint) {
      throw new AppError(
        `Cannot start sprint: Sprint "${activeSprint.name}" is already active in this project. Complete it first before starting a new sprint.`,
        400
      );
    }
  }

  const updated = await prisma.sprint.update({
    where: { id: sprintId },
    data: {
      name: input.name,
      goal: input.goal,
      status: input.status,
      startDate: input.startDate !== undefined ? (input.startDate ? new Date(input.startDate) : null) : undefined,
      endDate: input.endDate !== undefined ? (input.endDate ? new Date(input.endDate) : null) : undefined,
    },
    include: {
      tasks: {
        include: {
          assignee: { select: { id: true, name: true, avatarUrl: true } },
        },
      },
      _count: { select: { tasks: true } },
    },
  });

  if (input.status && input.status !== existing.status) {
    const action = input.status === SprintStatus.ACTIVE ? 'SPRINT_STARTED' : input.status === SprintStatus.COMPLETED ? 'SPRINT_COMPLETED' : 'SPRINT_UPDATED';
    await logActivity({
      organizationId: existing.project.organizationId,
      projectId: existing.projectId,
      sprintId: existing.id,
      userId,
      action,
      details: `Sprint "${updated.name}" transitioned to ${input.status}`,
    });

    if (input.status === SprintStatus.ACTIVE || input.status === SprintStatus.COMPLETED) {
      const members = await prisma.projectMember.findMany({
        where: { projectId: existing.projectId },
        select: { userId: true },
      });
      const recipientIds = members.map((m) => m.userId);
      await dispatchNotificationsBulk(recipientIds, {
        actorUserId: userId,
        organizationId: existing.project.organizationId,
        type:
          input.status === SprintStatus.ACTIVE
            ? NotificationType.SPRINT_STARTED
            : NotificationType.SPRINT_COMPLETED,
        title:
          input.status === SprintStatus.ACTIVE
            ? `Sprint Started: ${updated.name}`
            : `Sprint Completed: ${updated.name}`,
        message:
          input.status === SprintStatus.ACTIVE
            ? `Sprint "${updated.name}" is now active.`
            : `Sprint "${updated.name}" has been marked completed.`,
        projectId: existing.projectId,
        sprintId: existing.id,
        linkUrl: `/projects/${existing.projectId}`,
        dedupeKeyPrefix: `sprint_${input.status.toLowerCase()}:${existing.id}`,
      });
    }
  }

  return updated;
}

export async function deleteSprint(sprintId: string, userId: string) {
  const existing = await prisma.sprint.findUnique({
    where: { id: sprintId },
    include: { project: { select: { id: true, organizationId: true } } },
  });

  if (!existing) {
    throw new AppError('Sprint not found', 404);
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
    throw new AppError('Forbidden: Access denied to sprint', 403);
  }

  // Move tasks back to backlog before deleting sprint
  await prisma.$transaction([
    prisma.task.updateMany({
      where: { sprintId },
      data: { sprintId: null },
    }),
    prisma.sprint.delete({
      where: { id: sprintId },
    }),
  ]);

  await logActivity({
    organizationId: existing.project.organizationId,
    projectId: existing.projectId,
    userId,
    action: 'SPRINT_DELETED',
    details: `Deleted sprint "${existing.name}" (tasks moved to backlog)`,
  });

  return { message: 'Sprint deleted and tasks returned to backlog' };
}

export async function addTasksToSprint(sprintId: string, taskIds: string[], userId: string) {
  const sprint = await prisma.sprint.findUnique({
    where: { id: sprintId },
    include: { project: { select: { id: true, organizationId: true } } },
  });

  if (!sprint) {
    throw new AppError('Sprint not found', 404);
  }

  if (sprint.status === SprintStatus.COMPLETED) {
    throw new AppError('Cannot add tasks to a completed sprint', 400);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: sprint.project.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied', 403);
  }

  // Validate tasks belong to the exact same project
  const tasks = await prisma.task.findMany({
    where: { id: { in: taskIds } },
    select: { id: true, projectId: true },
  });

  const foreignTask = tasks.find((t) => t.projectId !== sprint.projectId);
  if (foreignTask) {
    throw new AppError('One or more tasks do not belong to this project', 400);
  }

  await prisma.task.updateMany({
    where: { id: { in: taskIds } },
    data: { sprintId: sprint.id },
  });

  await logActivity({
    organizationId: sprint.project.organizationId,
    projectId: sprint.projectId,
    sprintId: sprint.id,
    userId,
    action: 'SPRINT_TASKS_ADDED',
    details: `Added ${taskIds.length} tasks to sprint "${sprint.name}"`,
  });

  return { message: `Added ${taskIds.length} tasks to sprint`, count: taskIds.length };
}

export async function removeTaskFromSprint(sprintId: string, taskId: string, userId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { project: { select: { organizationId: true } } },
  });

  if (!task || task.sprintId !== sprintId) {
    throw new AppError('Task is not assigned to this sprint', 400);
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
    throw new AppError('Forbidden: Access denied', 403);
  }

  await prisma.task.update({
    where: { id: taskId },
    data: { sprintId: null },
  });

  await logActivity({
    organizationId: task.project.organizationId,
    projectId: task.projectId,
    sprintId,
    taskId,
    userId,
    action: 'SPRINT_TASK_REMOVED',
    details: `Removed task ${task.taskKey} from sprint`,
  });

  return { message: 'Task removed from sprint and returned to backlog' };
}
