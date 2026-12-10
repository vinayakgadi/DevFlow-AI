import { z } from 'zod';
import { SprintStatus } from '@prisma/client';

export const createSprintSchema = z.object({
  name: z.string().trim().min(2, 'Sprint name must be at least 2 characters').max(100),
  goal: z.string().trim().max(1000).optional().nullable(),
  startDate: z.string().datetime({ offset: true }).or(z.string()).optional().nullable(),
  endDate: z.string().datetime({ offset: true }).or(z.string()).optional().nullable(),
}).refine(
  (data) => {
    if (data.startDate && data.endDate) {
      return new Date(data.startDate) < new Date(data.endDate);
    }
    return true;
  },
  {
    message: 'Sprint start date must be before end date',
    path: ['endDate'],
  }
);

export const updateSprintSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  goal: z.string().trim().max(1000).optional().nullable(),
  status: z.nativeEnum(SprintStatus).optional(),
  startDate: z.string().datetime({ offset: true }).or(z.string()).optional().nullable(),
  endDate: z.string().datetime({ offset: true }).or(z.string()).optional().nullable(),
}).refine(
  (data) => {
    if (data.startDate && data.endDate) {
      return new Date(data.startDate) < new Date(data.endDate);
    }
    return true;
  },
  {
    message: 'Sprint start date must be before end date',
    path: ['endDate'],
  }
);

export const addSprintTasksSchema = z.object({
  taskIds: z.array(z.string().uuid()).min(1, 'At least one task ID is required'),
});
