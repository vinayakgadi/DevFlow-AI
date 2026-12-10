import { z } from 'zod';
import { ProjectStatus } from '@prisma/client';

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(100),
  key: z
    .string()
    .trim()
    .min(2, 'Project key must be at least 2 characters')
    .max(10, 'Project key cannot exceed 10 characters')
    .toUpperCase()
    .regex(/^[A-Z0-9]+$/, 'Project key must consist of uppercase letters and numbers only'),
  description: z.string().trim().max(1000).optional().nullable(),
  repositoryUrl: z.string().url('Invalid repository URL').optional().nullable(),
  status: z.nativeEnum(ProjectStatus).optional().default(ProjectStatus.ACTIVE),
  startDate: z.string().datetime({ offset: true }).or(z.string()).optional().nullable(),
  targetDate: z.string().datetime({ offset: true }).or(z.string()).optional().nullable(),
  organizationId: z.string().uuid('Invalid organization ID'),
  projectManagerId: z.string().uuid('Invalid project manager ID').optional(),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  repositoryUrl: z.string().url('Invalid repository URL').optional().nullable(),
  status: z.nativeEnum(ProjectStatus).optional(),
  startDate: z.string().datetime({ offset: true }).or(z.string()).optional().nullable(),
  targetDate: z.string().datetime({ offset: true }).or(z.string()).optional().nullable(),
  projectManagerId: z.string().uuid().optional(),
});

export const addProjectMemberSchema = z.object({
  userId: z.string().uuid('Invalid user ID'),
});
