import { Request, Response, NextFunction } from 'express';
import {
  createSprint,
  getProjectSprints,
  getSprintById,
  updateSprint,
  deleteSprint,
  addTasksToSprint,
  removeTaskFromSprint,
} from '../services/sprint.service';
import {
  createSprintSchema,
  updateSprintSchema,
  addSprintTasksSchema,
} from '../validations/sprint.validation';

export async function createSprintHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const userId = req.user!.id;
    const validated = createSprintSchema.parse(req.body);

    const sprint = await createSprint(projectId, userId, validated);

    res.status(201).json({
      success: true,
      message: 'Sprint created successfully',
      data: { sprint },
    });
  } catch (error) {
    next(error);
  }
}

export async function getProjectSprintsHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const userId = req.user!.id;

    const sprints = await getProjectSprints(projectId, userId);

    res.status(200).json({
      success: true,
      data: { sprints },
    });
  } catch (error) {
    next(error);
  }
}

export async function getSprintByIdHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sprintId = req.params.sprintId as string;
    const userId = req.user!.id;

    const sprint = await getSprintById(sprintId, userId);

    res.status(200).json({
      success: true,
      data: { sprint },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateSprintHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sprintId = req.params.sprintId as string;
    const userId = req.user!.id;
    const validated = updateSprintSchema.parse(req.body);

    const sprint = await updateSprint(sprintId, userId, validated);

    res.status(200).json({
      success: true,
      message: 'Sprint updated successfully',
      data: { sprint },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteSprintHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sprintId = req.params.sprintId as string;
    const userId = req.user!.id;

    const result = await deleteSprint(sprintId, userId);

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
}

export async function addSprintTasksHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sprintId = req.params.sprintId as string;
    const userId = req.user!.id;
    const { taskIds } = addSprintTasksSchema.parse(req.body);

    const result = await addTasksToSprint(sprintId, taskIds, userId);

    res.status(200).json({
      success: true,
      message: result.message,
      data: { count: result.count },
    });
  } catch (error) {
    next(error);
  }
}

export async function removeSprintTaskHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sprintId = req.params.sprintId as string;
    const taskId = req.params.taskId as string;
    const userId = req.user!.id;

    const result = await removeTaskFromSprint(sprintId, taskId, userId);

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
}
