import {
  IssuePriority,
  IssueSeverity,
  IssueStatus,
  ProjectStatus,
  SprintStatus,
  TaskPriority,
  TaskStatus,
} from '@prisma/client';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { AnalyticsFilterInput } from '../validations/analytics.validation';

export async function verifyAuthorizedScope(userId: string, filter: AnalyticsFilterInput) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, isSuperAdmin: true },
  });
  if (!user) throw new AppError('Authentication invalid', 401);

  if (!user.isSuperAdmin) {
    const member = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId: filter.organizationId,
        },
      },
    });
    if (!member) {
      throw new AppError('Forbidden: You do not belong to this organization', 403);
    }
  }

  if (filter.projectId) {
    const project = await prisma.project.findFirst({
      where: { id: filter.projectId, organizationId: filter.organizationId },
      select: { id: true },
    });
    if (!project) {
      throw new AppError('Project not found in this organization', 404);
    }
  }
}

export function parseDateBounds(startDate?: string, endDate?: string) {
  let start: Date | undefined;
  let end: Date | undefined;

  if (startDate && startDate.trim()) {
    const parsed = new Date(startDate);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError('Invalid startDate parameter', 400);
    }
    start = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate(), 0, 0, 0, 0));
  }

  if (endDate && endDate.trim()) {
    const parsed = new Date(endDate);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError('Invalid endDate parameter', 400);
    }
    end = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate(), 23, 59, 59, 999));
  }

  if (start && end && start > end) {
    throw new AppError('startDate cannot be after endDate', 400);
  }

  return { start, end };
}

function toDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// ==========================================
// MODULE 1: PROJECT ANALYTICS
// ==========================================

export async function getProjectAnalytics(userId: string, filter: AnalyticsFilterInput) {
  await verifyAuthorizedScope(userId, filter);
  const { start, end } = parseDateBounds(filter.startDate, filter.endDate);

  const projects = await prisma.project.findMany({
    where: {
      organizationId: filter.organizationId,
      ...(filter.projectId ? { id: filter.projectId } : {}),
    },
    select: {
      id: true,
      key: true,
      name: true,
      status: true,
      createdAt: true,
    },
    orderBy: { name: 'asc' },
  });

  const taskWhere: any = {
    project: {
      organizationId: filter.organizationId,
      ...(filter.projectId ? { id: filter.projectId } : {}),
    },
    ...(start || end
      ? {
          createdAt: {
            ...(start ? { gte: start } : {}),
            ...(end ? { lte: end } : {}),
          },
        }
      : {}),
  };

  const tasks = await prisma.task.findMany({
    where: taskWhere,
    select: {
      id: true,
      projectId: true,
      status: true,
      priority: true,
      dueDate: true,
      completedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const now = new Date();
  const totalProjects = projects.length;
  const activeProjects = projects.filter((p) => p.status === ProjectStatus.ACTIVE).length;
  const completedProjects = projects.filter((p) => p.status === ProjectStatus.COMPLETED).length;

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === TaskStatus.DONE).length;
  const pendingTasks = tasks.filter((t) => t.status !== TaskStatus.DONE).length;
  const overdueTasks = tasks.filter(
    (t) => t.status !== TaskStatus.DONE && t.dueDate && t.dueDate < now
  ).length;

  const projectCompletionPercentage =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const taskStatusDistribution: Record<TaskStatus, number> = {
    BACKLOG: 0,
    TODO: 0,
    IN_PROGRESS: 0,
    IN_REVIEW: 0,
    DONE: 0,
  };
  const taskPriorityDistribution: Record<TaskPriority, number> = {
    LOW: 0,
    MEDIUM: 0,
    HIGH: 0,
    URGENT: 0,
  };

  const perProjectMap = new Map<
    string,
    { totalTasks: number; completedTasks: number; pendingTasks: number; overdueTasks: number }
  >();
  for (const p of projects) {
    perProjectMap.set(p.id, { totalTasks: 0, completedTasks: 0, pendingTasks: 0, overdueTasks: 0 });
  }

  const trendMap = new Map<string, { createdCount: number; completedCount: number }>();

  for (const t of tasks) {
    taskStatusDistribution[t.status]++;
    taskPriorityDistribution[t.priority]++;

    const projStat = perProjectMap.get(t.projectId);
    if (projStat) {
      projStat.totalTasks++;
      if (t.status === TaskStatus.DONE) {
        projStat.completedTasks++;
      } else {
        projStat.pendingTasks++;
        if (t.dueDate && t.dueDate < now) {
          projStat.overdueTasks++;
        }
      }
    }

    const createdKey = toDayKey(t.createdAt);
    const createdEntry = trendMap.get(createdKey) || { createdCount: 0, completedCount: 0 };
    createdEntry.createdCount++;
    trendMap.set(createdKey, createdEntry);

    if (t.status === TaskStatus.DONE) {
      const doneDate = t.completedAt || t.updatedAt;
      const doneKey = toDayKey(doneDate);
      const doneEntry = trendMap.get(doneKey) || { createdCount: 0, completedCount: 0 };
      doneEntry.completedCount++;
      trendMap.set(doneKey, doneEntry);
    }
  }

  const projectProgressComparison = projects.map((p) => {
    const s = perProjectMap.get(p.id)!;
    return {
      projectId: p.id,
      key: p.key,
      name: p.name,
      status: p.status,
      totalTasks: s.totalTasks,
      completedTasks: s.completedTasks,
      pendingTasks: s.pendingTasks,
      overdueTasks: s.overdueTasks,
      completionPercentage:
        s.totalTasks > 0 ? Math.round((s.completedTasks / s.totalTasks) * 100) : 0,
    };
  });

  const taskCompletionTrends = Array.from(trendMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-30)
    .map(([date, counts]) => ({
      date,
      createdCount: counts.createdCount,
      completedCount: counts.completedCount,
    }));

  return {
    summary: {
      totalProjects,
      activeProjects,
      completedProjects,
      totalTasks,
      completedTasks,
      pendingTasks,
      overdueTasks,
      projectCompletionPercentage,
    },
    taskStatusDistribution,
    taskPriorityDistribution,
    projectProgressComparison,
    taskCompletionTrends,
  };
}

// ==========================================
// MODULE 2: SPRINT ANALYTICS
// ==========================================

export async function getSprintAnalytics(userId: string, filter: AnalyticsFilterInput) {
  await verifyAuthorizedScope(userId, filter);
  const { start, end } = parseDateBounds(filter.startDate, filter.endDate);

  const sprints = await prisma.sprint.findMany({
    where: {
      project: {
        organizationId: filter.organizationId,
        ...(filter.projectId ? { id: filter.projectId } : {}),
      },
      ...(start || end
        ? {
            createdAt: {
              ...(start ? { gte: start } : {}),
              ...(end ? { lte: end } : {}),
            },
          }
        : {}),
    },
    include: {
      project: { select: { id: true, key: true, name: true } },
      tasks: {
        select: {
          id: true,
          status: true,
          storyPoints: true,
          completedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
    orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }],
  });

  const sprintHistory = sprints.map((sp) => {
    const totalTasks = sp.tasks.length;
    const completedTasks = sp.tasks.filter((t) => t.status === TaskStatus.DONE).length;
    const pointsTasks = sp.tasks.filter((t) => typeof t.storyPoints === 'number');
    const hasStoryPoints = pointsTasks.length > 0;
    const plannedStoryPoints = pointsTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    const completedStoryPoints = pointsTasks
      .filter((t) => t.status === TaskStatus.DONE)
      .reduce((sum, t) => sum + (t.storyPoints || 0), 0);

    const taskDistribution: Record<TaskStatus, number> = {
      BACKLOG: 0,
      TODO: 0,
      IN_PROGRESS: 0,
      IN_REVIEW: 0,
      DONE: 0,
    };
    for (const t of sp.tasks) {
      taskDistribution[t.status]++;
    }

    const completionPercentage =
      hasStoryPoints && plannedStoryPoints > 0
        ? Math.round((completedStoryPoints / plannedStoryPoints) * 100)
        : totalTasks > 0
        ? Math.round((completedTasks / totalTasks) * 100)
        : 0;

    return {
      id: sp.id,
      name: sp.name,
      status: sp.status,
      startDate: sp.startDate,
      endDate: sp.endDate,
      project: sp.project,
      totalTasks,
      completedTasks,
      hasStoryPoints,
      plannedStoryPoints: hasStoryPoints ? plannedStoryPoints : null,
      completedStoryPoints: hasStoryPoints ? completedStoryPoints : null,
      completionPercentage,
      taskCompletionPercentage: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
      taskDistribution,
    };
  });

  const completedSprints = sprintHistory.filter((s) => s.status === SprintStatus.COMPLETED);
  const completedWithPoints = completedSprints.filter(
    (s) => s.hasStoryPoints && s.completedStoryPoints !== null
  );

  const averageVelocityPoints =
    completedWithPoints.length > 0
      ? Number(
          (
            completedWithPoints.reduce((sum, s) => sum + (s.completedStoryPoints || 0), 0) /
            completedWithPoints.length
          ).toFixed(1)
        )
      : null;

  const averageCompletedTasksPerSprint =
    completedSprints.length > 0
      ? Number(
          (
            completedSprints.reduce((sum, s) => sum + s.completedTasks, 0) /
            completedSprints.length
          ).toFixed(1)
        )
      : null;

  const chosenRaw =
    (filter.sprintId ? sprints.find((s) => s.id === filter.sprintId) : undefined) ||
    sprints.find((s) => s.status === SprintStatus.ACTIVE) ||
    sprints[sprints.length - 1] ||
    null;

  let selectedSprintDetail: any = null;
  if (chosenRaw) {
    const summaryItem = sprintHistory.find((s) => s.id === chosenRaw.id)!;
    let burndown: {
      available: boolean;
      unit: 'points' | 'tasks';
      insufficientDataReason?: string;
      series: Array<{ date: string; idealRemaining: number; actualRemaining: number }>;
    };

    const now = new Date();
    if (!chosenRaw.startDate || !chosenRaw.endDate || chosenRaw.tasks.length === 0) {
      burndown = {
        available: false,
        unit: summaryItem.hasStoryPoints ? 'points' : 'tasks',
        insufficientDataReason:
          'Sprint requires startDate, endDate, and at least one assigned task to calculate a burndown chart.',
        series: [],
      };
    } else if (chosenRaw.status === SprintStatus.PLANNED && now < chosenRaw.startDate) {
      burndown = {
        available: false,
        unit: summaryItem.hasStoryPoints ? 'points' : 'tasks',
        insufficientDataReason:
          'This sprint has not started yet; historical daily burndown data is not available.',
        series: [],
      };
    } else {
      const usePoints = summaryItem.hasStoryPoints && (summaryItem.plannedStoryPoints || 0) > 0;
      const totalScope = usePoints
        ? summaryItem.plannedStoryPoints || 0
        : chosenRaw.tasks.length;
      const startMs = new Date(
        Date.UTC(
          chosenRaw.startDate.getUTCFullYear(),
          chosenRaw.startDate.getUTCMonth(),
          chosenRaw.startDate.getUTCDate()
        )
      ).getTime();
      const endMs = new Date(
        Date.UTC(
          chosenRaw.endDate.getUTCFullYear(),
          chosenRaw.endDate.getUTCMonth(),
          chosenRaw.endDate.getUTCDate()
        )
      ).getTime();

      if (endMs <= startMs) {
        burndown = {
          available: false,
          unit: usePoints ? 'points' : 'tasks',
          insufficientDataReason: 'Sprint end date must be after start date to chart burndown.',
          series: [],
        };
      } else {
        const dayMs = 24 * 60 * 60 * 1000;
        const totalDays = Math.max(1, Math.round((endMs - startMs) / dayMs));
        const todayUtcEnd = Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth(),
          now.getUTCDate(),
          23,
          59,
          59,
          999
        );
        const capDayCount = Math.min(totalDays, 45);
        const series: Array<{ date: string; idealRemaining: number; actualRemaining: number }> = [];

        for (let step = 0; step <= capDayCount; step++) {
          const dayStart = startMs + Math.round((step / capDayCount) * totalDays) * dayMs;
          const dayEnd = dayStart + dayMs - 1;
          const fractionElapsed = (dayStart - startMs) / (totalDays * dayMs);
          const idealRemaining = Number(Math.max(0, totalScope * (1 - fractionElapsed)).toFixed(1));

          // Only include actual points up to current date for active sprints
          if (dayStart > todayUtcEnd && chosenRaw.status !== SprintStatus.COMPLETED) {
            series.push({
              date: toDayKey(new Date(dayStart)),
              idealRemaining,
              actualRemaining: series.length > 0 ? series[series.length - 1].actualRemaining : totalScope,
            });
            continue;
          }

          let completedWeight = 0;
          for (const t of chosenRaw.tasks) {
            if (t.status === TaskStatus.DONE) {
              const doneAt = (t.completedAt || t.updatedAt).getTime();
              if (doneAt <= dayEnd) {
                completedWeight += usePoints ? t.storyPoints || 0 : 1;
              }
            }
          }

          series.push({
            date: toDayKey(new Date(dayStart)),
            idealRemaining,
            actualRemaining: Number(Math.max(0, totalScope - completedWeight).toFixed(1)),
          });
        }

        burndown = {
          available: true,
          unit: usePoints ? 'points' : 'tasks',
          series,
        };
      }
    }

    selectedSprintDetail = {
      ...summaryItem,
      burndown,
    };
  }

  return {
    totalSprints: sprints.length,
    completedSprintsCount: completedSprints.length,
    averageVelocityPoints,
    averageCompletedTasksPerSprint,
    sufficientVelocityData: completedWithPoints.length > 0,
    sprintHistory,
    selectedSprint: selectedSprintDetail,
  };
}

// ==========================================
// MODULE 3: TEAM PERFORMANCE ANALYTICS
// ==========================================

export async function getTeamAnalytics(userId: string, filter: AnalyticsFilterInput) {
  await verifyAuthorizedScope(userId, filter);
  const { start, end } = parseDateBounds(filter.startDate, filter.endDate);

  const members = await prisma.organizationMember.findMany({
    where: {
      organizationId: filter.organizationId,
      ...(filter.projectId
        ? {
            user: {
              projectMemberships: {
                some: { projectId: filter.projectId },
              },
            },
          }
        : {}),
    },
    include: {
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  const tasks = await prisma.task.findMany({
    where: {
      project: {
        organizationId: filter.organizationId,
        ...(filter.projectId ? { id: filter.projectId } : {}),
      },
      ...(start || end
        ? {
            createdAt: {
              ...(start ? { gte: start } : {}),
              ...(end ? { lte: end } : {}),
            },
          }
        : {}),
    },
    select: {
      id: true,
      assigneeId: true,
      status: true,
      dueDate: true,
    },
  });

  const activities = await prisma.activityLog.findMany({
    where: {
      organizationId: filter.organizationId,
      ...(filter.projectId ? { projectId: filter.projectId } : {}),
      ...(start || end
        ? {
            createdAt: {
              ...(start ? { gte: start } : {}),
              ...(end ? { lte: end } : {}),
            },
          }
        : {}),
    },
    select: {
      userId: true,
      createdAt: true,
    },
  });

  const now = new Date();
  const totalAssignedTasks = tasks.filter((t) => Boolean(t.assigneeId)).length;
  const unassignedTasks = tasks.length - totalAssignedTasks;

  const devMap = new Map<
    string,
    {
      assignedTasks: number;
      completedTasks: number;
      pendingTasks: number;
      overdueTasks: number;
      activityCount: number;
    }
  >();
  for (const m of members) {
    devMap.set(m.userId, {
      assignedTasks: 0,
      completedTasks: 0,
      pendingTasks: 0,
      overdueTasks: 0,
      activityCount: 0,
    });
  }

  for (const t of tasks) {
    if (!t.assigneeId) continue;
    const entry = devMap.get(t.assigneeId);
    if (!entry) continue;
    entry.assignedTasks++;
    if (t.status === TaskStatus.DONE) {
      entry.completedTasks++;
    } else {
      entry.pendingTasks++;
      if (t.dueDate && t.dueDate < now) {
        entry.overdueTasks++;
      }
    }
  }

  const activityByDay = new Map<string, number>();
  for (const a of activities) {
    const entry = devMap.get(a.userId);
    if (entry) entry.activityCount++;

    const day = toDayKey(a.createdAt);
    activityByDay.set(day, (activityByDay.get(day) || 0) + 1);
  }

  const memberStats = members
    .map((m) => {
      const s = devMap.get(m.userId)!;
      return {
        userId: m.userId,
        name: m.user.name,
        email: m.user.email,
        avatarUrl: m.user.avatarUrl,
        role: m.role,
        assignedTasks: s.assignedTasks,
        completedTasks: s.completedTasks,
        pendingTasks: s.pendingTasks,
        overdueTasks: s.overdueTasks,
        completionRate:
          s.assignedTasks > 0 ? Math.round((s.completedTasks / s.assignedTasks) * 100) : 0,
        workloadSharePct:
          totalAssignedTasks > 0 ? Math.round((s.assignedTasks / totalAssignedTasks) * 100) : 0,
        activityCount: s.activityCount,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const developerActivityTrends = Array.from(activityByDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-30)
    .map(([date, actions]) => ({ date, actions }));

  return {
    totalMembers: members.length,
    totalAssignedTasks,
    unassignedTasks,
    members: memberStats,
    developerActivityTrends,
    methodologyNote:
      'Workload counts reflect assigned tasks and recorded activity events within your authorized scope. They do not measure task complexity, code review participation, or pair programming and should not be used for individual ranking.',
  };
}

// ==========================================
// MODULE 4: BUG ANALYTICS
// ==========================================

export async function getBugAnalytics(userId: string, filter: AnalyticsFilterInput) {
  await verifyAuthorizedScope(userId, filter);
  const { start, end } = parseDateBounds(filter.startDate, filter.endDate);

  const issues = await prisma.issue.findMany({
    where: {
      project: {
        organizationId: filter.organizationId,
        ...(filter.projectId ? { id: filter.projectId } : {}),
      },
      ...(start || end
        ? {
            createdAt: {
              ...(start ? { gte: start } : {}),
              ...(end ? { lte: end } : {}),
            },
          }
        : {}),
    },
    select: {
      id: true,
      status: true,
      severity: true,
      priority: true,
      createdAt: true,
      resolvedAt: true,
      closedAt: true,
    },
  });

  const byStatus: Record<IssueStatus, number> = {
    OPEN: 0,
    IN_PROGRESS: 0,
    IN_REVIEW: 0,
    RESOLVED: 0,
    CLOSED: 0,
    REOPENED: 0,
  };
  const bySeverity: Record<IssueSeverity, number> = {
    CRITICAL: 0,
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
  };
  const byPriority: Record<IssuePriority, number> = {
    URGENT: 0,
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
  };

  const trendMap = new Map<string, { reportedCount: number; resolvedCount: number }>();
  let totalResolutionHours = 0;
  let resolvedSampleCount = 0;

  for (const issue of issues) {
    byStatus[issue.status]++;
    bySeverity[issue.severity]++;
    byPriority[issue.priority]++;

    const repKey = toDayKey(issue.createdAt);
    const repEntry = trendMap.get(repKey) || { reportedCount: 0, resolvedCount: 0 };
    repEntry.reportedCount++;
    trendMap.set(repKey, repEntry);

    const resolvedTimestamp = issue.resolvedAt || issue.closedAt;
    if (
      resolvedTimestamp &&
      (issue.status === IssueStatus.RESOLVED || issue.status === IssueStatus.CLOSED)
    ) {
      const resKey = toDayKey(resolvedTimestamp);
      const resEntry = trendMap.get(resKey) || { reportedCount: 0, resolvedCount: 0 };
      resEntry.resolvedCount++;
      trendMap.set(resKey, resEntry);

      const diffHours =
        (resolvedTimestamp.getTime() - issue.createdAt.getTime()) / (1000 * 60 * 60);
      if (diffHours >= 0) {
        totalResolutionHours += diffHours;
        resolvedSampleCount++;
      }
    }
  }

  const totalBugs = issues.length;
  const openBugs = byStatus.OPEN + byStatus.REOPENED;
  const inProgressBugs = byStatus.IN_PROGRESS + byStatus.IN_REVIEW;
  const resolvedBugs = byStatus.RESOLVED + byStatus.CLOSED;

  const resolutionTrends = Array.from(trendMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-30)
    .map(([date, counts]) => ({
      date,
      reportedCount: counts.reportedCount,
      resolvedCount: counts.resolvedCount,
    }));

  const sufficientResolutionData = resolvedSampleCount > 0;
  const averageResolutionHours = sufficientResolutionData
    ? Number((totalResolutionHours / resolvedSampleCount).toFixed(1))
    : null;

  return {
    summary: {
      totalBugs,
      openBugs,
      inProgressBugs,
      resolvedBugs,
      averageResolutionHours,
      resolvedSampleCount,
      sufficientResolutionData,
    },
    byStatus,
    bySeverity,
    byPriority,
    resolutionTrends,
  };
}
