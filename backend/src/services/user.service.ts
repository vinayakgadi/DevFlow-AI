import { prisma } from '../config/database';
import { hashPassword, verifyPassword } from '../utils/crypto';
import { AppError } from '../middlewares/errorHandler';

export async function getUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      isSuperAdmin: true,
      avatarUrl: true,
      createdAt: true,
      updatedAt: true,
      memberships: {
        include: {
          organization: {
            select: { id: true, name: true, slug: true, description: true },
          },
        },
      },
    },
  });

  if (!user) {
    throw new AppError('User not found', 404);
  }

  return {
    ...user,
    memberships: user.memberships.map((m) => ({
      organizationId: m.organizationId,
      organizationName: m.organization.name,
      organizationSlug: m.organization.slug,
      organizationDescription: m.organization.description,
      role: m.role,
      joinedAt: m.createdAt,
    })),
  };
}

export async function updateUserProfile(
  userId: string,
  input: { name?: string; avatarUrl?: string | null }
) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      name: input.name,
      avatarUrl: input.avatarUrl,
    },
    select: {
      id: true,
      email: true,
      name: true,
      isSuperAdmin: true,
      avatarUrl: true,
      updatedAt: true,
    },
  });

  return user;
}

export async function changePassword(
  userId: string,
  input: { currentPassword: string; newPassword: string }
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new AppError('User not found', 404);
  }

  const isValid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!isValid) {
    throw new AppError('Current password does not match', 400);
  }

  const passwordHash = await hashPassword(input.newPassword);

  await prisma.$transaction(async (tx) => {
    // 1. Update password hash
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    // 2. Invalidate all active refresh tokens/sessions
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });

  return { message: 'Password has been successfully changed.' };
}
