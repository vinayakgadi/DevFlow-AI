import { Request, Response, NextFunction } from 'express';
import { OrgRole } from '@prisma/client';
import { prisma } from '../config/database';
import { verifyAccessToken } from '../utils/crypto';
import { AppError } from './errorHandler';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  isSuperAdmin: boolean;
  avatarUrl?: string | null;
}

export interface OrganizationMembershipInfo {
  organizationId: string;
  role: OrgRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      membership?: OrganizationMembershipInfo;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError('Authentication required. Missing Bearer token.', 401));
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        name: true,
        isSuperAdmin: true,
        avatarUrl: true,
      },
    });

    if (!user) {
      return next(new AppError('User session invalid or account has been removed.', 401));
    }

    req.user = user;
    next();
  } catch (error: any) {
    if (error.name === 'TokenExpiredError') {
      return next(new AppError('Access token has expired', 401));
    }
    return next(new AppError('Invalid or corrupted access token', 401));
  }
}

export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    return next(new AppError('Authentication required', 401));
  }
  if (!req.user.isSuperAdmin) {
    return next(new AppError('Forbidden: Requires platform Super Admin privileges', 403));
  }
  next();
}

export function requireOrgMember(paramKey = 'organizationId') {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }

    const orgId = req.params[paramKey] || req.body[paramKey] || (req.query[paramKey] as string);
    if (!orgId) {
      return next(new AppError(`Organization ID missing in request`, 400));
    }

    // Platform Super Admin bypasses individual org member check
    if (req.user.isSuperAdmin) {
      req.membership = { organizationId: orgId, role: OrgRole.SUPER_ADMIN };
      return next();
    }

    const member = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId: req.user.id,
          organizationId: orgId,
        },
      },
    });

    if (!member) {
      return next(new AppError('Forbidden: You are not a member of this organization', 403));
    }

    req.membership = {
      organizationId: member.organizationId,
      role: member.role,
    };
    next();
  };
}

export function requireOrgRole(allowedRoles: OrgRole[], paramKey = 'organizationId') {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }

    const orgId = req.params[paramKey] || req.body[paramKey] || (req.query[paramKey] as string);
    if (!orgId) {
      return next(new AppError(`Organization ID missing in request`, 400));
    }

    // Platform Super Admin has full authorization
    if (req.user.isSuperAdmin) {
      req.membership = { organizationId: orgId, role: OrgRole.SUPER_ADMIN };
      return next();
    }

    const member = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId: req.user.id,
          organizationId: orgId,
        },
      },
    });

    if (!member) {
      return next(new AppError('Forbidden: You are not a member of this organization', 403));
    }

    if (!allowedRoles.includes(member.role)) {
      return next(
        new AppError(
          `Forbidden: Insufficient privileges. Required role: ${allowedRoles.join(' or ')}`,
          403
        )
      );
    }

    req.membership = {
      organizationId: member.organizationId,
      role: member.role,
    };
    next();
  };
}
