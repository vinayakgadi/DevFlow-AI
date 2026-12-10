import { OrgRole } from '@prisma/client';
import { z } from 'zod';
import { Request, Response, NextFunction } from 'express';
import {
  createOrganization,
  getUserOrganizations,
  getOrganizationById,
  addOrganizationMember,
} from '../services/organization.service';
import { createOrganizationSchema } from '../validations/auth.validation';

export async function createOrgHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validated = createOrganizationSchema.parse(req.body);
    const userId = req.user!.id;

    const organization = await createOrganization(userId, validated);

    res.status(201).json({
      success: true,
      message: 'Organization created successfully',
      data: { organization },
    });
  } catch (error) {
    next(error);
  }
}

export async function getOrgsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const organizations = await getUserOrganizations(userId);

    res.status(200).json({
      success: true,
      data: { organizations },
    });
  } catch (error) {
    next(error);
  }
}

export async function getOrgByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const organizationId = req.params.organizationId as string;
    const userId = req.user!.id;
    const isSuperAdmin = req.user!.isSuperAdmin;

    const organization = await getOrganizationById(organizationId, userId, isSuperAdmin);

    res.status(200).json({
      success: true,
      data: { organization },
    });
  } catch (error) {
    next(error);
  }
}

const addOrgMemberSchema = z.object({
  userId: z.string().uuid('Valid userId is required'),
  role: z.nativeEnum(OrgRole).optional().default(OrgRole.DEVELOPER),
});

export async function addOrgMemberHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const organizationId = req.params.organizationId as string;
    const { userId, role } = addOrgMemberSchema.parse(req.body);
    const requesterId = req.user!.id;

    const member = await addOrganizationMember(organizationId, userId, role, requesterId);

    res.status(201).json({
      success: true,
      message: 'Member added to organization successfully',
      data: { member },
    });
  } catch (error) {
    next(error);
  }
}
