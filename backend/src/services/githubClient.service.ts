import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env';
import { AppError } from '../middlewares/errorHandler';

// ==========================================
// EXTERNAL GITHUB API RESPONSE ZOD SCHEMAS
// ==========================================

export const githubInstallationAccountSchema = z.object({
  login: z.string().min(1),
  type: z.string().default('User'),
  avatar_url: z.string().optional().nullable(),
  html_url: z.string().optional().nullable(),
});

export const githubInstallationSchema = z.object({
  id: z.union([z.number(), z.string()]).transform((v) => String(v)),
  account: githubInstallationAccountSchema,
  permissions: z.record(z.string()).optional(),
  suspended_at: z.string().nullable().optional(),
});

export const githubInstallationTokenSchema = z.object({
  token: z.string().min(1),
  expires_at: z.string().min(1),
});

export const githubRepositorySchema = z.object({
  id: z.union([z.number(), z.string()]).transform((v) => String(v)),
  name: z.string().min(1),
  full_name: z.string().min(1),
  owner: z.object({
    login: z.string().min(1),
    avatar_url: z.string().optional().nullable(),
  }),
  description: z.string().nullable().optional(),
  html_url: z.string().url(),
  default_branch: z.string().default('main'),
  private: z.boolean().default(true),
  visibility: z.string().optional(),
});

export const githubCommitSchema = z.object({
  sha: z.string().min(6),
  html_url: z.string().url(),
  commit: z.object({
    message: z.string(),
    author: z
      .object({
        name: z.string().default('Unknown'),
        email: z.string().nullable().optional(),
        date: z.string().optional(),
      })
      .optional(),
  }),
  author: z
    .object({
      login: z.string().optional(),
      avatar_url: z.string().optional().nullable(),
    })
    .nullable()
    .optional(),
});

export const githubPullRequestSchema = z.object({
  id: z.union([z.number(), z.string()]).transform((v) => String(v)),
  number: z.number().int().positive(),
  title: z.string().min(1),
  body: z.string().nullable().optional(),
  state: z.enum(['open', 'closed']),
  draft: z.boolean().optional().default(false),
  html_url: z.string().url(),
  merged_at: z.string().nullable().optional(),
  closed_at: z.string().nullable().optional(),
  created_at: z.string(),
  updated_at: z.string().optional(),
  user: z
    .object({
      login: z.string().default('unknown'),
      avatar_url: z.string().optional().nullable(),
    })
    .nullable()
    .optional(),
  head: z.object({
    ref: z.string().min(1),
  }),
  base: z.object({
    ref: z.string().min(1),
  }),
});

export const githubBranchSchema = z.object({
  name: z.string().min(1),
  protected: z.boolean().optional().default(false),
});

export type GitHubInstallationDTO = z.infer<typeof githubInstallationSchema>;
export type GitHubRepositoryDTO = z.infer<typeof githubRepositorySchema>;
export type GitHubCommitDTO = z.infer<typeof githubCommitSchema>;
export type GitHubPullRequestDTO = z.infer<typeof githubPullRequestSchema>;
export type GitHubBranchDTO = z.infer<typeof githubBranchSchema>;

export class GitHubApiAuthError extends AppError {
  public readonly reason: 'INVALID_CREDENTIALS' | 'REVOKED' | 'EXPIRED';

  constructor(message: string, reason: 'INVALID_CREDENTIALS' | 'REVOKED' | 'EXPIRED') {
    super(message, 401);
    this.reason = reason;
  }
}

export interface GitHubApiClient {
  getInstallationDetails(installationExternalId: string): Promise<GitHubInstallationDTO>;
  createInstallationAccessToken(
    installationExternalId: string
  ): Promise<{ token: string; expiresAt: Date }>;
  exchangeOAuthCode(code: string): Promise<{
    accessToken: string;
    expiresAt?: Date;
    account: { login: string; type: string; avatarUrl?: string | null; htmlUrl?: string | null; externalId: string };
  }>;
  listInstallationRepositories(
    accessToken: string,
    search?: string
  ): Promise<GitHubRepositoryDTO[]>;
  getRepository(
    accessToken: string,
    owner: string,
    repo: string
  ): Promise<GitHubRepositoryDTO>;
  listCommits(
    accessToken: string,
    owner: string,
    repo: string,
    branch?: string,
    perPage?: number
  ): Promise<GitHubCommitDTO[]>;
  listPullRequests(
    accessToken: string,
    owner: string,
    repo: string,
    state?: 'open' | 'closed' | 'all',
    perPage?: number
  ): Promise<GitHubPullRequestDTO[]>;
  listBranches(
    accessToken: string,
    owner: string,
    repo: string
  ): Promise<GitHubBranchDTO[]>;
}

let customClientForTesting: Partial<GitHubApiClient> | null = null;

/**
 * Allows deterministic mocked GitHub API testing without external network calls
 * or real GitHub App private keys.
 */
export function setGitHubApiClientForTesting(client: Partial<GitHubApiClient> | null): void {
  customClientForTesting = client;
}

function isPlaceholderValue(value: string | undefined): boolean {
  const trimmed = (value || '').trim().replace(/^["']|["']$/g, '').trim();
  if (!trimmed) return true;
  return /^(your_|replace_with_|example|changeme|<)/i.test(trimmed);
}

function resolvePrivateKeyPem(raw: string | undefined): string | null {
  const trimmed = (raw || '').trim().replace(/^["']|["']$/g, '').trim();
  if (!trimmed || isPlaceholderValue(trimmed)) return null;

  if (trimmed.includes('-----BEGIN') && trimmed.includes('PRIVATE KEY-----')) {
    return trimmed.replace(/\\n/g, '\n').trim();
  }

  // Also allow pointing GITHUB_APP_PRIVATE_KEY to a local .pem file path on disk
  const candidatePath = path.isAbsolute(trimmed)
    ? trimmed
    : path.resolve(__dirname, '../..', trimmed);
  if (candidatePath.toLowerCase().endsWith('.pem') && fs.existsSync(candidatePath)) {
    const fileContent = fs.readFileSync(candidatePath, 'utf8').trim();
    if (fileContent.includes('-----BEGIN') && fileContent.includes('PRIVATE KEY-----')) {
      return fileContent;
    }
  }

  return null;
}

export function getGitHubConfigurationStatus() {
  const diagnostics: string[] = [];

  const rawAppId = (env.GITHUB_APP_ID || '').trim();
  const hasAppId = !isPlaceholderValue(rawAppId) && /^\d+$/.test(rawAppId);
  if (!hasAppId) {
    diagnostics.push(
      isPlaceholderValue(rawAppId)
        ? 'GITHUB_APP_ID is missing or still a placeholder in backend/.env (set numeric GitHub App ID).'
        : 'GITHUB_APP_ID must be the numeric ID of your GitHub App.'
    );
  }

  const rawSlug = (env.GITHUB_APP_SLUG || '').trim();
  const hasSlug =
    !isPlaceholderValue(rawSlug) && /^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(rawSlug);
  if (!hasSlug) {
    diagnostics.push(
      'GITHUB_APP_SLUG is missing or still a placeholder in backend/.env (set the URL slug of your GitHub App).'
    );
  }

  const resolvedPem = resolvePrivateKeyPem(env.GITHUB_APP_PRIVATE_KEY);
  const hasPrivateKey = Boolean(resolvedPem);
  if (!hasPrivateKey) {
    diagnostics.push(
      isPlaceholderValue(env.GITHUB_APP_PRIVATE_KEY)
        ? 'GITHUB_APP_PRIVATE_KEY is missing or still a placeholder in backend/.env.'
        : 'GITHUB_APP_PRIVATE_KEY does not contain a valid RSA PEM private key (or valid .pem file path).'
    );
  }

  const hasOAuth =
    !isPlaceholderValue(env.GITHUB_CLIENT_ID) && !isPlaceholderValue(env.GITHUB_CLIENT_SECRET);
  const hasWebhookSecret = !isPlaceholderValue(env.GITHUB_WEBHOOK_SECRET);

  const appConfigured = hasAppId && hasPrivateKey && hasSlug;

  return {
    appConfigured,
    oauthConfigured: hasOAuth,
    webhookConfigured: hasWebhookSecret,
    appSlug: hasSlug ? rawSlug : null,
    diagnostics: appConfigured || hasOAuth ? [] : diagnostics,
  };
}

function scrubGitHubSecrets(text: string): string {
  return (text || '')
    .replace(/gh[pousr]_[A-Za-z0-9_]{10,}/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/token\s+[A-Za-z0-9\-._~+/]+=*/gi, 'token [REDACTED]');
}

function createGitHubAppJwt(): string {
  const rawAppId = (env.GITHUB_APP_ID || '').trim();
  const normalizedKey = resolvePrivateKeyPem(env.GITHUB_APP_PRIVATE_KEY);
  if (isPlaceholderValue(rawAppId) || !/^\d+$/.test(rawAppId) || !normalizedKey) {
    throw new AppError(
      'GitHub App credentials (GITHUB_APP_ID / GITHUB_APP_PRIVATE_KEY) are missing, placeholder, or invalid on the backend server.',
      503
    );
  }

  const now = Math.floor(Date.now() / 1000);
  try {
    return jwt.sign(
      {
        iat: now - 60,
        exp: now + 9 * 60,
        iss: rawAppId,
      },
      normalizedKey,
      { algorithm: 'RS256' }
    );
  } catch {
    throw new AppError(
      'Failed to sign GitHub App JWT. Verify GITHUB_APP_PRIVATE_KEY is a valid RSA private key.',
      503
    );
  }
}

async function githubFetchJson<T>(
  urlPath: string,
  options: {
    method?: 'GET' | 'POST';
    bearerToken: string;
    body?: unknown;
  },
  schema: z.ZodType<T, z.ZodTypeDef, unknown>
): Promise<T> {
  const url = urlPath.startsWith('http') ? urlPath : `${env.GITHUB_API_URL}${urlPath}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(url, {
      method: options.method || 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        Authorization: `Bearer ${options.bearerToken}`,
        'User-Agent': 'DevFlow-AI-Platform',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const rateRemaining = response.headers.get('x-ratelimit-remaining');
    const rateReset = response.headers.get('x-ratelimit-reset');

    if (response.status === 429 || (response.status === 403 && rateRemaining === '0')) {
      const resetHint = rateReset
        ? ` Resets at ${new Date(Number(rateReset) * 1000).toISOString()}.`
        : '';
      throw new AppError(
        `GitHub API rate limit exceeded. Please wait before retrying.${resetHint}`,
        429
      );
    }

    const rawText = await response.text();
    let parsedBody: any = {};
    try {
      parsedBody = rawText ? JSON.parse(rawText) : {};
    } catch {
      parsedBody = { message: rawText };
    }

    if (response.status === 401) {
      throw new GitHubApiAuthError(
        'GitHub authentication failed or access token has expired or been revoked.',
        'REVOKED'
      );
    }

    if (response.status === 403) {
      const msg = String(parsedBody?.message || '').toLowerCase();
      // Only treat explicit installation suspension or token revocation as invalidation.
      // "Resource not accessible by integration" means the token is valid but an optional
      // repository scope (e.g. Contents / Pull requests) is missing on the GitHub App.
      if (msg.includes('suspend') || msg.includes('revoked')) {
        throw new GitHubApiAuthError(
          'GitHub App installation is suspended or access has been revoked on GitHub.',
          'REVOKED'
        );
      }
      if (msg.includes('resource not accessible by integration')) {
        throw new AppError(
          'GitHub App installation lacks the required permission for this resource. Enable Repository Contents and Pull requests (Read-only) permissions on GitHub App settings.',
          403
        );
      }
      throw new AppError(
        'Forbidden by GitHub API. Verify repository permissions on the GitHub App installation.',
        403
      );
    }

    if (response.status === 404) {
      throw new AppError('Requested GitHub resource was not found or access was removed.', 404);
    }

    if (!response.ok) {
      const safeMsg = scrubGitHubSecrets(String(parsedBody?.message || response.statusText));
      throw new AppError(`GitHub API error (${response.status}): ${safeMsg}`, 502);
    }

    const validated = schema.safeParse(parsedBody);
    if (!validated.success) {
      throw new AppError('Received unexpected payload format from GitHub API.', 502);
    }
    return validated.data;
  } catch (err: any) {
    if (err instanceof AppError) throw err;
    if (err?.name === 'AbortError') {
      throw new AppError('GitHub API request timed out. Please try again.', 504);
    }
    throw new AppError(
      `Failed to communicate with GitHub API: ${scrubGitHubSecrets(err?.message || 'Network error')}`,
      503
    );
  } finally {
    clearTimeout(timeout);
  }
}

const realGitHubClient: GitHubApiClient = {
  async getInstallationDetails(installationExternalId: string) {
    const appJwt = createGitHubAppJwt();
    return githubFetchJson(
      `/app/installations/${encodeURIComponent(installationExternalId)}`,
      { bearerToken: appJwt },
      githubInstallationSchema
    );
  },

  async createInstallationAccessToken(installationExternalId: string) {
    const appJwt = createGitHubAppJwt();
    const res = await githubFetchJson(
      `/app/installations/${encodeURIComponent(installationExternalId)}/access_tokens`,
      { method: 'POST', bearerToken: appJwt },
      githubInstallationTokenSchema
    );
    return {
      token: res.token,
      expiresAt: new Date(res.expires_at),
    };
  },

  async exchangeOAuthCode(code: string) {
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
      throw new AppError(
        'GitHub OAuth credentials (GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET) are not configured on the backend server.',
        503
      );
    }

    const res = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'DevFlow-AI-Platform',
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
      }),
    });

    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || data.error || !data.access_token) {
      throw new GitHubApiAuthError(
        'GitHub OAuth authorization failed or code has expired.',
        'INVALID_CREDENTIALS'
      );
    }

    const userSchema = z.object({
      id: z.union([z.number(), z.string()]).transform((v) => String(v)),
      login: z.string().min(1),
      type: z.string().default('User'),
      avatar_url: z.string().optional().nullable(),
      html_url: z.string().optional().nullable(),
    });
    const userInfo = await githubFetchJson('/user', { bearerToken: data.access_token }, userSchema);

    return {
      accessToken: data.access_token,
      expiresAt: data.expires_in ? new Date(Date.now() + Number(data.expires_in) * 1000) : undefined,
      account: {
        externalId: `oauth:${userInfo.id}`,
        login: userInfo.login,
        type: userInfo.type,
        avatarUrl: userInfo.avatar_url,
        htmlUrl: userInfo.html_url,
      },
    };
  },

  async listInstallationRepositories(accessToken: string, search?: string) {
    const perPage = 100;
    const maxPages = 10;
    const schema = z.object({
      total_count: z.number().int().nonnegative().optional(),
      repositories: z.array(githubRepositorySchema),
    });

    const repos: GitHubRepositoryDTO[] = [];
    const seenIds = new Set<string>();
    const appendUnique = (items: GitHubRepositoryDTO[]) => {
      for (const item of items) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          repos.push(item);
        }
      }
    };

    try {
      for (let page = 1; page <= maxPages; page += 1) {
        const data = await githubFetchJson(
          `/installation/repositories?per_page=${perPage}&page=${page}`,
          { bearerToken: accessToken },
          schema
        );
        appendUnique(data.repositories);
        const reachedEnd = data.repositories.length < perPage;
        const reachedTotal =
          typeof data.total_count === 'number' && repos.length >= data.total_count;
        if (reachedEnd || reachedTotal) {
          break;
        }
      }
    } catch (err: any) {
      // Fallback for OAuth user tokens where /installation/repositories returns 403/404
      if (err instanceof AppError && (err.statusCode === 403 || err.statusCode === 404)) {
        for (let page = 1; page <= maxPages; page += 1) {
          const batch = await githubFetchJson(
            `/user/repos?per_page=${perPage}&sort=updated&page=${page}`,
            { bearerToken: accessToken },
            z.array(githubRepositorySchema)
          );
          appendUnique(batch);
          if (batch.length < perPage) {
            break;
          }
        }
      } else {
        throw err;
      }
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      return repos.filter(
        (r) =>
          r.full_name.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          (r.description || '').toLowerCase().includes(q)
      );
    }
    return repos;
  },

  async getRepository(accessToken: string, owner: string, repo: string) {
    return githubFetchJson(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
      { bearerToken: accessToken },
      githubRepositorySchema
    );
  },

  async listCommits(accessToken: string, owner: string, repo: string, branch?: string, perPage = 30) {
    const query = new URLSearchParams({ per_page: String(perPage) });
    if (branch) query.set('sha', branch);
    return githubFetchJson(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?${query.toString()}`,
      { bearerToken: accessToken },
      z.array(githubCommitSchema)
    );
  },

  async listPullRequests(
    accessToken: string,
    owner: string,
    repo: string,
    state: 'open' | 'closed' | 'all' = 'all',
    perPage = 30
  ) {
    const query = new URLSearchParams({
      state,
      sort: 'updated',
      direction: 'desc',
      per_page: String(perPage),
    });
    return githubFetchJson(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?${query.toString()}`,
      { bearerToken: accessToken },
      z.array(githubPullRequestSchema)
    );
  },

  async listBranches(accessToken: string, owner: string, repo: string) {
    const perPage = 100;
    const maxPages = 10;
    const branches: z.infer<typeof githubBranchSchema>[] = [];
    for (let page = 1; page <= maxPages; page += 1) {
      const batch = await githubFetchJson(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=${perPage}&page=${page}`,
        { bearerToken: accessToken },
        z.array(githubBranchSchema)
      );
      branches.push(...batch);
      if (batch.length < perPage) {
        break;
      }
    }
    return branches;
  },
};

export function getGitHubClient(): GitHubApiClient {
  if (!customClientForTesting) {
    return realGitHubClient;
  }
  return {
    ...realGitHubClient,
    ...customClientForTesting,
  };
}
