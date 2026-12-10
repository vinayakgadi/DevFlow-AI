import { z } from 'zod';

export const authorizeGitHubSchema = z.object({
  organizationId: z.string().uuid('Invalid organization ID'),
});

export const githubCallbackSchema = z
  .object({
    state: z.string().min(10, 'Invalid authorization state').optional(),
    organizationId: z.string().uuid('Invalid organization ID').optional(),
    installationId: z.string().min(1).optional(),
    code: z.string().min(1).optional(),
    setupAction: z.string().optional(),
  })
  .refine((d) => Boolean(d.state || (d.installationId && d.organizationId)), {
    message: 'Authorization state (or existing installationId with organizationId) is required',
  });

export const refreshInstallationSchema = z.object({
  organizationId: z.string().uuid('Invalid organization ID'),
});

export const disconnectGitHubSchema = z.object({
  organizationId: z.string().uuid('Invalid organization ID'),
  installationId: z.string().uuid('Invalid installation ID'),
});

export const connectRepositorySchema = z.object({
  organizationId: z.string().uuid('Invalid organization ID'),
  projectId: z.string().uuid('Invalid project ID'),
  installationId: z.string().uuid('Invalid installation ID'),
  owner: z.string().trim().min(1, 'Repository owner is required'),
  name: z.string().trim().min(1, 'Repository name is required'),
  githubRepoId: z.string().trim().min(1).optional(),
});

export const createGitHubLinkSchema = z
  .object({
    repositoryId: z.string().uuid('Invalid repository ID'),
    taskId: z.string().uuid('Invalid task ID').optional(),
    issueId: z.string().uuid('Invalid issue ID').optional(),
    linkType: z.enum(['BRANCH', 'PULL_REQUEST']),
    branchName: z.string().trim().min(1).max(255).optional(),
    pullRequestId: z.string().uuid('Invalid pull request ID').optional(),
  })
  .refine((d) => Boolean(d.taskId) !== Boolean(d.issueId), {
    message: 'Specify exactly one of taskId or issueId',
  })
  .refine(
    (d) => (d.linkType === 'BRANCH' ? Boolean(d.branchName) : Boolean(d.pullRequestId)),
    {
      message: 'BRANCH link requires branchName; PULL_REQUEST link requires pullRequestId',
    }
  );
