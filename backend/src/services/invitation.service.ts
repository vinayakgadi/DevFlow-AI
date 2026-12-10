import crypto from 'crypto';
import { OrgRole, InvitationStatus, NotificationType } from '@prisma/client';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { env } from '../config/env';
import { emailService } from './email.service';
import { logActivity } from './activity.service';
import { dispatchNotification } from './notification.service';
import { CreateInvitationInput } from '../validations/invitation.validation';

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createInvitation(
  organizationId: string,
  invitedById: string,
  input: CreateInvitationInput
) {
  // 1. Verify requester authorization (Must be PM or Super Admin of the organization)
  const requesterMembership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId: invitedById,
        organizationId,
      },
    },
  });

  if (
    !requesterMembership ||
    (requesterMembership.role !== OrgRole.PROJECT_MANAGER &&
      requesterMembership.role !== OrgRole.SUPER_ADMIN)
  ) {
    throw new AppError(
      'Forbidden: Only organization Project Managers or Administrators can send invitations',
      403
    );
  }

  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, name: true, slug: true },
  });

  if (!organization) {
    throw new AppError('Organization not found', 404);
  }

  const requester = await prisma.user.findUnique({
    where: { id: invitedById },
    select: { id: true, name: true, email: true },
  });

  // 2. Check if user is already an active member of this organization
  const existingUser = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existingUser) {
    const existingMembership = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId: existingUser.id,
          organizationId,
        },
      },
    });

    if (existingMembership) {
      throw new AppError('User is already a member of this organization', 409);
    }
  }

  // 3. Prevent duplicate active pending invitations
  const activeInvitation = await prisma.organizationInvitation.findFirst({
    where: {
      organizationId,
      email: input.email,
      status: InvitationStatus.PENDING,
      expiresAt: { gt: new Date() },
    },
  });

  if (activeInvitation) {
    throw new AppError(
      'An active pending invitation has already been sent to this email address for this organization',
      409
    );
  }

  // 4. Generate cryptographically secure token & hash
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7-day validity

  const invitation = await prisma.organizationInvitation.create({
    data: {
      organizationId,
      email: input.email,
      role: input.role,
      tokenHash,
      expiresAt,
      invitedById,
      status: InvitationStatus.PENDING,
    },
    include: {
      invitedBy: {
        select: { id: true, name: true, email: true },
      },
      organization: {
        select: { id: true, name: true, slug: true },
      },
    },
  });

  const inviteLink = `${env.CLIENT_ORIGIN}/invite/${rawToken}`;

  // 5. Audit log
  await logActivity({
    organizationId,
    userId: invitedById,
    action: 'INVITATION_SENT',
    details: `Invited ${input.email} as ${input.role}`,
  });

  const invitedUser = await prisma.user.findUnique({
    where: { email: input.email.toLowerCase() },
    select: { id: true },
  });
  if (invitedUser) {
    await dispatchNotification({
      userId: invitedUser.id,
      actorUserId: invitedById,
      organizationId,
      type: NotificationType.PROJECT_INVITATION,
      title: `Organization Invitation: ${organization.name}`,
      message: `${requester?.name || 'An administrator'} invited you to join ${organization.name} as ${input.role.replace('_', ' ')}.`,
      linkUrl: `/invite/${rawToken}`,
      dedupeKey: `invite:${invitation.id}`,
    });
  }

  // 6. Email service dispatch
  const emailResult = await emailService.sendInvitationEmail({
    to: input.email,
    organizationName: organization.name,
    inviterName: requester?.name || 'DevFlow AI Administrator',
    role: input.role,
    inviteLink,
    expiresAt,
  });

  return {
    invitation: {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
      organization: invitation.organization,
      invitedBy: invitation.invitedBy,
    },
    rawToken,
    inviteLink,
    emailResult,
  };
}

export async function getOrganizationInvitations(organizationId: string, userId: string) {
  // 1. Verify requester is member
  const requesterMembership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId,
      },
    },
  });

  if (!requesterMembership) {
    throw new AppError('Forbidden: Access denied to organization', 403);
  }

  // 2. Mark any expired pending invitations
  await prisma.organizationInvitation.updateMany({
    where: {
      organizationId,
      status: InvitationStatus.PENDING,
      expiresAt: { lte: new Date() },
    },
    data: {
      status: InvitationStatus.EXPIRED,
    },
  });

  const invitations = await prisma.organizationInvitation.findMany({
    where: { organizationId },
    include: {
      invitedBy: {
        select: { id: true, name: true, email: true },
      },
      acceptedBy: {
        select: { id: true, name: true, email: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return invitations.map((inv) => ({
    id: inv.id,
    email: inv.email,
    role: inv.role,
    status: inv.status,
    expiresAt: inv.expiresAt,
    acceptedAt: inv.acceptedAt,
    revokedAt: inv.revokedAt,
    createdAt: inv.createdAt,
    invitedBy: inv.invitedBy,
    acceptedBy: inv.acceptedBy,
  }));
}

export async function revokeInvitation(
  organizationId: string,
  invitationId: string,
  userId: string
) {
  // 1. Verify requester is PM or Admin
  const requesterMembership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId,
      },
    },
  });

  if (
    !requesterMembership ||
    (requesterMembership.role !== OrgRole.PROJECT_MANAGER &&
      requesterMembership.role !== OrgRole.SUPER_ADMIN)
  ) {
    throw new AppError('Forbidden: Only organization administrators can revoke invitations', 403);
  }

  const invitation = await prisma.organizationInvitation.findFirst({
    where: {
      id: invitationId,
      organizationId,
    },
  });

  if (!invitation) {
    throw new AppError('Invitation not found', 404);
  }

  if (invitation.status !== InvitationStatus.PENDING) {
    throw new AppError(`Cannot revoke invitation with status "${invitation.status}"`, 400);
  }

  const updated = await prisma.organizationInvitation.update({
    where: { id: invitationId },
    data: {
      status: InvitationStatus.REVOKED,
      revokedAt: new Date(),
    },
  });

  await logActivity({
    organizationId,
    userId,
    action: 'INVITATION_REVOKED',
    details: `Revoked invitation for ${invitation.email}`,
  });

  return { message: 'Invitation revoked successfully', invitation: updated };
}

export async function getInvitationByToken(rawToken: string) {
  const tokenHash = hashToken(rawToken);

  const invitation = await prisma.organizationInvitation.findUnique({
    where: { tokenHash },
    include: {
      organization: {
        select: { id: true, name: true, slug: true, description: true },
      },
      invitedBy: {
        select: { id: true, name: true, email: true },
      },
    },
  });

  if (!invitation) {
    throw new AppError('Invalid or expired invitation token', 404);
  }

  // Check if expired
  if (invitation.status === InvitationStatus.PENDING && invitation.expiresAt <= new Date()) {
    await prisma.organizationInvitation.update({
      where: { id: invitation.id },
      data: { status: InvitationStatus.EXPIRED },
    });
    throw new AppError('This invitation has expired. Please request a new invitation.', 410);
  }

  if (invitation.status === InvitationStatus.ACCEPTED) {
    throw new AppError('This invitation has already been accepted.', 400);
  }

  if (invitation.status === InvitationStatus.REVOKED) {
    throw new AppError('This invitation has been revoked by an administrator.', 400);
  }

  return {
    id: invitation.id,
    email: invitation.email,
    role: invitation.role,
    status: invitation.status,
    expiresAt: invitation.expiresAt,
    organization: invitation.organization,
    invitedBy: invitation.invitedBy,
  };
}

export async function acceptInvitation(rawToken: string, acceptingUserId: string) {
  const tokenHash = hashToken(rawToken);

  const invitation = await prisma.organizationInvitation.findUnique({
    where: { tokenHash },
    include: {
      organization: true,
    },
  });

  if (!invitation) {
    throw new AppError('Invalid invitation token', 404);
  }

  // Status check
  if (invitation.status === InvitationStatus.ACCEPTED) {
    throw new AppError('This invitation has already been accepted', 400);
  }

  if (invitation.status === InvitationStatus.REVOKED) {
    throw new AppError('This invitation has been revoked', 400);
  }

  if (invitation.expiresAt <= new Date()) {
    await prisma.organizationInvitation.update({
      where: { id: invitation.id },
      data: { status: InvitationStatus.EXPIRED },
    });
    throw new AppError('This invitation has expired', 410);
  }

  // Verify accepting user email matches invited email
  const acceptingUser = await prisma.user.findUnique({
    where: { id: acceptingUserId },
  });

  if (!acceptingUser) {
    throw new AppError('User not found', 404);
  }

  if (acceptingUser.email.toLowerCase() !== invitation.email.toLowerCase()) {
    throw new AppError(
      `This invitation was issued to "${invitation.email}". You are signed in as "${acceptingUser.email}". Please sign in with the invited email address to accept.`,
      403
    );
  }

  // Prevent duplicate membership
  const existingMember = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId: acceptingUserId,
        organizationId: invitation.organizationId,
      },
    },
  });

  if (existingMember) {
    // If user is already a member, mark invitation accepted to keep state clean
    await prisma.organizationInvitation.update({
      where: { id: invitation.id },
      data: {
        status: InvitationStatus.ACCEPTED,
        acceptedAt: new Date(),
        acceptedById: acceptingUserId,
      },
    });
    throw new AppError('You are already a member of this organization', 409);
  }

  // Transaction: Create OrganizationMember & Update Invitation
  const result = await prisma.$transaction(async (tx) => {
    const member = await tx.organizationMember.create({
      data: {
        organizationId: invitation.organizationId,
        userId: acceptingUserId,
        role: invitation.role,
      },
      include: {
        organization: true,
        user: {
          select: { id: true, name: true, email: true, avatarUrl: true },
        },
      },
    });

    const updatedInvitation = await tx.organizationInvitation.update({
      where: { id: invitation.id },
      data: {
        status: InvitationStatus.ACCEPTED,
        acceptedAt: new Date(),
        acceptedById: acceptingUserId,
      },
    });

    return { member, invitation: updatedInvitation };
  });

  await logActivity({
    organizationId: invitation.organizationId,
    userId: acceptingUserId,
    action: 'INVITATION_ACCEPTED',
    details: `${acceptingUser.name} (${acceptingUser.email}) joined the organization as ${invitation.role}`,
  });

  return {
    message: `Successfully joined ${invitation.organization.name}`,
    organization: result.member.organization,
    member: result.member,
  };
}
