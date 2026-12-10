import { Request, Response, NextFunction } from 'express';
import { getActivities } from '../services/activity.service';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';

export async function getActivitiesHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const organizationId = req.query.organizationId as string | undefined;
    const projectId = req.query.projectId as string | undefined;
    const taskId = req.query.taskId as string | undefined;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 30;

    let targetOrgId = organizationId;

    if (projectId && !targetOrgId) {
      const project = await prisma.project.findUnique({
        where: { id: projectId },
        select: { organizationId: true },
      });
      if (project) {
        targetOrgId = project.organizationId;
      }
    }

    if (!targetOrgId) {
      const membership = await prisma.organizationMember.findFirst({
        where: { userId },
        select: { organizationId: true },
      });
      targetOrgId = membership?.organizationId;
    }

    if (!targetOrgId) {
      throw new AppError('Organization context required', 400);
    }

    const isMember = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId: targetOrgId,
        },
      },
    });

    if (!isMember) {
      throw new AppError('Forbidden: Access denied', 403);
    }

    const activities = await getActivities({
      organizationId: targetOrgId,
      projectId,
      taskId,
      limit,
    });

    res.status(200).json({
      success: true,
      data: { activities },
    });
  } catch (error) {
    next(error);
  }
}
