import { z } from 'zod';
import { OrgRole } from '@prisma/client';

export const createInvitationSchema = z.object({
  email: z
    .string()
    .email('Please enter a valid email address')
    .min(3)
    .max(255)
    .toLowerCase()
    .trim(),
  role: z
    .enum([OrgRole.PROJECT_MANAGER, OrgRole.TEAM_LEAD, OrgRole.DEVELOPER], {
      errorMap: () => ({
        message: 'Role must be PROJECT_MANAGER, TEAM_LEAD, or DEVELOPER',
      }),
    })
    .default(OrgRole.DEVELOPER),
});

export const acceptInvitationSchema = z.object({
  token: z.string().min(10, 'Invitation token is required').trim(),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
