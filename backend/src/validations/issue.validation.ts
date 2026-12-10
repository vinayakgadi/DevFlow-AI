import { z } from 'zod';
import { IssueSeverity, IssuePriority, IssueStatus } from '@prisma/client';

export const createIssueSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(200).trim(),
  description: z.string().min(5, 'Description must be at least 5 characters').trim(),
  projectId: z.string().uuid('Valid project ID is required'),
  severity: z.nativeEnum(IssueSeverity).default(IssueSeverity.MEDIUM),
  priority: z.nativeEnum(IssuePriority).default(IssuePriority.MEDIUM),
  environment: z.string().max(100).optional().nullable(),
  browser: z.string().max(100).optional().nullable(),
  operatingSystem: z.string().max(100).optional().nullable(),
  stepsToReproduce: z.string().optional().nullable(),
  expectedResult: z.string().optional().nullable(),
  actualResult: z.string().optional().nullable(),
  assigneeId: z.string().uuid().optional().nullable(),
});

export const updateIssueSchema = z.object({
  title: z.string().min(3).max(200).trim().optional(),
  description: z.string().min(5).trim().optional(),
  severity: z.nativeEnum(IssueSeverity).optional(),
  priority: z.nativeEnum(IssuePriority).optional(),
  environment: z.string().max(100).optional().nullable(),
  browser: z.string().max(100).optional().nullable(),
  operatingSystem: z.string().max(100).optional().nullable(),
  stepsToReproduce: z.string().optional().nullable(),
  expectedResult: z.string().optional().nullable(),
  actualResult: z.string().optional().nullable(),
  resolutionDetails: z.string().optional().nullable(),
  assigneeId: z.string().uuid().optional().nullable(),
});

export const updateIssueStatusSchema = z.object({
  status: z.nativeEnum(IssueStatus, {
    errorMap: () => ({
      message: 'Status must be OPEN, IN_PROGRESS, IN_REVIEW, RESOLVED, CLOSED, or REOPENED',
    }),
  }),
  resolutionDetails: z.string().optional().nullable(),
});

export const updateIssueAssigneeSchema = z.object({
  assigneeId: z.string().uuid().optional().nullable(),
});

export const issueQuerySchema = z.object({
  organizationId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  status: z.nativeEnum(IssueStatus).optional(),
  severity: z.nativeEnum(IssueSeverity).optional(),
  priority: z.nativeEnum(IssuePriority).optional(),
  assigneeId: z.string().uuid().optional(),
  reporterId: z.string().uuid().optional(),
  search: z.string().optional(),
  sortBy: z.enum(['createdAt', 'priority', 'severity', 'updatedAt']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createIssueCommentSchema = z.object({
  content: z.string().min(1, 'Comment content cannot be empty').trim(),
  isInvestigationNote: z.boolean().default(false),
});

export const updateIssueCommentSchema = z.object({
  content: z.string().min(1, 'Comment content cannot be empty').trim(),
});

export type CreateIssueInput = z.infer<typeof createIssueSchema>;
export type UpdateIssueInput = z.infer<typeof updateIssueSchema>;
export type UpdateIssueStatusInput = z.infer<typeof updateIssueStatusSchema>;
export type IssueQueryParams = z.infer<typeof issueQuerySchema>;
export type CreateIssueCommentInput = z.infer<typeof createIssueCommentSchema>;
