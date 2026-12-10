import { Request, Response, NextFunction } from 'express';
import {
  createTask,
  getTasks,
  getTaskById,
  updateTask,
  deleteTask,
} from '../services/task.service';
import {
  createTaskSchema,
  updateTaskSchema,
  taskQuerySchema,
} from '../validations/task.validation';

export async function createTaskHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = createTaskSchema.parse(req.body);
    const userId = req.user!.id;

    const task = await createTask(userId, validated);

    res.status(201).json({
      success: true,
      message: 'Task created successfully',
      data: { task },
    });
  } catch (error) {
    next(error);
  }
}

export async function getTasksHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const filter = taskQuerySchema.parse(req.query);
    const userId = req.user!.id;

    const tasks = await getTasks(userId, filter);

    res.status(200).json({
      success: true,
      data: { tasks },
    });
  } catch (error) {
    next(error);
  }
}

export async function getTaskByIdHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const taskId = req.params.taskId as string;
    const userId = req.user!.id;

    const task = await getTaskById(taskId, userId);

    res.status(200).json({
      success: true,
      data: { task },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateTaskHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const taskId = req.params.taskId as string;
    const userId = req.user!.id;
    const validated = updateTaskSchema.parse(req.body);

    const task = await updateTask(taskId, userId, validated);

    res.status(200).json({
      success: true,
      message: 'Task updated successfully',
      data: { task },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteTaskHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const taskId = req.params.taskId as string;
    const userId = req.user!.id;

    const result = await deleteTask(taskId, userId);

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
}
