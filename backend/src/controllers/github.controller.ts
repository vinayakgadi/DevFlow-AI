import { Request, Response, NextFunction } from 'express';
import { GitHubPRStatus } from '@prisma/client';
import { AppError } from '../middlewares/errorHandler';
import {
  authorizeGitHubSchema,
  connectRepositorySchema,
  createGitHubLinkSchema,
  disconnectGitHubSchema,
  githubCallbackSchema,
  refreshInstallationSchema,
} from '../validations/github.validation';
import {
  connectRepository,
  createGitHubLink,
  disconnectGitHubInstallation,
  disconnectRepository,
  getGitHubStatus,
  handleGitHubAuthCallback,
  initiateGitHubAuth,
  listAvailableRepositories,
  listConnectedRepositories,
  listGitHubLinks,
  listRepositoryBranches,
  listRepositoryCommits,
  listRepositoryPullRequests,
  processGitHubWebhook,
  refreshGitHubInstallation,
  removeGitHubLink,
  syncRepository,
} from '../services/github.service';

export async function getGitHubStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const organizationId = req.query.organizationId as string;
    if (!organizationId) {
      throw new AppError('organizationId query parameter is required', 400);
    }
    const status = await getGitHubStatus(req.user!.id, organizationId);
    res.status(200).json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
}

export async function authorizeGitHubHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = authorizeGitHubSchema.parse({
      organizationId: req.body?.organizationId || req.query.organizationId,
    });
    const result = await initiateGitHubAuth(req.user!.id, input.organizationId);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function githubCallbackHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const raw = req.method === 'GET' ? req.query : req.body;
    const input = githubCallbackSchema.parse({
      state: raw.state,
      organizationId: raw.organizationId,
      installationId: raw.installationId || raw.installation_id,
      code: raw.code,
      setupAction: raw.setupAction || raw.setup_action,
    });
    const installation = await handleGitHubAuthCallback(req.user!.id, input);
    res.status(200).json({ success: true, data: { installation } });
  } catch (err) {
    next(err);
  }
}

export async function disconnectGitHubHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = disconnectGitHubSchema.parse(req.body);
    const installation = await disconnectGitHubInstallation(
      req.user!.id,
      input.organizationId,
      input.installationId
    );
    res.status(200).json({ success: true, data: { installation } });
  } catch (err) {
    next(err);
  }
}

export async function refreshInstallationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = refreshInstallationSchema.parse({
      organizationId: req.body?.organizationId || req.query.organizationId,
    });
    const installation = await refreshGitHubInstallation(
      req.user!.id,
      input.organizationId,
      String(req.params.installationId)
    );
    res.status(200).json({ success: true, data: { installation } });
  } catch (err) {
    next(err);
  }
}

export async function listAvailableReposHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const organizationId = req.query.organizationId as string;
    if (!organizationId) {
      throw new AppError('organizationId query parameter is required', 400);
    }
    const installationId = req.query.installationId as string | undefined;
    const search = req.query.search as string | undefined;
    const repositories = await listAvailableRepositories(
      req.user!.id,
      organizationId,
      installationId,
      search
    );
    res.status(200).json({ success: true, data: { repositories } });
  } catch (err) {
    next(err);
  }
}

export async function listConnectedReposHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const organizationId = req.query.organizationId as string;
    if (!organizationId) {
      throw new AppError('organizationId query parameter is required', 400);
    }
    const projectId = req.query.projectId as string | undefined;
    const repositories = await listConnectedRepositories(req.user!.id, organizationId, projectId);
    res.status(200).json({ success: true, data: { repositories } });
  } catch (err) {
    next(err);
  }
}

export async function connectRepoHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = connectRepositorySchema.parse(req.body);
    const repository = await connectRepository(req.user!.id, input);
    res.status(201).json({ success: true, data: { repository } });
  } catch (err) {
    next(err);
  }
}

export async function disconnectRepoHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const removed = await disconnectRepository(req.user!.id, String(req.params.repositoryId));
    res.status(200).json({ success: true, data: { removed } });
  } catch (err) {
    next(err);
  }
}

export async function syncRepoHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const branch = req.body?.branch as string | undefined;
    const repository = await syncRepository(req.user!.id, String(req.params.repositoryId), branch);
    res.status(200).json({ success: true, data: { repository } });
  } catch (err) {
    next(err);
  }
}

export async function listCommitsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const branch = req.query.branch as string | undefined;
    const sync = req.query.sync === 'true';
    const commits = await listRepositoryCommits(req.user!.id, String(req.params.repositoryId), {
      branch,
      sync,
    });
    res.status(200).json({ success: true, data: { commits } });
  } catch (err) {
    next(err);
  }
}

export async function listPullRequestsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawStatus = req.query.status as string | undefined;
    const status =
      rawStatus && ['OPEN', 'MERGED', 'CLOSED'].includes(rawStatus.toUpperCase())
        ? (rawStatus.toUpperCase() as GitHubPRStatus)
        : undefined;
    const sync = req.query.sync === 'true';
    const pullRequests = await listRepositoryPullRequests(
      req.user!.id,
      String(req.params.repositoryId),
      { status, sync }
    );
    res.status(200).json({ success: true, data: { pullRequests } });
  } catch (err) {
    next(err);
  }
}

export async function listBranchesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const branches = await listRepositoryBranches(req.user!.id, String(req.params.repositoryId));
    res.status(200).json({ success: true, data: { branches } });
  } catch (err) {
    next(err);
  }
}

export async function createLinkHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = createGitHubLinkSchema.parse(req.body);
    const link = await createGitHubLink(req.user!.id, input);
    res.status(201).json({ success: true, data: { link } });
  } catch (err) {
    next(err);
  }
}

export async function listLinksHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const links = await listGitHubLinks(req.user!.id, {
      organizationId: req.query.organizationId as string | undefined,
      projectId: req.query.projectId as string | undefined,
      taskId: req.query.taskId as string | undefined,
      issueId: req.query.issueId as string | undefined,
    });
    res.status(200).json({ success: true, data: { links } });
  } catch (err) {
    next(err);
  }
}

export async function removeLinkHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const removed = await removeGitHubLink(req.user!.id, String(req.params.linkId));
    res.status(200).json({ success: true, data: { removed } });
  } catch (err) {
    next(err);
  }
}

export async function githubWebhookHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawBody: Buffer =
      (req as any).rawBody instanceof Buffer
        ? (req as any).rawBody
        : Buffer.from(JSON.stringify(req.body || {}), 'utf8');

    const result = await processGitHubWebhook({
      rawBody,
      signatureHeader: req.header('x-hub-signature-256'),
      eventType: req.header('x-github-event'),
      deliveryId: req.header('x-github-delivery'),
      payload: req.body,
    });

    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
