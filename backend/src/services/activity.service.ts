import { prisma } from '../config/database';

export async function logActivity(data: {
  organizationId: string;
  projectId?: string | null;
  taskId?: string | null;
  sprintId?: string | null;
  issueId?: string | null;
  userId: string;
  action: string;
  details?: string | null;
}) {
  try {
    return await prisma.activityLog.create({
      data: {
        organizationId: data.organizationId,
        projectId: data.projectId,
        taskId: data.taskId,
        sprintId: data.sprintId,
        issueId: data.issueId,
        userId: data.userId,
        action: data.action,
        details: data.details,
      },
    });
  } catch (err) {
    console.error('Failed to record activity log:', err);
    return null;
  }
}

export async function getActivities(filter: {
  organizationId: string;
  projectId?: string;
  taskId?: string;
  issueId?: string;
  limit?: number;
}) {
  return prisma.activityLog.findMany({
    where: {
      organizationId: filter.organizationId,
      projectId: filter.projectId,
      taskId: filter.taskId,
      issueId: filter.issueId,
    },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
      project: {
        select: { id: true, key: true, name: true },
      },
      task: {
        select: { id: true, taskKey: true, title: true },
      },
      issue: {
        select: { id: true, issueKey: true, title: true },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: filter.limit || 30,
  });
}
