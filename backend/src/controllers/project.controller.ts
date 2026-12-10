import { Request, Response, NextFunction } from 'express';
import {
  createProject,
  getOrganizationProjects,
  getProjectById,
  updateProject,
  deleteProject,
  getProjectMembers,
  addProjectMember,
  removeProjectMember,
} from '../services/project.service';
import {
  createProjectSchema,
  updateProjectSchema,
  addProjectMemberSchema,
} from '../validations/project.validation';
import { AppError } from '../middlewares/errorHandler';

export async function createProjectHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = createProjectSchema.parse(req.body);
    const userId = req.user!.id;

    const project = await createProject(userId, validated);

    res.status(201).json({
      success: true,
      message: 'Project created successfully',
      data: { project },
    });
  } catch (error) {
    next(error);
  }
}

export async function getProjectsHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const organizationId = (req.query.organizationId as string) || (req.headers['x-organization-id'] as string);
    if (!organizationId) {
      throw new AppError('organizationId query parameter or header is required', 400);
    }
    const userId = req.user!.id;

    const projects = await getOrganizationProjects(organizationId, userId);

    res.status(200).json({
      success: true,
      data: { projects },
    });
  } catch (error) {
    next(error);
  }
}

export async function getProjectByIdHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const userId = req.user!.id;

    const project = await getProjectById(projectId, userId);

    res.status(200).json({
      success: true,
      data: { project },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProjectHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const userId = req.user!.id;
    const validated = updateProjectSchema.parse(req.body);

    const project = await updateProject(projectId, userId, validated);

    res.status(200).json({
      success: true,
      message: 'Project updated successfully',
      data: { project },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteProjectHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const userId = req.user!.id;

    const result = await deleteProject(projectId, userId);

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMembersHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const userId = req.user!.id;

    const members = await getProjectMembers(projectId, userId);

    res.status(200).json({
      success: true,
      data: { members },
    });
  } catch (error) {
    next(error);
  }
}

export async function addMemberHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const { userId: targetUserId } = addProjectMemberSchema.parse(req.body);
    const requesterId = req.user!.id;

    const member = await addProjectMember(projectId, targetUserId, requesterId);

    res.status(201).json({
      success: true,
      message: 'Member added to project',
      data: { member },
    });
  } catch (error) {
    next(error);
  }
}

export async function removeMemberHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const targetUserId = req.params.userId as string;
    const requesterId = req.user!.id;

    const result = await removeProjectMember(projectId, targetUserId, requesterId);

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
}
