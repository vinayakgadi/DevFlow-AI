import { z } from 'zod';
import { TaskStatus, TaskPriority } from '@prisma/client';

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(255),
  description: z.string().trim().max(5000).optional().nullable(),
  projectId: z.string().uuid('Invalid project ID'),
  status: z.nativeEnum(TaskStatus).optional().default(TaskStatus.TODO),
  priority: z.nativeEnum(TaskPriority).optional().default(TaskPriority.MEDIUM),
  storyPoints: z.number().int().min(0).max(100).optional().nullable(),
  dueDate: z.string().datetime({ offset: true }).or(z.string()).optional().nullable(),
  assigneeId: z.string().uuid('Invalid assignee ID').optional().nullable(),
  sprintId: z.string().uuid('Invalid sprint ID').optional().nullable(),
  order: z.number().optional().default(0),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().max(5000).optional().nullable(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(TaskPriority).optional(),
  storyPoints: z.number().int().min(0).max(100).optional().nullable(),
  dueDate: z.string().datetime({ offset: true }).or(z.string()).optional().nullable(),
  assigneeId: z.string().uuid().optional().nullable(),
  sprintId: z.string().uuid().optional().nullable(),
  order: z.number().optional(),
});

export const taskQuerySchema = z.object({
  projectId: z.string().uuid().optional(),
  organizationId: z.string().uuid().optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(TaskPriority).optional(),
  assigneeId: z.string().uuid().optional(),
  sprintId: z.string().uuid().optional(),
  search: z.string().trim().optional(),
  sortBy: z.enum(['createdAt', 'dueDate', 'priority', 'order']).optional().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  limit: z.coerce.number().int().min(1).max(500).optional().default(250),
});
