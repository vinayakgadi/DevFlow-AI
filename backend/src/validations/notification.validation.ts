import { z } from 'zod';

export const listNotificationsQuerySchema = z.object({
  organizationId: z.string().uuid().optional(),
  unreadOnly: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  page: z
    .string()
    .optional()
    .transform((v) => Math.max(1, parseInt(v || '1', 10) || 1)),
  limit: z
    .string()
    .optional()
    .transform((v) => Math.min(50, Math.max(1, parseInt(v || '15', 10) || 15))),
});

export const updateNotificationPreferencesSchema = z.object({
  inAppEnabled: z.boolean().optional(),
  taskAssigned: z.boolean().optional(),
  taskStatusUpdated: z.boolean().optional(),
  taskDueReminder: z.boolean().optional(),
  projectMembership: z.boolean().optional(),
  mentions: z.boolean().optional(),
  issueAssigned: z.boolean().optional(),
  sprintEvents: z.boolean().optional(),
  githubPrLinked: z.boolean().optional(),
});

export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;
