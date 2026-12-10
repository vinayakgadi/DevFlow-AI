import { z } from 'zod';

export const analyticsFilterSchema = z.object({
  organizationId: z.string().uuid('Invalid organization ID'),
  projectId: z.string().uuid('Invalid project ID').optional(),
  sprintId: z.string().uuid('Invalid sprint ID').optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export type AnalyticsFilterInput = z.infer<typeof analyticsFilterSchema>;
