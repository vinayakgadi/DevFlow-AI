import { IssueStatus } from '@prisma/client';
import { prisma } from '../config/database';
import { AnalyticsFilterInput } from '../validations/analytics.validation';
import { buildCsv } from '../utils/csv';
import {
  getProjectAnalytics,
  getSprintAnalytics,
  getTeamAnalytics,
  parseDateBounds,
  verifyAuthorizedScope,
} from './analytics.service';

export async function exportProjectAnalyticsCsv(
  userId: string,
  filter: AnalyticsFilterInput
): Promise<string> {
  const analytics = await getProjectAnalytics(userId, filter);
  const headers = [
    'Project Key',
    'Project Name',
    'Status',
    'Total Tasks',
    'Completed Tasks',
    'Pending Tasks',
    'Overdue Tasks',
    'Completion Percentage (%)',
  ];

  const rows = analytics.projectProgressComparison.map((p) => [
    p.key,
    p.name,
    p.status,
    p.totalTasks,
    p.completedTasks,
    p.pendingTasks,
    p.overdueTasks,
    p.completionPercentage,
  ]);

  return buildCsv(headers, rows);
}

export async function exportTaskReportsCsv(
  userId: string,
  filter: AnalyticsFilterInput
): Promise<string> {
  await verifyAuthorizedScope(userId, filter);
  const { start, end } = parseDateBounds(filter.startDate, filter.endDate);

  const tasks = await prisma.task.findMany({
    where: {
      project: {
        organizationId: filter.organizationId,
        ...(filter.projectId ? { id: filter.projectId } : {}),
      },
      ...(filter.sprintId ? { sprintId: filter.sprintId } : {}),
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
      taskKey: true,
      title: true,
      status: true,
      priority: true,
      storyPoints: true,
      dueDate: true,
      completedAt: true,
      createdAt: true,
      project: { select: { key: true, name: true } },
      sprint: { select: { name: true } },
      assignee: { select: { name: true } },
    },
    orderBy: [{ createdAt: 'desc' }],
  });

  const headers = [
    'Task Key',
    'Title',
    'Project Key',
    'Project Name',
    'Sprint',
    'Status',
    'Priority',
    'Story Points',
    'Assignee',
    'Due Date',
    'Completed At',
    'Created At',
  ];

  const rows = tasks.map((t) => [
    t.taskKey,
    t.title,
    t.project.key,
    t.project.name,
    t.sprint?.name || 'Backlog',
    t.status,
    t.priority,
    t.storyPoints ?? '',
    t.assignee?.name || 'Unassigned',
    t.dueDate ? t.dueDate.toISOString() : '',
    t.completedAt ? t.completedAt.toISOString() : '',
    t.createdAt.toISOString(),
  ]);

  return buildCsv(headers, rows);
}

export async function exportSprintAnalyticsCsv(
  userId: string,
  filter: AnalyticsFilterInput
): Promise<string> {
  const analytics = await getSprintAnalytics(userId, filter);

  const headers = [
    'Project Key',
    'Project Name',
    'Sprint Name',
    'Status',
    'Start Date',
    'End Date',
    'Total Tasks',
    'Completed Tasks',
    'Completion Percentage (%)',
    'Planned Story Points',
    'Completed Story Points',
  ];

  const rows = analytics.sprintHistory.map((sp) => [
    sp.project.key,
    sp.project.name,
    sp.name,
    sp.status,
    sp.startDate ? new Date(sp.startDate).toISOString() : '',
    sp.endDate ? new Date(sp.endDate).toISOString() : '',
    sp.totalTasks,
    sp.completedTasks,
    sp.completionPercentage,
    sp.plannedStoryPoints ?? '',
    sp.completedStoryPoints ?? '',
  ]);

  return buildCsv(headers, rows);
}

export async function exportTeamWorkloadCsv(
  userId: string,
  filter: AnalyticsFilterInput
): Promise<string> {
  const analytics = await getTeamAnalytics(userId, filter);

  // Deliberately omits member emails / private personal info
  const headers = [
    'Member Name',
    'Organization Role',
    'Assigned Tasks',
    'Completed Tasks',
    'Pending Tasks',
    'Overdue Tasks',
    'Completion Rate (%)',
    'Workload Share (%)',
    'Activity Events',
  ];

  const rows = analytics.members.map((m) => [
    m.name,
    m.role,
    m.assignedTasks,
    m.completedTasks,
    m.pendingTasks,
    m.overdueTasks,
    m.completionRate,
    m.workloadSharePct,
    m.activityCount,
  ]);

  return buildCsv(headers, rows);
}

export async function exportBugAnalyticsCsv(
  userId: string,
  filter: AnalyticsFilterInput
): Promise<string> {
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
      issueKey: true,
      title: true,
      severity: true,
      priority: true,
      status: true,
      createdAt: true,
      resolvedAt: true,
      closedAt: true,
      project: { select: { key: true, name: true } },
      assignee: { select: { name: true } },
    },
    orderBy: [{ createdAt: 'desc' }],
  });

  const headers = [
    'Issue Key',
    'Title',
    'Project Key',
    'Project Name',
    'Severity',
    'Priority',
    'Status',
    'Assignee',
    'Resolution Time (Hours)',
    'Reported At',
    'Resolved At',
  ];

  const rows = issues.map((issue) => {
    const resolvedTs = issue.resolvedAt || issue.closedAt;
    const isResolvedStatus =
      issue.status === IssueStatus.RESOLVED || issue.status === IssueStatus.CLOSED;
    let resolutionHours: string | number = '';
    if (resolvedTs && isResolvedStatus) {
      const diffHours = (resolvedTs.getTime() - issue.createdAt.getTime()) / (1000 * 60 * 60);
      if (diffHours >= 0) {
        resolutionHours = Number(diffHours.toFixed(1));
      }
    }

    return [
      issue.issueKey,
      issue.title,
      issue.project.key,
      issue.project.name,
      issue.severity,
      issue.priority,
      issue.status,
      issue.assignee?.name || 'Unassigned',
      resolutionHours,
      issue.createdAt.toISOString(),
      resolvedTs ? resolvedTs.toISOString() : '',
    ];
  });

  return buildCsv(headers, rows);
}
