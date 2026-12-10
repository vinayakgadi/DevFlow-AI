import crypto from 'crypto';
import {
  GitHubInstallationStatus,
  GitHubLinkType,
  GitHubPRStatus,
  NotificationType,
  OrgRole,
  Prisma,
} from '@prisma/client';
import { prisma } from '../config/database';
import { env } from '../config/env';
import { AppError } from '../middlewares/errorHandler';
import {
  decryptSecret,
  encryptSecret,
  signOAuthState,
  verifyOAuthState,
} from '../utils/crypto';
import { logActivity } from './activity.service';
import { dispatchNotificationsBulk } from './notification.service';
import {
  getGitHubClient,
  getGitHubConfigurationStatus,
  GitHubApiAuthError,
} from './githubClient.service';

const PUBLIC_INSTALLATION_SELECT = {
  id: true,
  organizationId: true,
  connectedById: true,
  installationExternalId: true,
  accountLogin: true,
  accountType: true,
  accountAvatarUrl: true,
  accountHtmlUrl: true,
  permissions: true,
  status: true,
  lastSyncedAt: true,
  createdAt: true,
  updatedAt: true,
  connectedBy: {
    select: { id: true, name: true, email: true },
  },
} satisfies Prisma.GitHubInstallationSelect;

// ==========================================
// AUTHORIZATION HELPERS
// ==========================================

async function verifyOrgMembership(userId: string, organizationId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, isSuperAdmin: true },
  });
  if (!user) throw new AppError('Authentication invalid', 401);
  if (user.isSuperAdmin) {
    return { organizationId, role: OrgRole.SUPER_ADMIN };
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: { userId, organizationId },
    },
  });
  if (!membership) {
    throw new AppError('Forbidden: You are not a member of this organization', 403);
  }
  return { organizationId, role: membership.role };
}

async function verifyOrgOrProjectAdmin(
  userId: string,
  organizationId: string,
  projectId?: string
) {
  const membership = await verifyOrgMembership(userId, organizationId);
  const privilegedRoles: OrgRole[] = [
    OrgRole.SUPER_ADMIN,
    OrgRole.PROJECT_MANAGER,
    OrgRole.TEAM_LEAD,
  ];
  if (privilegedRoles.includes(membership.role)) {
    return membership;
  }

  if (projectId) {
    const project = await prisma.project.findFirst({
      where: { id: projectId, organizationId },
      select: { projectManagerId: true },
    });
    if (project && project.projectManagerId === userId) {
      return membership;
    }
  }

  throw new AppError(
    'Forbidden: Only organization administrators, Project Managers, or Team Leads can manage GitHub connections.',
    403
  );
}

async function verifyProjectAccess(userId: string, projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, organizationId: true, projectManagerId: true, name: true, key: true },
  });
  if (!project) {
    throw new AppError('Project not found', 404);
  }
  const membership = await verifyOrgMembership(userId, project.organizationId);
  return { project, membership };
}

async function getAuthorizedRepository(userId: string, repositoryId: string) {
  const repo = await prisma.gitHubRepository.findUnique({
    where: { id: repositoryId },
    include: {
      installation: true,
      project: { select: { id: true, name: true, key: true, organizationId: true } },
    },
  });
  if (!repo) {
    throw new AppError('Connected GitHub repository not found', 404);
  }
  const membership = await verifyOrgMembership(userId, repo.organizationId);
  return { repo, membership };
}

// ==========================================
// INSTALLATION TOKEN MANAGEMENT
// ==========================================

async function markInstallationInvalid(
  installationId: string,
  status: GitHubInstallationStatus
) {
  await prisma.gitHubInstallation.update({
    where: { id: installationId },
    data: {
      status,
      encryptedAccessToken: null,
      tokenExpiresAt: null,
    },
  });
}

async function getValidInstallationToken(installationId: string): Promise<string> {
  const installation = await prisma.gitHubInstallation.findUnique({
    where: { id: installationId },
  });

  if (!installation) {
    throw new AppError('GitHub installation not found', 404);
  }

  if (installation.status !== GitHubInstallationStatus.ACTIVE) {
    throw new AppError(
      `GitHub connection is ${installation.status.toLowerCase()}. Please reconnect GitHub to continue.`,
      401
    );
  }

  const nowPlusBuffer = new Date(Date.now() + 60 * 1000);
  if (
    installation.encryptedAccessToken &&
    (!installation.tokenExpiresAt || installation.tokenExpiresAt > nowPlusBuffer)
  ) {
    try {
      return decryptSecret(installation.encryptedAccessToken);
    } catch {
      await markInstallationInvalid(installation.id, GitHubInstallationStatus.EXPIRED);
      throw new AppError('Stored GitHub access token could not be decrypted. Please reconnect GitHub.', 401);
    }
  }

  // OAuth tokens without refresh support cannot mint new installation tokens
  if (installation.installationExternalId.startsWith('oauth:')) {
    await markInstallationInvalid(installation.id, GitHubInstallationStatus.EXPIRED);
    throw new AppError('GitHub OAuth token has expired. Please reconnect GitHub.', 401);
  }

  try {
    const client = getGitHubClient();
    const tokenRes = await client.createInstallationAccessToken(installation.installationExternalId);
    await prisma.gitHubInstallation.update({
      where: { id: installation.id },
      data: {
        encryptedAccessToken: encryptSecret(tokenRes.token),
        tokenExpiresAt: tokenRes.expiresAt,
      },
    });
    return tokenRes.token;
  } catch (err: any) {
    if (err instanceof GitHubApiAuthError) {
      await markInstallationInvalid(
        installation.id,
        err.reason === 'EXPIRED'
          ? GitHubInstallationStatus.EXPIRED
          : GitHubInstallationStatus.REVOKED
      );
    }
    throw err;
  }
}

async function withInstallationToken<T>(
  installationId: string,
  fn: (accessToken: string) => Promise<T>
): Promise<T> {
  const token = await getValidInstallationToken(installationId);
  try {
    return await fn(token);
  } catch (err: any) {
    if (err instanceof GitHubApiAuthError) {
      await markInstallationInvalid(
        installationId,
        err.reason === 'EXPIRED'
          ? GitHubInstallationStatus.EXPIRED
          : GitHubInstallationStatus.REVOKED
      );
    }
    throw err;
  }
}

// ==========================================
// ACCOUNT AUTHORIZATION & CONNECTION
// ==========================================

export async function getGitHubStatus(userId: string, organizationId: string) {
  await verifyOrgMembership(userId, organizationId);

  const config = getGitHubConfigurationStatus();
  const installations = await prisma.gitHubInstallation.findMany({
    where: { organizationId },
    select: PUBLIC_INSTALLATION_SELECT,
    orderBy: { createdAt: 'desc' },
  });

  const activeInstallations = installations.filter(
    (inst) => inst.status === GitHubInstallationStatus.ACTIVE
  );

  return {
    config,
    connected: activeInstallations.length > 0,
    installations,
  };
}

export async function initiateGitHubAuth(userId: string, organizationId: string) {
  await verifyOrgOrProjectAdmin(userId, organizationId);

  const config = getGitHubConfigurationStatus();
  const state = signOAuthState({
    userId,
    organizationId,
    nonce: crypto.randomBytes(12).toString('hex'),
  });

  if (config.appConfigured && config.appSlug) {
    const authorizeUrl = `https://github.com/apps/${encodeURIComponent(
      config.appSlug
    )}/installations/new?state=${encodeURIComponent(state)}`;
    return {
      mode: 'github_app' as const,
      authorizeUrl,
      state,
    };
  }

  if (config.oauthConfigured && env.GITHUB_CLIENT_ID) {
    const redirectUri = `${env.CLIENT_ORIGIN.replace(/\/+$/, '')}/github/callback`;
    const params = new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      redirect_uri: redirectUri,
      scope: 'repo read:user',
      state,
    });
    return {
      mode: 'oauth' as const,
      authorizeUrl: `https://github.com/login/oauth/authorize?${params.toString()}`,
      state,
    };
  }

  const details =
    config.diagnostics && config.diagnostics.length > 0
      ? ` ${config.diagnostics.join(' ')}`
      : ' Configure GITHUB_APP_ID, GITHUB_APP_SLUG, and GITHUB_APP_PRIVATE_KEY (or OAuth credentials) in backend/.env.';

  throw new AppError(
    `GitHub App authorization cannot start because backend/.env configuration is incomplete.${details}`,
    503
  );
}

async function upsertGitHubInstallationSafely(params: {
  organizationId: string;
  installationExternalId: string;
  connectedById: string;
  accountLogin: string;
  accountType: string;
  accountAvatarUrl: string | null;
  accountHtmlUrl: string | null;
  permissions?: Prisma.InputJsonValue | typeof Prisma.JsonNull;
  newEncryptedToken: string;
  tokenExpiresAt: Date | null;
}) {
  const organizationId = params.organizationId.trim();
  const installationExternalId = params.installationExternalId.trim();
  const selector = {
    organizationId_installationExternalId: {
      organizationId,
      installationExternalId,
    },
  };

  const buildUpdateData = (existing?: {
    encryptedAccessToken: string | null;
    tokenExpiresAt: Date | null;
  }): Prisma.GitHubInstallationUncheckedUpdateInput => {
    // Keep newly minted encrypted token, or preserve valid existing encrypted token if missing
    const shouldPreserveExistingToken =
      !params.newEncryptedToken &&
      Boolean(existing?.encryptedAccessToken) &&
      (!existing?.tokenExpiresAt || existing.tokenExpiresAt > new Date());

    return {
      connectedById: params.connectedById,
      accountLogin: params.accountLogin,
      accountType: params.accountType,
      accountAvatarUrl: params.accountAvatarUrl,
      accountHtmlUrl: params.accountHtmlUrl,
      ...(params.permissions !== undefined ? { permissions: params.permissions } : {}),
      encryptedAccessToken: shouldPreserveExistingToken
        ? existing!.encryptedAccessToken
        : params.newEncryptedToken,
      tokenExpiresAt: shouldPreserveExistingToken
        ? existing!.tokenExpiresAt
        : params.tokenExpiresAt,
      status: GitHubInstallationStatus.ACTIVE,
      lastSyncedAt: new Date(),
    };
  };

  const existing = await prisma.gitHubInstallation.findUnique({
    where: selector,
    select: {
      id: true,
      encryptedAccessToken: true,
      tokenExpiresAt: true,
    },
  });

  if (existing) {
    return prisma.gitHubInstallation.update({
      where: selector,
      data: buildUpdateData(existing),
      select: PUBLIC_INSTALLATION_SELECT,
    });
  }

  try {
    return await prisma.gitHubInstallation.upsert({
      where: selector,
      update: buildUpdateData(),
      create: {
        organizationId,
        connectedById: params.connectedById,
        installationExternalId,
        accountLogin: params.accountLogin,
        accountType: params.accountType,
        accountAvatarUrl: params.accountAvatarUrl,
        accountHtmlUrl: params.accountHtmlUrl,
        ...(params.permissions !== undefined ? { permissions: params.permissions } : {}),
        encryptedAccessToken: params.newEncryptedToken,
        tokenExpiresAt: params.tokenExpiresAt,
        status: GitHubInstallationStatus.ACTIVE,
        lastSyncedAt: new Date(),
      },
      select: PUBLIC_INSTALLATION_SELECT,
    });
  } catch (err: any) {
    // Handle concurrent identical callbacks gracefully without failing on P2002
    if (err?.code === 'P2002') {
      const concurrentExisting = await prisma.gitHubInstallation.findUnique({
        where: selector,
        select: {
          id: true,
          encryptedAccessToken: true,
          tokenExpiresAt: true,
        },
      });
      return prisma.gitHubInstallation.update({
        where: selector,
        data: buildUpdateData(concurrentExisting || undefined),
        select: PUBLIC_INSTALLATION_SELECT,
      });
    }
    throw err;
  }
}

export async function handleGitHubAuthCallback(
  userId: string,
  input: {
    state?: string;
    organizationId?: string;
    installationId?: string;
    code?: string;
    setupAction?: string;
  }
) {
  let normalizedOrgId = '';
  const normalizedInstallationId = input.installationId?.trim();

  if (input.state) {
    let decoded: { userId: string; organizationId: string };
    try {
      decoded = verifyOAuthState<{ userId: string; organizationId: string }>(input.state);
    } catch {
      throw new AppError('Invalid or expired GitHub authorization state.', 400);
    }

    normalizedOrgId = String(decoded.organizationId || '').trim();
    if (!normalizedOrgId || decoded.userId !== userId) {
      throw new AppError('Forbidden: Authorization state does not match authenticated user.', 403);
    }
    await verifyOrgOrProjectAdmin(userId, normalizedOrgId);
  } else {
    // Allow GitHub App setup_action=update / configure redirects without signed state
    // ONLY when refreshing an installation already linked to the active organization.
    if (!input.organizationId || !normalizedInstallationId) {
      throw new AppError('Invalid or expired GitHub authorization state.', 400);
    }
    normalizedOrgId = input.organizationId.trim();
    await verifyOrgOrProjectAdmin(userId, normalizedOrgId);
    const knownInstallation = await prisma.gitHubInstallation.findFirst({
      where: {
        organizationId: normalizedOrgId,
        installationExternalId: normalizedInstallationId,
      },
      select: { id: true },
    });
    if (!knownInstallation) {
      throw new AppError(
        'Missing signed authorization state for new GitHub installation. Click Connect GitHub from DevFlow AI.',
        400
      );
    }
  }

  if (!normalizedInstallationId && !input.code) {
    throw new AppError('GitHub callback did not receive installation_id or authorization code.', 400);
  }

  const client = getGitHubClient();

  if (normalizedInstallationId) {
    const details = await client.getInstallationDetails(normalizedInstallationId);
    if (details.suspended_at) {
      await prisma.gitHubInstallation.updateMany({
        where: {
          organizationId: normalizedOrgId,
          installationExternalId: String(details.id).trim(),
        },
        data: {
          status: GitHubInstallationStatus.REVOKED,
          encryptedAccessToken: null,
          tokenExpiresAt: null,
        },
      });
      throw new AppError('This GitHub App installation is currently suspended on GitHub.', 403);
    }

    const externalId = String(details.id).trim();
    const tokenData = await client.createInstallationAccessToken(externalId);
    const saved = await upsertGitHubInstallationSafely({
      organizationId: normalizedOrgId,
      installationExternalId: externalId,
      connectedById: userId,
      accountLogin: details.account.login,
      accountType: details.account.type,
      accountAvatarUrl: details.account.avatar_url || null,
      accountHtmlUrl: details.account.html_url || null,
      permissions: (details.permissions as Prisma.InputJsonValue) || Prisma.JsonNull,
      newEncryptedToken: encryptSecret(tokenData.token),
      tokenExpiresAt: tokenData.expiresAt,
    });

    await logActivity({
      organizationId: normalizedOrgId,
      userId,
      action: 'GITHUB_CONNECTED',
      details: `Connected GitHub account ${saved.accountLogin} (installation #${saved.installationExternalId})`,
    });

    return saved;
  }

  // OAuth Code Exchange Path
  const oauth = await client.exchangeOAuthCode(input.code!);
  const saved = await upsertGitHubInstallationSafely({
    organizationId: normalizedOrgId,
    installationExternalId: String(oauth.account.externalId).trim(),
    connectedById: userId,
    accountLogin: oauth.account.login,
    accountType: oauth.account.type,
    accountAvatarUrl: oauth.account.avatarUrl || null,
    accountHtmlUrl: oauth.account.htmlUrl || null,
    newEncryptedToken: encryptSecret(oauth.accessToken),
    tokenExpiresAt: oauth.expiresAt || null,
  });

  await logActivity({
    organizationId: normalizedOrgId,
    userId,
    action: 'GITHUB_CONNECTED',
    details: `Connected GitHub OAuth account ${saved.accountLogin}`,
  });

  return saved;
}

export async function disconnectGitHubInstallation(
  userId: string,
  organizationId: string,
  installationId: string
) {
  await verifyOrgOrProjectAdmin(userId, organizationId);

  const existing = await prisma.gitHubInstallation.findFirst({
    where: { id: installationId, organizationId },
  });
  if (!existing) {
    throw new AppError('GitHub installation not found in this organization', 404);
  }

  const updated = await prisma.gitHubInstallation.update({
    where: { id: existing.id },
    data: {
      status: GitHubInstallationStatus.DISCONNECTED,
      encryptedAccessToken: null,
      tokenExpiresAt: null,
    },
    select: PUBLIC_INSTALLATION_SELECT,
  });

  await logActivity({
    organizationId,
    userId,
    action: 'GITHUB_DISCONNECTED',
    details: `Disconnected GitHub account ${existing.accountLogin}`,
  });

  return updated;
}

export async function refreshGitHubInstallation(
  userId: string,
  organizationId: string,
  installationId: string
) {
  await verifyOrgOrProjectAdmin(userId, organizationId);

  const existing = await prisma.gitHubInstallation.findFirst({
    where: { id: installationId, organizationId },
  });
  if (!existing) {
    throw new AppError('GitHub installation not found in this organization', 404);
  }
  if (existing.installationExternalId.startsWith('oauth:')) {
    return prisma.gitHubInstallation.findUniqueOrThrow({
      where: { id: existing.id },
      select: PUBLIC_INSTALLATION_SELECT,
    });
  }

  const client = getGitHubClient();
  const details = await client.getInstallationDetails(existing.installationExternalId);
  if (details.suspended_at) {
    await markInstallationInvalid(existing.id, GitHubInstallationStatus.REVOKED);
    throw new AppError('This GitHub App installation is currently suspended on GitHub.', 403);
  }

  const tokenData = await client.createInstallationAccessToken(existing.installationExternalId);
  return prisma.gitHubInstallation.update({
    where: { id: existing.id },
    data: {
      accountLogin: details.account.login,
      accountType: details.account.type,
      accountAvatarUrl: details.account.avatar_url || null,
      accountHtmlUrl: details.account.html_url || null,
      permissions: (details.permissions as Prisma.InputJsonValue) || Prisma.JsonNull,
      encryptedAccessToken: encryptSecret(tokenData.token),
      tokenExpiresAt: tokenData.expiresAt,
      status: GitHubInstallationStatus.ACTIVE,
      lastSyncedAt: new Date(),
    },
    select: PUBLIC_INSTALLATION_SELECT,
  });
}

// ==========================================
// REPOSITORY MANAGEMENT
// ==========================================

export async function listAvailableRepositories(
  userId: string,
  organizationId: string,
  installationId?: string,
  search?: string
) {
  await verifyOrgMembership(userId, organizationId);

  const installation = installationId
    ? await prisma.gitHubInstallation.findFirst({
        where: { id: installationId, organizationId, status: GitHubInstallationStatus.ACTIVE },
      })
    : await prisma.gitHubInstallation.findFirst({
        where: { organizationId, status: GitHubInstallationStatus.ACTIVE },
        orderBy: { createdAt: 'desc' },
      });

  if (!installation) {
    throw new AppError(
      'No active GitHub connection found for this organization. Connect GitHub first.',
      400
    );
  }

  const repos = await withInstallationToken(installation.id, (token) =>
    getGitHubClient().listInstallationRepositories(token, search)
  );

  const alreadyConnected = await prisma.gitHubRepository.findMany({
    where: { organizationId },
    select: { githubRepoId: true, projectId: true, project: { select: { name: true, key: true } } },
  });

  const connectedByRepoId = new Map(
    alreadyConnected.map((r) => [r.githubRepoId, r])
  );

  return repos.map((repo) => {
    const match = connectedByRepoId.get(repo.id);
    return {
      githubRepoId: repo.id,
      name: repo.name,
      fullName: repo.full_name,
      owner: repo.owner.login,
      description: repo.description || null,
      htmlUrl: repo.html_url,
      defaultBranch: repo.default_branch,
      isPrivate: repo.private,
      visibility: repo.visibility || (repo.private ? 'private' : 'public'),
      alreadyConnected: Boolean(match),
      connectedProject: match?.project || null,
      installationId: installation.id,
    };
  });
}

export async function listConnectedRepositories(
  userId: string,
  organizationId: string,
  projectId?: string
) {
  await verifyOrgMembership(userId, organizationId);

  if (projectId) {
    const proj = await prisma.project.findFirst({
      where: { id: projectId, organizationId },
      select: { id: true },
    });
    if (!proj) throw new AppError('Project not found in this organization', 404);
  }

  return prisma.gitHubRepository.findMany({
    where: {
      organizationId,
      ...(projectId ? { projectId } : {}),
    },
    include: {
      project: { select: { id: true, key: true, name: true } },
      installation: {
        select: { id: true, accountLogin: true, status: true },
      },
      _count: {
        select: { commits: true, pullRequests: true, taskLinks: true },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });
}

async function syncCommitsInternal(repository: {
  id: string;
  installationId: string;
  owner: string;
  name: string;
  defaultBranch: string;
}, branch?: string) {
  const targetBranch = branch || repository.defaultBranch;
  const commits = await withInstallationToken(repository.installationId, (token) =>
    getGitHubClient().listCommits(token, repository.owner, repository.name, targetBranch, 30)
  );

  for (const c of commits) {
    await prisma.gitHubCommit.upsert({
      where: {
        repositoryId_sha: {
          repositoryId: repository.id,
          sha: c.sha,
        },
      },
      update: {
        message: c.commit.message,
        authorName: c.commit.author?.name || c.author?.login || 'Unknown',
        authorEmail: c.commit.author?.email || null,
        authorLogin: c.author?.login || null,
        authorAvatarUrl: c.author?.avatar_url || null,
        branch: targetBranch,
        htmlUrl: c.html_url,
        committedAt: c.commit.author?.date ? new Date(c.commit.author.date) : new Date(),
      },
      create: {
        repositoryId: repository.id,
        sha: c.sha,
        message: c.commit.message,
        authorName: c.commit.author?.name || c.author?.login || 'Unknown',
        authorEmail: c.commit.author?.email || null,
        authorLogin: c.author?.login || null,
        authorAvatarUrl: c.author?.avatar_url || null,
        branch: targetBranch,
        htmlUrl: c.html_url,
        committedAt: c.commit.author?.date ? new Date(c.commit.author.date) : new Date(),
      },
    });
  }
}

async function syncPullRequestsInternal(repository: {
  id: string;
  installationId: string;
  owner: string;
  name: string;
}) {
  const prs = await withInstallationToken(repository.installationId, (token) =>
    getGitHubClient().listPullRequests(token, repository.owner, repository.name, 'all', 30)
  );

  for (const pr of prs) {
    const status: GitHubPRStatus = pr.merged_at
      ? GitHubPRStatus.MERGED
      : pr.state === 'closed'
      ? GitHubPRStatus.CLOSED
      : GitHubPRStatus.OPEN;

    await prisma.gitHubPullRequest.upsert({
      where: {
        repositoryId_number: {
          repositoryId: repository.id,
          number: pr.number,
        },
      },
      update: {
        githubPrId: pr.id,
        title: pr.title,
        body: pr.body || null,
        status,
        authorLogin: pr.user?.login || 'unknown',
        authorAvatarUrl: pr.user?.avatar_url || null,
        sourceBranch: pr.head.ref,
        targetBranch: pr.base.ref,
        htmlUrl: pr.html_url,
        draft: pr.draft ?? false,
        mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
        closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
        githubUpdatedAt: pr.updated_at ? new Date(pr.updated_at) : null,
      },
      create: {
        repositoryId: repository.id,
        githubPrId: pr.id,
        number: pr.number,
        title: pr.title,
        body: pr.body || null,
        status,
        authorLogin: pr.user?.login || 'unknown',
        authorAvatarUrl: pr.user?.avatar_url || null,
        sourceBranch: pr.head.ref,
        targetBranch: pr.base.ref,
        htmlUrl: pr.html_url,
        draft: pr.draft ?? false,
        mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
        closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
        githubCreatedAt: new Date(pr.created_at),
        githubUpdatedAt: pr.updated_at ? new Date(pr.updated_at) : null,
      },
    });
  }
}

export async function connectRepository(
  userId: string,
  input: {
    organizationId: string;
    projectId: string;
    installationId: string;
    owner: string;
    name: string;
    githubRepoId?: string;
  }
) {
  await verifyOrgOrProjectAdmin(userId, input.organizationId, input.projectId);

  const project = await prisma.project.findFirst({
    where: { id: input.projectId, organizationId: input.organizationId },
    select: { id: true, name: true, key: true },
  });
  if (!project) {
    throw new AppError('Project not found in this organization', 404);
  }

  const installation = await prisma.gitHubInstallation.findFirst({
    where: {
      id: input.installationId,
      organizationId: input.organizationId,
    },
  });
  if (!installation) {
    throw new AppError('GitHub installation not found for this organization', 404);
  }
  if (installation.status !== GitHubInstallationStatus.ACTIVE) {
    throw new AppError(
      `GitHub installation is ${installation.status.toLowerCase()} (suspended, revoked, or disconnected). Refresh or reconnect GitHub first.`,
      403
    );
  }

  const remoteRepo = await withInstallationToken(installation.id, (token) =>
    getGitHubClient().getRepository(token, input.owner, input.name)
  );

  // Prevent duplicate repository connection within the organization or project
  const existing = await prisma.gitHubRepository.findFirst({
    where: {
      organizationId: input.organizationId,
      githubRepoId: remoteRepo.id,
    },
  });
  if (existing) {
    throw new AppError(
      `Repository '${remoteRepo.full_name}' is already connected in this organization.`,
      409
    );
  }

  const createdRepo = await prisma.gitHubRepository.create({
    data: {
      organizationId: input.organizationId,
      projectId: input.projectId,
      installationId: installation.id,
      githubRepoId: remoteRepo.id,
      name: remoteRepo.name,
      fullName: remoteRepo.full_name,
      owner: remoteRepo.owner.login,
      description: remoteRepo.description || null,
      htmlUrl: remoteRepo.html_url,
      defaultBranch: remoteRepo.default_branch,
      visibility: remoteRepo.visibility || (remoteRepo.private ? 'private' : 'public'),
      isPrivate: remoteRepo.private,
      connectedById: userId,
      lastSyncedAt: new Date(),
    },
    include: {
      project: { select: { id: true, key: true, name: true } },
      installation: { select: { id: true, accountLogin: true, status: true } },
      _count: { select: { commits: true, pullRequests: true, taskLinks: true } },
    },
  });

  // Initial sync of commits and pull requests (best-effort so connection doesn't fail on empty repo)
  try {
    await syncCommitsInternal(createdRepo, createdRepo.defaultBranch);
  } catch (err) {
    console.warn(`Initial commit sync skipped for ${createdRepo.fullName}:`, (err as Error).message);
  }
  try {
    await syncPullRequestsInternal(createdRepo);
  } catch (err) {
    console.warn(`Initial PR sync skipped for ${createdRepo.fullName}:`, (err as Error).message);
  }

  await logActivity({
    organizationId: input.organizationId,
    projectId: input.projectId,
    userId,
    action: 'GITHUB_REPO_CONNECTED',
    details: `Connected GitHub repository ${createdRepo.fullName} to project [${project.key}] ${project.name}`,
  });

  return prisma.gitHubRepository.findUniqueOrThrow({
    where: { id: createdRepo.id },
    include: {
      project: { select: { id: true, key: true, name: true } },
      installation: { select: { id: true, accountLogin: true, status: true } },
      _count: { select: { commits: true, pullRequests: true, taskLinks: true } },
    },
  });
}

export async function disconnectRepository(userId: string, repositoryId: string) {
  const { repo } = await getAuthorizedRepository(userId, repositoryId);
  await verifyOrgOrProjectAdmin(userId, repo.organizationId, repo.projectId);

  await prisma.gitHubRepository.delete({
    where: { id: repo.id },
  });

  await logActivity({
    organizationId: repo.organizationId,
    projectId: repo.projectId,
    userId,
    action: 'GITHUB_REPO_DISCONNECTED',
    details: `Disconnected GitHub repository ${repo.fullName}`,
  });

  return { id: repo.id, fullName: repo.fullName };
}

export async function syncRepository(userId: string, repositoryId: string, branch?: string) {
  const { repo } = await getAuthorizedRepository(userId, repositoryId);
  await syncCommitsInternal(repo, branch || repo.defaultBranch);
  await syncPullRequestsInternal(repo);
  await prisma.gitHubRepository.update({
    where: { id: repo.id },
    data: { lastSyncedAt: new Date() },
  });

  return prisma.gitHubRepository.findUniqueOrThrow({
    where: { id: repo.id },
    include: {
      project: { select: { id: true, key: true, name: true } },
      installation: { select: { id: true, accountLogin: true, status: true } },
      _count: { select: { commits: true, pullRequests: true, taskLinks: true } },
    },
  });
}

// ==========================================
// COMMITS, PULL REQUESTS & BRANCHES
// ==========================================

export async function listRepositoryCommits(
  userId: string,
  repositoryId: string,
  options: { branch?: string; sync?: boolean } = {}
) {
  const { repo } = await getAuthorizedRepository(userId, repositoryId);

  if (options.sync) {
    await syncCommitsInternal(repo, options.branch || repo.defaultBranch);
    await prisma.gitHubRepository.update({
      where: { id: repo.id },
      data: { lastSyncedAt: new Date() },
    });
  }

  return prisma.gitHubCommit.findMany({
    where: {
      repositoryId: repo.id,
      ...(options.branch ? { branch: options.branch } : {}),
    },
    orderBy: { committedAt: 'desc' },
    take: 50,
  });
}

export async function listRepositoryPullRequests(
  userId: string,
  repositoryId: string,
  options: { status?: GitHubPRStatus; sync?: boolean } = {}
) {
  const { repo } = await getAuthorizedRepository(userId, repositoryId);

  if (options.sync) {
    await syncPullRequestsInternal(repo);
    await prisma.gitHubRepository.update({
      where: { id: repo.id },
      data: { lastSyncedAt: new Date() },
    });
  }

  return prisma.gitHubPullRequest.findMany({
    where: {
      repositoryId: repo.id,
      ...(options.status ? { status: options.status } : {}),
    },
    orderBy: { githubCreatedAt: 'desc' },
    take: 50,
  });
}

export async function listRepositoryBranches(userId: string, repositoryId: string) {
  const { repo } = await getAuthorizedRepository(userId, repositoryId);
  return withInstallationToken(repo.installationId, (token) =>
    getGitHubClient().listBranches(token, repo.owner, repo.name)
  );
}

// ==========================================
// TASK & ISSUE GITHUB LINKING
// ==========================================

export async function createGitHubLink(
  userId: string,
  input: {
    repositoryId: string;
    taskId?: string;
    issueId?: string;
    linkType: GitHubLinkType;
    branchName?: string;
    pullRequestId?: string;
  }
) {
  const { repo } = await getAuthorizedRepository(userId, input.repositoryId);

  if (input.taskId) {
    const task = await prisma.task.findUnique({
      where: { id: input.taskId },
      select: { id: true, projectId: true, taskKey: true, project: { select: { organizationId: true } } },
    });
    if (!task) throw new AppError('Task not found', 404);
    if (
      task.project.organizationId !== repo.organizationId ||
      task.projectId !== repo.projectId
    ) {
      throw new AppError(
        'Forbidden: Task does not belong to the project associated with this repository.',
        403
      );
    }
  }

  if (input.issueId) {
    const issue = await prisma.issue.findUnique({
      where: { id: input.issueId },
      select: { id: true, projectId: true, issueKey: true, project: { select: { organizationId: true } } },
    });
    if (!issue) throw new AppError('Issue not found', 404);
    if (
      issue.project.organizationId !== repo.organizationId ||
      issue.projectId !== repo.projectId
    ) {
      throw new AppError(
        'Forbidden: Issue does not belong to the project associated with this repository.',
        403
      );
    }
  }

  let prRecord = null;
  if (input.linkType === GitHubLinkType.PULL_REQUEST && input.pullRequestId) {
    prRecord = await prisma.gitHubPullRequest.findFirst({
      where: { id: input.pullRequestId, repositoryId: repo.id },
    });
    if (!prRecord) {
      throw new AppError('Pull request not found in the selected repository.', 404);
    }
  }

  // Guard against duplicate links
  const duplicate = await prisma.gitHubTaskLink.findFirst({
    where: {
      repositoryId: repo.id,
      ...(input.taskId ? { taskId: input.taskId } : {}),
      ...(input.issueId ? { issueId: input.issueId } : {}),
      linkType: input.linkType,
      ...(input.linkType === GitHubLinkType.BRANCH
        ? { branchName: input.branchName }
        : { pullRequestId: input.pullRequestId }),
    },
  });
  if (duplicate) {
    throw new AppError('This GitHub link already exists on the selected item.', 409);
  }

  const branchUrl =
    input.linkType === GitHubLinkType.BRANCH && input.branchName
      ? `${repo.htmlUrl}/tree/${encodeURIComponent(input.branchName)}`
      : null;

  const created = await prisma.gitHubTaskLink.create({
    data: {
      organizationId: repo.organizationId,
      projectId: repo.projectId,
      repositoryId: repo.id,
      taskId: input.taskId || null,
      issueId: input.issueId || null,
      pullRequestId: prRecord?.id || null,
      linkType: input.linkType,
      branchName: input.linkType === GitHubLinkType.BRANCH ? input.branchName || null : null,
      branchUrl,
      createdById: userId,
    },
    include: {
      repository: { select: { id: true, fullName: true, htmlUrl: true } },
      pullRequest: true,
      task: { select: { id: true, taskKey: true, title: true, status: true } },
      issue: { select: { id: true, issueKey: true, title: true, status: true } },
      createdBy: { select: { id: true, name: true } },
    },
  });

  await logActivity({
    organizationId: repo.organizationId,
    projectId: repo.projectId,
    taskId: input.taskId || null,
    issueId: input.issueId || null,
    userId,
    action: 'GITHUB_LINK_CREATED',
    details:
      input.linkType === GitHubLinkType.PULL_REQUEST && prRecord
        ? `Linked PR #${prRecord.number} (${repo.fullName})`
        : `Linked branch '${input.branchName}' (${repo.fullName})`,
  });

  if (input.taskId && input.linkType === GitHubLinkType.PULL_REQUEST && prRecord) {
    const linkedTask = await prisma.task.findUnique({
      where: { id: input.taskId },
      select: { taskKey: true, title: true, assigneeId: true, creatorId: true },
    });
    if (linkedTask) {
      const recipients = [linkedTask.assigneeId, linkedTask.creatorId].filter(
        (id): id is string => Boolean(id)
      );
      await dispatchNotificationsBulk(recipients, {
        actorUserId: userId,
        organizationId: repo.organizationId,
        type: NotificationType.GITHUB_PR_LINKED,
        title: `PR #${prRecord.number} Linked to ${linkedTask.taskKey}`,
        message: `Pull request "${prRecord.title}" (${repo.fullName}) was linked to task "${linkedTask.title}".`,
        projectId: repo.projectId,
        taskId: input.taskId,
        linkUrl: `/projects/${repo.projectId}`,
        dedupeKeyPrefix: `pr_linked:${input.taskId}:${prRecord.id}`,
      });
    }
  }

  return created;
}

export async function listGitHubLinks(
  userId: string,
  filter: {
    organizationId?: string;
    projectId?: string;
    taskId?: string;
    issueId?: string;
  }
) {
  let organizationId = filter.organizationId;

  if (filter.taskId) {
    const task = await prisma.task.findUnique({
      where: { id: filter.taskId },
      select: { project: { select: { organizationId: true } } },
    });
    if (!task) throw new AppError('Task not found', 404);
    organizationId = task.project.organizationId;
  } else if (filter.issueId) {
    const issue = await prisma.issue.findUnique({
      where: { id: filter.issueId },
      select: { project: { select: { organizationId: true } } },
    });
    if (!issue) throw new AppError('Issue not found', 404);
    organizationId = issue.project.organizationId;
  } else if (filter.projectId) {
    const { project } = await verifyProjectAccess(userId, filter.projectId);
    organizationId = project.organizationId;
  }

  if (!organizationId) {
    throw new AppError('organizationId, projectId, taskId, or issueId is required', 400);
  }

  await verifyOrgMembership(userId, organizationId);

  return prisma.gitHubTaskLink.findMany({
    where: {
      organizationId,
      ...(filter.projectId ? { projectId: filter.projectId } : {}),
      ...(filter.taskId ? { taskId: filter.taskId } : {}),
      ...(filter.issueId ? { issueId: filter.issueId } : {}),
    },
    include: {
      repository: { select: { id: true, fullName: true, htmlUrl: true } },
      pullRequest: true,
      task: { select: { id: true, taskKey: true, title: true, status: true } },
      issue: { select: { id: true, issueKey: true, title: true, status: true } },
      createdBy: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function removeGitHubLink(userId: string, linkId: string) {
  const link = await prisma.gitHubTaskLink.findUnique({
    where: { id: linkId },
    include: {
      repository: { select: { fullName: true } },
      pullRequest: { select: { number: true } },
    },
  });
  if (!link) {
    throw new AppError('GitHub link not found', 404);
  }

  await verifyOrgMembership(userId, link.organizationId);

  await prisma.gitHubTaskLink.delete({ where: { id: link.id } });

  await logActivity({
    organizationId: link.organizationId,
    projectId: link.projectId,
    taskId: link.taskId,
    issueId: link.issueId,
    userId,
    action: 'GITHUB_LINK_REMOVED',
    details: link.pullRequest
      ? `Unlinked PR #${link.pullRequest.number} (${link.repository.fullName})`
      : `Unlinked branch '${link.branchName || ''}' (${link.repository.fullName})`,
  });

  return { id: link.id };
}

// ==========================================
// SECURE WEBHOOK VERIFICATION & PROCESSING
// ==========================================

export function verifyGitHubWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined
): boolean {
  if (!env.GITHUB_WEBHOOK_SECRET) {
    throw new AppError('GitHub webhook secret is not configured on the backend server.', 503);
  }
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }

  const providedHex = signatureHeader.slice('sha256='.length);
  const expectedHex = crypto
    .createHmac('sha256', env.GITHUB_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');

  const providedBuf = Buffer.from(providedHex, 'utf8');
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export async function processGitHubWebhook(params: {
  rawBody: Buffer;
  signatureHeader?: string;
  eventType?: string;
  deliveryId?: string;
  payload: any;
}) {
  if (!verifyGitHubWebhookSignature(params.rawBody, params.signatureHeader)) {
    throw new AppError('Invalid GitHub webhook signature.', 401);
  }

  if (!params.eventType || !params.deliveryId) {
    throw new AppError('Missing X-GitHub-Event or X-GitHub-Delivery header.', 400);
  }

  const existingDelivery = await prisma.gitHubWebhookEvent.findUnique({
    where: { deliveryId: params.deliveryId },
  });
  if (existingDelivery) {
    return {
      processed: false,
      duplicate: true,
      deliveryId: params.deliveryId,
      eventType: params.eventType,
    };
  }

  const payloadHash = crypto.createHash('sha256').update(params.rawBody).digest('hex');
  const action = params.payload?.action ? String(params.payload.action) : null;
  const repoFullName = params.payload?.repository?.full_name
    ? String(params.payload.repository.full_name)
    : null;

  let organizationId: string | null = null;
  let status = 'IGNORED';

  if (params.eventType === 'installation' && params.payload?.installation?.id) {
    const extId = String(params.payload.installation.id);
    if (action === 'deleted' || action === 'suspend') {
      const nextStatus =
        action === 'suspend'
          ? GitHubInstallationStatus.REVOKED
          : GitHubInstallationStatus.DISCONNECTED;
      const matches = await prisma.gitHubInstallation.findMany({
        where: { installationExternalId: extId },
      });
      for (const inst of matches) {
        await markInstallationInvalid(inst.id, nextStatus);
        organizationId = inst.organizationId;
        await logActivity({
          organizationId: inst.organizationId,
          userId: inst.connectedById,
          action: 'GITHUB_WEBHOOK_INSTALLATION',
          details: `GitHub installation #${extId} ${action} via webhook`,
        });
      }
      status = matches.length > 0 ? 'PROCESSED' : 'IGNORED';
    } else if (action === 'unsuspend' || action === 'new_permissions_accepted') {
      const matches = await prisma.gitHubInstallation.findMany({
        where: { installationExternalId: extId },
      });
      const updatedPermissions = params.payload?.installation?.permissions as
        | Prisma.InputJsonValue
        | undefined;
      for (const inst of matches) {
        await prisma.gitHubInstallation.update({
          where: { id: inst.id },
          data: {
            ...(action === 'unsuspend'
              ? {
                  status: GitHubInstallationStatus.ACTIVE,
                  encryptedAccessToken: null,
                  tokenExpiresAt: null,
                }
              : {}),
            ...(updatedPermissions ? { permissions: updatedPermissions } : {}),
            lastSyncedAt: new Date(),
          },
        });
        organizationId = inst.organizationId;
        await logActivity({
          organizationId: inst.organizationId,
          userId: inst.connectedById,
          action: 'GITHUB_WEBHOOK_INSTALLATION',
          details: `GitHub installation #${extId} ${action} via webhook`,
        });
      }
      status = matches.length > 0 ? 'PROCESSED' : 'IGNORED';
    }
  } else if (repoFullName) {
    const connectedRepos = await prisma.gitHubRepository.findMany({
      where: { fullName: repoFullName },
    });

    for (const repo of connectedRepos) {
      organizationId = repo.organizationId;

      if (params.eventType === 'push' && Array.isArray(params.payload?.commits)) {
        const ref = String(params.payload?.ref || '');
        const branch = ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : repo.defaultBranch;

        for (const c of params.payload.commits) {
          if (!c?.id || !c?.message) continue;
          await prisma.gitHubCommit.upsert({
            where: {
              repositoryId_sha: {
                repositoryId: repo.id,
                sha: String(c.id),
              },
            },
            update: {
              message: String(c.message),
              authorName: String(c.author?.name || 'Unknown'),
              authorEmail: c.author?.email ? String(c.author.email) : null,
              authorLogin: c.author?.username ? String(c.author.username) : null,
              branch,
              htmlUrl: String(c.url || `${repo.htmlUrl}/commit/${c.id}`),
              committedAt: c.timestamp ? new Date(c.timestamp) : new Date(),
            },
            create: {
              repositoryId: repo.id,
              sha: String(c.id),
              message: String(c.message),
              authorName: String(c.author?.name || 'Unknown'),
              authorEmail: c.author?.email ? String(c.author.email) : null,
              authorLogin: c.author?.username ? String(c.author.username) : null,
              branch,
              htmlUrl: String(c.url || `${repo.htmlUrl}/commit/${c.id}`),
              committedAt: c.timestamp ? new Date(c.timestamp) : new Date(),
            },
          });
        }

        await prisma.gitHubRepository.update({
          where: { id: repo.id },
          data: { lastSyncedAt: new Date() },
        });

        await logActivity({
          organizationId: repo.organizationId,
          projectId: repo.projectId,
          userId: repo.connectedById,
          action: 'GITHUB_PUSH_EVENT',
          details: `Push to ${repo.fullName} (${branch}): ${params.payload.commits.length} commit(s)`,
        });
        status = 'PROCESSED';
      } else if (params.eventType === 'pull_request' && params.payload?.pull_request) {
        const pr = params.payload.pull_request;
        const prStatus: GitHubPRStatus = pr.merged
          ? GitHubPRStatus.MERGED
          : pr.state === 'closed'
          ? GitHubPRStatus.CLOSED
          : GitHubPRStatus.OPEN;

        await prisma.gitHubPullRequest.upsert({
          where: {
            repositoryId_number: {
              repositoryId: repo.id,
              number: Number(pr.number),
            },
          },
          update: {
            githubPrId: String(pr.id),
            title: String(pr.title),
            body: pr.body ? String(pr.body) : null,
            status: prStatus,
            authorLogin: String(pr.user?.login || 'unknown'),
            authorAvatarUrl: pr.user?.avatar_url ? String(pr.user.avatar_url) : null,
            sourceBranch: String(pr.head?.ref || 'unknown'),
            targetBranch: String(pr.base?.ref || repo.defaultBranch),
            htmlUrl: String(pr.html_url || `${repo.htmlUrl}/pull/${pr.number}`),
            draft: Boolean(pr.draft),
            mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
            closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
            githubUpdatedAt: pr.updated_at ? new Date(pr.updated_at) : new Date(),
          },
          create: {
            repositoryId: repo.id,
            githubPrId: String(pr.id),
            number: Number(pr.number),
            title: String(pr.title),
            body: pr.body ? String(pr.body) : null,
            status: prStatus,
            authorLogin: String(pr.user?.login || 'unknown'),
            authorAvatarUrl: pr.user?.avatar_url ? String(pr.user.avatar_url) : null,
            sourceBranch: String(pr.head?.ref || 'unknown'),
            targetBranch: String(pr.base?.ref || repo.defaultBranch),
            htmlUrl: String(pr.html_url || `${repo.htmlUrl}/pull/${pr.number}`),
            draft: Boolean(pr.draft),
            mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
            closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
            githubCreatedAt: pr.created_at ? new Date(pr.created_at) : new Date(),
            githubUpdatedAt: pr.updated_at ? new Date(pr.updated_at) : null,
          },
        });

        await prisma.gitHubRepository.update({
          where: { id: repo.id },
          data: { lastSyncedAt: new Date() },
        });

        const activityAction =
          prStatus === GitHubPRStatus.MERGED
            ? 'GITHUB_PR_MERGED'
            : action === 'opened'
            ? 'GITHUB_PR_OPENED'
            : action === 'closed'
            ? 'GITHUB_PR_CLOSED'
            : 'GITHUB_PR_UPDATED';

        await logActivity({
          organizationId: repo.organizationId,
          projectId: repo.projectId,
          userId: repo.connectedById,
          action: activityAction,
          details: `PR #${pr.number} (${pr.title}) ${action || prStatus.toLowerCase()} in ${repo.fullName}`,
        });
        status = 'PROCESSED';
      }
    }
  }

  try {
    await prisma.gitHubWebhookEvent.create({
      data: {
        deliveryId: params.deliveryId,
        eventType: params.eventType,
        action,
        repositoryFullName: repoFullName,
        organizationId,
        payloadHash,
        status,
      },
    });
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return {
        processed: false,
        duplicate: true,
        deliveryId: params.deliveryId,
        eventType: params.eventType,
      };
    }
    throw err;
  }

  return {
    processed: status === 'PROCESSED',
    duplicate: false,
    deliveryId: params.deliveryId,
    eventType: params.eventType,
    status,
  };
}
