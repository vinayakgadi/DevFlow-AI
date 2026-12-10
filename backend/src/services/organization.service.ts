import { OrgRole } from '@prisma/client';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';

function generateSlug(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const randomSuffix = Math.random().toString(36).substring(2, 6);
  return `${base || 'org'}-${randomSuffix}`;
}

export async function createOrganization(
  userId: string,
  input: { name: string; description?: string }
) {
  const slug = generateSlug(input.name);

  const org = await prisma.$transaction(async (tx) => {
    const newOrg = await tx.organization.create({
      data: {
        name: input.name,
        slug,
        description: input.description,
        members: {
          create: {
            userId,
            role: OrgRole.PROJECT_MANAGER, // Creator becomes organization Project Manager / Owner
          },
        },
      },
      include: {
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, avatarUrl: true },
            },
          },
        },
      },
    });

    return newOrg;
  });

  return org;
}

export async function getUserOrganizations(userId: string) {
  const memberships = await prisma.organizationMember.findMany({
    where: { userId },
    include: {
      organization: {
        include: {
          _count: {
            select: { members: true, projects: true },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return memberships.map((m) => ({
    id: m.organization.id,
    name: m.organization.name,
    slug: m.organization.slug,
    description: m.organization.description,
    role: m.role,
    joinedAt: m.createdAt,
    memberCount: m.organization._count.members,
    projectCount: m.organization._count.projects,
  }));
}

export async function getOrganizationById(organizationId: string, userId: string, isSuperAdmin = false) {
  // If not super admin, verify user is an active member
  if (!isSuperAdmin) {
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
  }

  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: {
      members: {
        include: {
          user: {
            select: { id: true, name: true, email: true, avatarUrl: true },
          },
        },
      },
      projects: {
        select: { id: true, name: true, status: true, updatedAt: true },
      },
      _count: {
        select: { members: true, projects: true },
      },
    },
  });

  if (!organization) {
    throw new AppError('Organization not found', 404);
  }

  return organization;
}

export async function addOrganizationMember(
  organizationId: string,
  userIdToAdd: string,
  role: OrgRole = OrgRole.DEVELOPER,
  requesterId: string
) {
  const requesterMembership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId: requesterId,
        organizationId,
      },
    },
  });

  if (!requesterMembership || (requesterMembership.role !== OrgRole.PROJECT_MANAGER && requesterMembership.role !== OrgRole.SUPER_ADMIN)) {
    throw new AppError('Forbidden: Only organization managers or admins can add members', 403);
  }

  const member = await prisma.organizationMember.upsert({
    where: {
      userId_organizationId: {
        userId: userIdToAdd,
        organizationId,
      },
    },
    update: { role },
    create: {
      organizationId,
      userId: userIdToAdd,
      role,
    },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
  });

  return member;
}
