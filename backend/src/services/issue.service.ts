import { IssueSeverity, IssuePriority, IssueStatus, NotificationType, OrgRole } from '@prisma/client';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logActivity } from './activity.service';
import { dispatchNotification } from './notification.service';
import {
  CreateIssueInput,
  UpdateIssueInput,
  UpdateIssueStatusInput,
  IssueQueryParams,
} from '../validations/issue.validation';

// Lifecycle validation table
const VALID_TRANSITIONS: Record<IssueStatus, IssueStatus[]> = {
  [IssueStatus.OPEN]: [
    IssueStatus.IN_PROGRESS,
    IssueStatus.IN_REVIEW,
    IssueStatus.RESOLVED,
    IssueStatus.CLOSED,
  ],
  [IssueStatus.IN_PROGRESS]: [
    IssueStatus.IN_REVIEW,
    IssueStatus.RESOLVED,
    IssueStatus.OPEN,
  ],
  [IssueStatus.IN_REVIEW]: [
    IssueStatus.RESOLVED,
    IssueStatus.IN_PROGRESS,
    IssueStatus.OPEN,
  ],
  [IssueStatus.RESOLVED]: [
    IssueStatus.CLOSED,
    IssueStatus.REOPENED,
  ],
  [IssueStatus.CLOSED]: [
    IssueStatus.REOPENED,
  ],
  [IssueStatus.REOPENED]: [
    IssueStatus.IN_PROGRESS,
    IssueStatus.IN_REVIEW,
    IssueStatus.RESOLVED,
  ],
};

export async function createIssue(userId: string, input: CreateIssueInput) {
  // 1. Verify project exists & requester has access
  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    select: { id: true, key: true, name: true, organizationId: true },
  });

  if (!project) {
    throw new AppError('Project not found', 404);
  }

  // 2. Verify organization membership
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

  // 3. Verify assignee belongs to organization if provided
  if (input.assigneeId) {
    const assigneeMembership = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId: input.assigneeId,
          organizationId: project.organizationId,
        },
      },
    });

    if (!assigneeMembership) {
      throw new AppError('Assigned developer is not a member of this organization', 400);
    }
  }

  // 4. Generate unique issue identifier within project scope: e.g. "CORE-BUG-1"
  const issue = await prisma.$transaction(async (tx) => {
    const count = await tx.issue.count({
      where: { projectId: input.projectId },
    });
    const issueKey = `${project.key}-BUG-${count + 1}`;

    return tx.issue.create({
      data: {
        issueKey,
        title: input.title,
        description: input.description,
        severity: input.severity,
        priority: input.priority,
        status: IssueStatus.OPEN,
        environment: input.environment,
        browser: input.browser,
        operatingSystem: input.operatingSystem,
        stepsToReproduce: input.stepsToReproduce,
        expectedResult: input.expectedResult,
        actualResult: input.actualResult,
        projectId: input.projectId,
        reporterId: userId,
        assigneeId: input.assigneeId || null,
      },
      include: {
        project: { select: { id: true, key: true, name: true, organizationId: true } },
        reporter: { select: { id: true, name: true, email: true, avatarUrl: true } },
        assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
      },
    });
  });

  // 5. Audit log
  await logActivity({
    organizationId: project.organizationId,
    projectId: project.id,
    issueId: issue.id,
    userId,
    action: 'ISSUE_CREATED',
    details: `Reported bug ${issue.issueKey}: "${issue.title}" [Severity: ${issue.severity}, Priority: ${issue.priority}]`,
  });

  if (issue.assigneeId) {
    await dispatchNotification({
      userId: issue.assigneeId,
      actorUserId: userId,
      organizationId: project.organizationId,
      type: NotificationType.ISSUE_ASSIGNED,
      title: `Bug Assigned: ${issue.issueKey}`,
      message: `You were assigned issue "${issue.title}" (${issue.severity}).`,
      projectId: project.id,
      issueId: issue.id,
      linkUrl: `/issues/${issue.id}`,
    });
  }

  return issue;
}

export async function getIssues(userId: string, query: IssueQueryParams) {
  // Determine accessible organizations
  const userMemberships = await prisma.organizationMember.findMany({
    where: { userId },
    select: { organizationId: true },
  });
  const userOrgIds = userMemberships.map((m) => m.organizationId);

  if (userOrgIds.length === 0) {
    return { issues: [], total: 0, page: query.page, limit: query.limit, totalPages: 0 };
  }

  // If organizationId specified, ensure user has access
  let targetOrgIds = userOrgIds;
  if (query.organizationId) {
    if (!userOrgIds.includes(query.organizationId)) {
      throw new AppError('Forbidden: Access denied to organization', 403);
    }
    targetOrgIds = [query.organizationId];
  }

  // If projectId specified, verify access
  if (query.projectId) {
    const project = await prisma.project.findUnique({
      where: { id: query.projectId },
      select: { organizationId: true },
    });
    if (!project || !targetOrgIds.includes(project.organizationId)) {
      throw new AppError('Forbidden: Access denied to project', 403);
    }
  }

  const whereClause: any = {
    project: {
      organizationId: { in: targetOrgIds },
    },
  };

  if (query.projectId) whereClause.projectId = query.projectId;
  if (query.status) whereClause.status = query.status;
  if (query.severity) whereClause.severity = query.severity;
  if (query.priority) whereClause.priority = query.priority;
  if (query.assigneeId) whereClause.assigneeId = query.assigneeId;
  if (query.reporterId) whereClause.reporterId = query.reporterId;

  if (query.search) {
    const term = query.search.trim();
    whereClause.OR = [
      { title: { contains: term, mode: 'insensitive' } },
      { issueKey: { contains: term, mode: 'insensitive' } },
      { description: { contains: term, mode: 'insensitive' } },
    ];
  }

  const total = await prisma.issue.count({ where: whereClause });
  const skip = (query.page - 1) * query.limit;

  const issues = await prisma.issue.findMany({
    where: whereClause,
    include: {
      project: { select: { id: true, key: true, name: true } },
      reporter: { select: { id: true, name: true, email: true, avatarUrl: true } },
      assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
      _count: { select: { comments: true, attachments: true } },
    },
    orderBy: { [query.sortBy]: query.sortOrder },
    skip,
    take: query.limit,
  });

  const totalPages = Math.ceil(total / query.limit);

  return {
    issues,
    total,
    page: query.page,
    limit: query.limit,
    totalPages,
  };
}

export async function getIssueById(issueId: string, userId: string) {
  const issue = await prisma.issue.findUnique({
    where: { id: issueId },
    include: {
      project: { select: { id: true, key: true, name: true, organizationId: true } },
      reporter: { select: { id: true, name: true, email: true, avatarUrl: true } },
      assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
      comments: {
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
        },
        orderBy: { createdAt: 'asc' },
      },
      attachments: {
        include: {
          uploader: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      activities: {
        include: {
          user: { select: { id: true, name: true, avatarUrl: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!issue) {
    throw new AppError('Issue not found', 404);
  }

  // Tenant access verification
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

  return { ...issue, currentUserOrgRole: membership.role };
}

export async function updateIssue(issueId: string, userId: string, input: UpdateIssueInput) {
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

  // Verify assignee belongs to organization if updating
  if (input.assigneeId) {
    const assigneeMembership = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId: input.assigneeId,
          organizationId: issue.project.organizationId,
        },
      },
    });

    if (!assigneeMembership) {
      throw new AppError('Assigned developer is not a member of this organization', 400);
    }
  }

  const updated = await prisma.issue.update({
    where: { id: issueId },
    data: {
      title: input.title,
      description: input.description,
      severity: input.severity,
      priority: input.priority,
      environment: input.environment,
      browser: input.browser,
      operatingSystem: input.operatingSystem,
      stepsToReproduce: input.stepsToReproduce,
      expectedResult: input.expectedResult,
      actualResult: input.actualResult,
      resolutionDetails: input.resolutionDetails,
      assigneeId: input.assigneeId === null ? null : input.assigneeId || undefined,
    },
    include: {
      project: { select: { id: true, key: true, name: true } },
      reporter: { select: { id: true, name: true, email: true, avatarUrl: true } },
      assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  await logActivity({
    organizationId: issue.project.organizationId,
    projectId: issue.projectId,
    issueId: issue.id,
    userId,
    action: 'ISSUE_UPDATED',
    details: `Updated details for ${issue.issueKey}`,
  });

  if (input.assigneeId && input.assigneeId !== issue.assigneeId) {
    await dispatchNotification({
      userId: input.assigneeId,
      actorUserId: userId,
      organizationId: issue.project.organizationId,
      type: NotificationType.ISSUE_ASSIGNED,
      title: `Bug Assigned: ${issue.issueKey}`,
      message: `You were assigned issue "${updated.title}".`,
      projectId: issue.projectId,
      issueId: issue.id,
      linkUrl: `/issues/${issue.id}`,
    });
  }

  return updated;
}

export async function updateIssueStatus(
  issueId: string,
  userId: string,
  input: UpdateIssueStatusInput
) {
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

  // If already at target status, return
  if (issue.status === input.status) {
    return issue;
  }

  // Validate lifecycle status transition
  const allowedNextStatuses = VALID_TRANSITIONS[issue.status] || [];
  if (!allowedNextStatuses.includes(input.status)) {
    throw new AppError(
      `Invalid status transition: Cannot change status from "${issue.status}" directly to "${input.status}". Allowed transitions: ${allowedNextStatuses.join(', ')}`,
      400
    );
  }

  // Prepare timestamp fields based on new status
  const updateData: any = {
    status: input.status,
  };

  if (input.resolutionDetails !== undefined) {
    updateData.resolutionDetails = input.resolutionDetails;
  }

  if (input.status === IssueStatus.RESOLVED) {
    updateData.resolvedAt = new Date();
  } else if (input.status === IssueStatus.CLOSED) {
    updateData.closedAt = new Date();
  } else if (input.status === IssueStatus.REOPENED) {
    updateData.reopenedAt = new Date();
  }

  const updated = await prisma.issue.update({
    where: { id: issueId },
    data: updateData,
    include: {
      project: { select: { id: true, key: true, name: true } },
      reporter: { select: { id: true, name: true, email: true, avatarUrl: true } },
      assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  await logActivity({
    organizationId: issue.project.organizationId,
    projectId: issue.projectId,
    issueId: issue.id,
    userId,
    action: 'ISSUE_STATUS_CHANGED',
    details: `Changed status from "${issue.status}" to "${input.status}"${
      input.resolutionDetails ? ` (Resolution: ${input.resolutionDetails})` : ''
    }`,
  });

  return updated;
}

export async function updateIssueAssignee(
  issueId: string,
  userId: string,
  assigneeId: string | null
) {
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

  let assigneeName = 'Unassigned';
  if (assigneeId) {
    const targetMember = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId: assigneeId,
          organizationId: issue.project.organizationId,
        },
      },
      include: { user: { select: { name: true } } },
    });

    if (!targetMember) {
      throw new AppError('Target assignee is not a member of this organization', 400);
    }
    assigneeName = targetMember.user.name;
  }

  const updated = await prisma.issue.update({
    where: { id: issueId },
    data: { assigneeId },
    include: {
      assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
  });

  await logActivity({
    organizationId: issue.project.organizationId,
    projectId: issue.projectId,
    issueId: issue.id,
    userId,
    action: 'ISSUE_ASSIGNED',
    details: assigneeId ? `Assigned to ${assigneeName}` : 'Unassigned issue',
  });

  if (assigneeId && assigneeId !== issue.assigneeId) {
    await dispatchNotification({
      userId: assigneeId,
      actorUserId: userId,
      organizationId: issue.project.organizationId,
      type: NotificationType.ISSUE_ASSIGNED,
      title: `Bug Assigned: ${issue.issueKey}`,
      message: `You were assigned issue "${issue.title}".`,
      projectId: issue.projectId,
      issueId: issue.id,
      linkUrl: `/issues/${issue.id}`,
    });
  }

  return updated;
}

export async function deleteIssue(issueId: string, userId: string) {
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
    throw new AppError('Forbidden: Access denied', 403);
  }

  // Only reporter, PM, or Super Admin can delete
  const canDelete =
    issue.reporterId === userId ||
    membership.role === OrgRole.PROJECT_MANAGER ||
    membership.role === OrgRole.SUPER_ADMIN;

  if (!canDelete) {
    throw new AppError('Forbidden: Only the reporter or an administrator can delete this issue', 403);
  }

  await prisma.issue.delete({
    where: { id: issueId },
  });

  await logActivity({
    organizationId: issue.project.organizationId,
    projectId: issue.projectId,
    userId,
    action: 'ISSUE_DELETED',
    details: `Deleted issue ${issue.issueKey}: "${issue.title}"`,
  });

  return { message: 'Issue deleted successfully' };
}

export async function getIssueAnalytics(userId: string, organizationId?: string, projectId?: string) {
  const userMemberships = await prisma.organizationMember.findMany({
    where: { userId },
    select: { organizationId: true },
  });
  const userOrgIds = userMemberships.map((m) => m.organizationId);

  let targetOrgIds = userOrgIds;
  if (organizationId) {
    if (!userOrgIds.includes(organizationId)) {
      throw new AppError('Forbidden: Access denied to organization', 403);
    }
    targetOrgIds = [organizationId];
  }

  const baseWhere: any = {
    project: {
      organizationId: { in: targetOrgIds },
    },
  };

  if (projectId) {
    baseWhere.projectId = projectId;
  }

  const [
    total,
    open,
    inProgress,
    inReview,
    resolved,
    closed,
    reopened,
    critical,
    highPriorityUnresolved,
  ] = await Promise.all([
    prisma.issue.count({ where: baseWhere }),
    prisma.issue.count({ where: { ...baseWhere, status: IssueStatus.OPEN } }),
    prisma.issue.count({ where: { ...baseWhere, status: IssueStatus.IN_PROGRESS } }),
    prisma.issue.count({ where: { ...baseWhere, status: IssueStatus.IN_REVIEW } }),
    prisma.issue.count({ where: { ...baseWhere, status: IssueStatus.RESOLVED } }),
    prisma.issue.count({ where: { ...baseWhere, status: IssueStatus.CLOSED } }),
    prisma.issue.count({ where: { ...baseWhere, status: IssueStatus.REOPENED } }),
    prisma.issue.count({
      where: {
        ...baseWhere,
        severity: IssueSeverity.CRITICAL,
        status: { notIn: [IssueStatus.RESOLVED, IssueStatus.CLOSED] },
      },
    }),
    prisma.issue.count({
      where: {
        ...baseWhere,
        priority: { in: [IssuePriority.URGENT, IssuePriority.HIGH] },
        status: { notIn: [IssueStatus.RESOLVED, IssueStatus.CLOSED] },
      },
    }),
  ]);

  // Breakdown by severity
  const severityBreakdown = await prisma.issue.groupBy({
    by: ['severity'],
    where: baseWhere,
    _count: { id: true },
  });

  // Breakdown by priority
  const priorityBreakdown = await prisma.issue.groupBy({
    by: ['priority'],
    where: baseWhere,
    _count: { id: true },
  });

  return {
    total,
    open,
    inProgress,
    inReview,
    resolved,
    closed,
    reopened,
    critical,
    highPriorityUnresolved,
    byStatus: {
      OPEN: open,
      IN_PROGRESS: inProgress,
      IN_REVIEW: inReview,
      RESOLVED: resolved,
      CLOSED: closed,
      REOPENED: reopened,
    },
    bySeverity: severityBreakdown.reduce(
      (acc, curr) => ({ ...acc, [curr.severity]: curr._count.id }),
      { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 }
    ),
    byPriority: priorityBreakdown.reduce(
      (acc, curr) => ({ ...acc, [curr.priority]: curr._count.id }),
      { URGENT: 0, HIGH: 0, MEDIUM: 0, LOW: 0 }
    ),
  };
}
