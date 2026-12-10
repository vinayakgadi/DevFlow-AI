import { OrgRole } from '@prisma/client';
import { prisma } from '../config/database';
import { env } from '../config/env';
import {
  hashPassword,
  verifyPassword,
  generateRandomToken,
  hashToken,
  generateAccessToken,
} from '../utils/crypto';
import { emailService } from './email.service';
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

export async function register(input: {
  name: string;
  email: string;
  password: string;
  organizationName?: string;
}) {
  const existingUser = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (existingUser) {
    throw new AppError('An account with this email address already exists', 409);
  }

  const passwordHash = await hashPassword(input.password);

  const result = await prisma.$transaction(async (tx) => {
    // 1. Create User (Standard user - never grant isSuperAdmin publicly)
    const user = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        isSuperAdmin: false,
      },
      select: {
        id: true,
        email: true,
        name: true,
        isSuperAdmin: true,
        avatarUrl: true,
        createdAt: true,
      },
    });

    // 2. If organizationName provided during onboarding registration, create first org
    let createdOrg = null;
    if (input.organizationName) {
      const slug = generateSlug(input.organizationName);
      createdOrg = await tx.organization.create({
        data: {
          name: input.organizationName,
          slug,
          members: {
            create: {
              userId: user.id,
              role: OrgRole.PROJECT_MANAGER, // Creator is Project Manager of their organization
            },
          },
        },
        include: {
          members: true,
        },
      });
    }

    // 3. Generate initial session tokens
    const accessToken = generateAccessToken({
      userId: user.id,
      email: user.email,
      isSuperAdmin: user.isSuperAdmin,
    });

    const rawRefreshToken = generateRandomToken(40);
    const refreshTokenHash = hashToken(rawRefreshToken);
    const refreshTokenExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await tx.refreshToken.create({
      data: {
        tokenHash: refreshTokenHash,
        userId: user.id,
        expiresAt: refreshTokenExpiresAt,
      },
    });

    return {
      user: {
        ...user,
        memberships: createdOrg
          ? [
              {
                organizationId: createdOrg.id,
                organizationName: createdOrg.name,
                organizationSlug: createdOrg.slug,
                role: OrgRole.PROJECT_MANAGER,
              },
            ]
          : [],
      },
      organization: createdOrg,
      accessToken,
      refreshToken: rawRefreshToken,
    };
  });

  return result;
}

export async function login(input: { email: string; password: string }) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: {
      memberships: {
        include: {
          organization: {
            select: { id: true, name: true, slug: true },
          },
        },
      },
    },
  });

  // Generic message to avoid email enumeration
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  const isPasswordValid = await verifyPassword(input.password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401);
  }

  const accessToken = generateAccessToken({
    userId: user.id,
    email: user.email,
    isSuperAdmin: user.isSuperAdmin,
  });

  const rawRefreshToken = generateRandomToken(40);
  const refreshTokenHash = hashToken(rawRefreshToken);
  const refreshTokenExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      tokenHash: refreshTokenHash,
      userId: user.id,
      expiresAt: refreshTokenExpiresAt,
    },
  });

  const safeUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    isSuperAdmin: user.isSuperAdmin,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
    memberships: user.memberships.map((m) => ({
      organizationId: m.organizationId,
      organizationName: m.organization.name,
      organizationSlug: m.organization.slug,
      role: m.role,
    })),
  };

  return {
    user: safeUser,
    accessToken,
    refreshToken: rawRefreshToken,
  };
}

export async function rotateRefreshToken(rawRefreshToken: string) {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token required', 401);
  }

  const oldTokenHash = hashToken(rawRefreshToken);

  const existingToken = await prisma.refreshToken.findUnique({
    where: { tokenHash: oldTokenHash },
    include: { user: true },
  });

  // Security: Token Reuse Detection
  // If the token is already revoked or replaced, an attacker might be replaying it!
  // Invalidate all tokens for this user immediately!
  if (!existingToken) {
    throw new AppError('Invalid refresh token session', 401);
  }

  if (existingToken.revokedAt || existingToken.replacedByTokenHash) {
    console.warn(`[SECURITY ALERT] Refresh token reuse detected for user ${existingToken.userId}. Revoking all sessions.`);
    await prisma.refreshToken.updateMany({
      where: { userId: existingToken.userId },
      data: { revokedAt: new Date() },
    });
    throw new AppError('Security violation detected. Please sign in again.', 401);
  }

  if (new Date() > existingToken.expiresAt) {
    throw new AppError('Refresh token expired. Please sign in again.', 401);
  }

  const user = existingToken.user;
  const newRawRefreshToken = generateRandomToken(40);
  const newTokenHash = hashToken(newRawRefreshToken);
  const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const newAccessToken = generateAccessToken({
    userId: user.id,
    email: user.email,
    isSuperAdmin: user.isSuperAdmin,
  });

  // Atomically revoke old token and insert new token
  await prisma.$transaction(async (tx) => {
    await tx.refreshToken.update({
      where: { id: existingToken.id },
      data: {
        revokedAt: new Date(),
        replacedByTokenHash: newTokenHash,
      },
    });

    await tx.refreshToken.create({
      data: {
        tokenHash: newTokenHash,
        userId: user.id,
        expiresAt: newExpiresAt,
      },
    });
  });

  return {
    accessToken: newAccessToken,
    refreshToken: newRawRefreshToken,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      isSuperAdmin: user.isSuperAdmin,
      avatarUrl: user.avatarUrl,
    },
  };
}

export async function logout(rawRefreshToken?: string) {
  if (rawRefreshToken) {
    const tokenHash = hashToken(rawRefreshToken);
    await prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

export async function forgotPassword(email: string) {
  const user = await prisma.user.findUnique({
    where: { email },
  });

  // Always return cleanly to avoid email enumeration
  if (!user) {
    return { message: 'If this email is registered, password reset instructions have been generated.' };
  }

  const rawToken = generateRandomToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  // Invalidate any existing unused reset tokens for this user
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });

  await prisma.passwordResetToken.create({
    data: {
      tokenHash,
      userId: user.id,
      expiresAt,
    },
  });

  const resetUrl = `${env.CLIENT_ORIGIN}/reset-password?token=${rawToken}`;
  await emailService.sendPasswordResetEmail(user.email, resetUrl, user.name);

  return {
    message: 'If this email is registered, password reset instructions have been generated.',
    // In development mode, provide token for easy testing/interviews
    debugToken: env.NODE_ENV === 'development' ? rawToken : undefined,
  };
}

export async function resetPassword(rawToken: string, newPassword: string) {
  const tokenHash = hashToken(rawToken);

  const resetRecord = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!resetRecord || resetRecord.usedAt || new Date() > resetRecord.expiresAt) {
    throw new AppError('Invalid or expired password reset token', 400);
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    // 1. Update password
    await tx.user.update({
      where: { id: resetRecord.userId },
      data: { passwordHash },
    });

    // 2. Mark token as used
    await tx.passwordResetToken.update({
      where: { id: resetRecord.id },
      data: { usedAt: new Date() },
    });

    // 3. Invalidate all active sessions/refresh tokens for security
    await tx.refreshToken.updateMany({
      where: { userId: resetRecord.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });

  return { message: 'Password has been successfully updated. Please log in with your new credentials.' };
}

export async function getMe(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      isSuperAdmin: true,
      avatarUrl: true,
      createdAt: true,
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
    })),
  };
}
