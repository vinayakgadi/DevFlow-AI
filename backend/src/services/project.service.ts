import { NotificationType, ProjectStatus, OrgRole } from '@prisma/client';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logActivity } from './activity.service';
import { dispatchNotification } from './notification.service';

export async function createProject(
  userId: string,
  input: {
    name: string;
    key: string;
    description?: string | null;
    repositoryUrl?: string | null;
    status?: ProjectStatus;
    startDate?: string | null;
    targetDate?: string | null;
    organizationId: string;
    projectManagerId?: string;
  }
) {
  // 1. Verify user belongs to the target organization
  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: input.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: You do not belong to this organization', 403);
  }

  // 2. Ensure project key is unique within this organization
  const existingProjectKey = await prisma.project.findUnique({
    where: {
      organizationId_key: {
        organizationId: input.organizationId,
        key: input.key,
      },
    },
  });

  if (existingProjectKey) {
    throw new AppError(`Project key '${input.key}' already exists in this organization`, 409);
  }

  const managerId = input.projectManagerId || userId;

  // 3. Create project, attach creator as project member, and log activity in transaction
  const project = await prisma.$transaction(async (tx) => {
    const newProj = await tx.project.create({
      data: {
        name: input.name,
        key: input.key,
        description: input.description,
        repositoryUrl: input.repositoryUrl,
        status: input.status || ProjectStatus.ACTIVE,
        startDate: input.startDate ? new Date(input.startDate) : null,
        targetDate: input.targetDate ? new Date(input.targetDate) : null,
        organizationId: input.organizationId,
        projectManagerId: managerId,
        members: {
          create: {
            userId: managerId,
          },
        },
      },
      include: {
        projectManager: {
          select: { id: true, name: true, email: true, avatarUrl: true },
        },
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, avatarUrl: true } },
          },
        },
        _count: {
          select: { tasks: true, sprints: true, members: true },
        },
      },
    });

    return newProj;
  });

  await logActivity({
    organizationId: input.organizationId,
    projectId: project.id,
    userId,
    action: 'PROJECT_CREATED',
    details: `Created project "${project.name}" (${project.key})`,
  });

  return project;
}

export async function getOrganizationProjects(organizationId: string, userId: string) {
  // Verify membership in organization
  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: You are not a member of this organization', 403);
  }

  const projects = await prisma.project.findMany({
    where: { organizationId },
    include: {
      projectManager: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
      members: {
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
        },
      },
      sprints: {
        where: { status: 'ACTIVE' },
        take: 1,
        select: { id: true, name: true, status: true, endDate: true },
      },
      _count: {
        select: { tasks: true, sprints: true, members: true },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  return projects;
}

export async function getProjectById(projectId: string, userId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      organization: {
        select: { id: true, name: true, slug: true },
      },
      projectManager: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
      members: {
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
        },
        orderBy: { joinedAt: 'asc' },
      },
      sprints: {
        orderBy: { createdAt: 'desc' },
      },
      _count: {
        select: { tasks: true, sprints: true, members: true },
      },
    },
  });

  if (!project) {
    throw new AppError('Project not found', 404);
  }

  // Verify user belongs to the project's organization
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

  return { ...project, currentUserOrgRole: membership.role };
}

export async function updateProject(
  projectId: string,
  userId: string,
  input: {
    name?: string;
    description?: string | null;
    repositoryUrl?: string | null;
    status?: ProjectStatus;
    startDate?: string | null;
    targetDate?: string | null;
    projectManagerId?: string;
  }
) {
  const existing = await prisma.project.findUnique({
    where: { id: projectId },
  });

  if (!existing) {
    throw new AppError('Project not found', 404);
  }

  // Verify user is Project Manager or Organization Admin / Project Manager role
  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: existing.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied', 403);
  }

  const isAuthorized =
    existing.projectManagerId === userId ||
    membership.role === OrgRole.PROJECT_MANAGER ||
    membership.role === OrgRole.SUPER_ADMIN;

  if (!isAuthorized) {
    throw new AppError('Forbidden: Only the project manager or an organization admin can modify this project', 403);
  }

  const updated = await prisma.project.update({
    where: { id: projectId },
    data: {
      name: input.name,
      description: input.description,
      repositoryUrl: input.repositoryUrl,
      status: input.status,
      startDate: input.startDate !== undefined ? (input.startDate ? new Date(input.startDate) : null) : undefined,
      targetDate: input.targetDate !== undefined ? (input.targetDate ? new Date(input.targetDate) : null) : undefined,
      projectManagerId: input.projectManagerId,
    },
    include: {
      projectManager: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
      members: {
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
        },
      },
    },
  });

  await logActivity({
    organizationId: existing.organizationId,
    projectId,
    userId,
    action: 'PROJECT_UPDATED',
    details: `Updated project "${updated.name}"`,
  });

  return updated;
}

export async function deleteProject(projectId: string, userId: string) {
  const existing = await prisma.project.findUnique({
    where: { id: projectId },
  });

  if (!existing) {
    throw new AppError('Project not found', 404);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId: existing.organizationId,
      },
    },
  });

  if (!membership) {
    throw new AppError('Forbidden: Access denied', 403);
  }

  const isAuthorized =
    existing.projectManagerId === userId ||
    membership.role === OrgRole.PROJECT_MANAGER ||
    membership.role === OrgRole.SUPER_ADMIN;

  if (!isAuthorized) {
    throw new AppError('Forbidden: Only the project manager or organization admin can delete this project', 403);
  }

  await prisma.project.delete({
    where: { id: projectId },
  });

  await logActivity({
    organizationId: existing.organizationId,
    userId,
    action: 'PROJECT_DELETED',
    details: `Deleted project "${existing.name}" (${existing.key})`,
  });

  return { message: 'Project deleted successfully' };
}

export async function getProjectMembers(projectId: string, userId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { organizationId: true },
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
    throw new AppError('Forbidden: Access denied', 403);
  }

  const members = await prisma.projectMember.findMany({
    where: { projectId },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
    orderBy: { joinedAt: 'asc' },
  });

  return members;
}

export async function addProjectMember(projectId: string, targetUserId: string, requesterId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, organizationId: true, projectManagerId: true },
  });

  if (!project) {
    throw new AppError('Project not found', 404);
  }

  // 1. Verify requester is authorized (PM or Org Lead/Admin)
  const requesterMembership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId: requesterId,
        organizationId: project.organizationId,
      },
    },
  });

  if (!requesterMembership) {
    throw new AppError('Forbidden: Access denied', 403);
  }

  // 2. Verify target user belongs to the same organization
  const targetMembership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId: targetUserId,
        organizationId: project.organizationId,
      },
    },
    include: { user: true },
  });

  if (!targetMembership) {
    throw new AppError('Target user is not a member of this organization', 400);
  }

  // 3. Add to project if not already member
  const member = await prisma.projectMember.upsert({
    where: {
      projectId_userId: {
        projectId,
        userId: targetUserId,
      },
    },
    update: {},
    create: {
      projectId,
      userId: targetUserId,
    },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
  });

  await logActivity({
    organizationId: project.organizationId,
    projectId,
    userId: requesterId,
    action: 'PROJECT_MEMBER_ADDED',
    details: `Added ${targetMembership.user.name} to project members`,
  });

  await dispatchNotification({
    userId: targetUserId,
    actorUserId: requesterId,
    organizationId: project.organizationId,
    type: NotificationType.PROJECT_MEMBER_ADDED,
    title: 'Added to Project',
    message: `You were added to project members.`,
    projectId,
    linkUrl: `/projects/${projectId}`,
    dedupeKey: `proj_member:${projectId}:${targetUserId}`,
  });

  return member;
}

export async function removeProjectMember(projectId: string, targetUserId: string, requesterId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, organizationId: true, projectManagerId: true },
  });

  if (!project) {
    throw new AppError('Project not found', 404);
  }

  if (project.projectManagerId === targetUserId) {
    throw new AppError('Cannot remove the project manager from the project', 400);
  }

  const member = await prisma.projectMember.findUnique({
    where: {
      projectId_userId: {
        projectId,
        userId: targetUserId,
      },
    },
  });

  if (!member) {
    throw new AppError('User is not a member of this project', 404);
  }

  await prisma.projectMember.delete({
    where: {
      projectId_userId: {
        projectId,
        userId: targetUserId,
      },
    },
  });

  await logActivity({
    organizationId: project.organizationId,
    projectId,
    userId: requesterId,
    action: 'PROJECT_MEMBER_REMOVED',
    details: `Removed member from project`,
  });

  return { message: 'Project member removed successfully' };
}
