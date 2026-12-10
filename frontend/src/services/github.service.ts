import { apiClient } from './api';

export type GitHubInstallationStatus = 'ACTIVE' | 'DISCONNECTED' | 'REVOKED' | 'EXPIRED';
export type GitHubPRStatus = 'OPEN' | 'MERGED' | 'CLOSED';
export type GitHubLinkType = 'BRANCH' | 'PULL_REQUEST';

export interface GitHubConfigStatus {
  appConfigured: boolean;
  oauthConfigured: boolean;
  webhookConfigured: boolean;
  appSlug: string | null;
  diagnostics?: string[];
}

export interface GitHubInstallation {
  id: string;
  organizationId: string;
  connectedById: string;
  installationExternalId: string;
  accountLogin: string;
  accountType: string;
  accountAvatarUrl?: string | null;
  accountHtmlUrl?: string | null;
  status: GitHubInstallationStatus;
  permissions?: Record<string, string> | null;
  lastSyncedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  connectedBy?: {
    id: string;
    name: string;
    email: string;
  };
}

export interface GitHubStatusResponse {
  config: GitHubConfigStatus;
  connected: boolean;
  installations: GitHubInstallation[];
}

export interface AvailableGitHubRepo {
  githubRepoId: string;
  name: string;
  fullName: string;
  owner: string;
  description?: string | null;
  htmlUrl: string;
  defaultBranch: string;
  isPrivate: boolean;
  visibility: string;
  alreadyConnected: boolean;
  connectedProject?: {
    key: string;
    name: string;
  } | null;
  installationId: string;
}

export interface GitHubRepository {
  id: string;
  organizationId: string;
  projectId: string;
  installationId: string;
  githubRepoId: string;
  name: string;
  fullName: string;
  owner: string;
  description?: string | null;
  htmlUrl: string;
  defaultBranch: string;
  visibility: string;
  isPrivate: boolean;
  lastSyncedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  project?: {
    id: string;
    key: string;
    name: string;
  };
  installation?: {
    id: string;
    accountLogin: string;
    status: GitHubInstallationStatus;
  };
  _count?: {
    commits: number;
    pullRequests: number;
    taskLinks: number;
  };
}

export interface GitHubCommit {
  id: string;
  repositoryId: string;
  sha: string;
  message: string;
  authorName: string;
  authorEmail?: string | null;
  authorLogin?: string | null;
  authorAvatarUrl?: string | null;
  branch?: string | null;
  htmlUrl: string;
  committedAt: string;
}

export interface GitHubPullRequest {
  id: string;
  repositoryId: string;
  githubPrId: string;
  number: number;
  title: string;
  body?: string | null;
  status: GitHubPRStatus;
  authorLogin: string;
  authorAvatarUrl?: string | null;
  sourceBranch: string;
  targetBranch: string;
  htmlUrl: string;
  draft: boolean;
  mergedAt?: string | null;
  closedAt?: string | null;
  githubCreatedAt: string;
  githubUpdatedAt?: string | null;
}

export interface GitHubBranch {
  name: string;
  protected: boolean;
}

export interface GitHubTaskLink {
  id: string;
  organizationId: string;
  projectId: string;
  repositoryId: string;
  taskId?: string | null;
  issueId?: string | null;
  pullRequestId?: string | null;
  linkType: GitHubLinkType;
  branchName?: string | null;
  branchUrl?: string | null;
  createdAt: string;
  repository: {
    id: string;
    fullName: string;
    htmlUrl: string;
  };
  pullRequest?: GitHubPullRequest | null;
  task?: {
    id: string;
    taskKey: string;
    title: string;
    status: string;
  } | null;
  issue?: {
    id: string;
    issueKey: string;
    title: string;
    status: string;
  } | null;
  createdBy?: {
    id: string;
    name: string;
  };
}

export const githubService = {
  async getStatus(organizationId: string): Promise<GitHubStatusResponse> {
    const res = await apiClient.get<{ success: boolean; data: GitHubStatusResponse }>(
      '/github/status',
      { params: { organizationId } }
    );
    return res.data.data;
  },

  async authorize(
    organizationId: string
  ): Promise<{ mode: 'github_app' | 'oauth'; authorizeUrl: string; state: string }> {
    const res = await apiClient.post<{
      success: boolean;
      data: { mode: 'github_app' | 'oauth'; authorizeUrl: string; state: string };
    }>('/github/authorize', { organizationId });
    return res.data.data;
  },

  async handleCallback(params: {
    state?: string;
    organizationId?: string;
    installationId?: string;
    code?: string;
    setupAction?: string;
  }): Promise<GitHubInstallation> {
    const res = await apiClient.post<{
      success: boolean;
      data: { installation: GitHubInstallation };
    }>('/github/callback', params);
    return res.data.data.installation;
  },

  async refreshInstallation(
    organizationId: string,
    installationId: string
  ): Promise<GitHubInstallation> {
    const res = await apiClient.post<{
      success: boolean;
      data: { installation: GitHubInstallation };
    }>(`/github/installations/${installationId}/refresh`, { organizationId });
    return res.data.data.installation;
  },

  async disconnect(organizationId: string, installationId: string): Promise<GitHubInstallation> {
    const res = await apiClient.post<{
      success: boolean;
      data: { installation: GitHubInstallation };
    }>('/github/disconnect', { organizationId, installationId });
    return res.data.data.installation;
  },

  async listAvailableRepositories(
    organizationId: string,
    installationId?: string,
    search?: string
  ): Promise<AvailableGitHubRepo[]> {
    const res = await apiClient.get<{
      success: boolean;
      data: { repositories: AvailableGitHubRepo[] };
    }>('/github/repositories/available', {
      params: { organizationId, installationId, search },
    });
    return res.data.data.repositories;
  },

  async listConnectedRepositories(
    organizationId: string,
    projectId?: string
  ): Promise<GitHubRepository[]> {
    const res = await apiClient.get<{
      success: boolean;
      data: { repositories: GitHubRepository[] };
    }>('/github/repositories', {
      params: { organizationId, projectId },
    });
    return res.data.data.repositories;
  },

  async connectRepository(payload: {
    organizationId: string;
    projectId: string;
    installationId: string;
    owner: string;
    name: string;
    githubRepoId?: string;
  }): Promise<GitHubRepository> {
    const res = await apiClient.post<{
      success: boolean;
      data: { repository: GitHubRepository };
    }>('/github/repositories/connect', payload);
    return res.data.data.repository;
  },

  async disconnectRepository(repositoryId: string): Promise<void> {
    await apiClient.delete(`/github/repositories/${repositoryId}`);
  },

  async syncRepository(repositoryId: string, branch?: string): Promise<GitHubRepository> {
    const res = await apiClient.post<{
      success: boolean;
      data: { repository: GitHubRepository };
    }>(`/github/repositories/${repositoryId}/sync`, { branch });
    return res.data.data.repository;
  },

  async listCommits(
    repositoryId: string,
    branch?: string,
    sync?: boolean
  ): Promise<GitHubCommit[]> {
    const res = await apiClient.get<{
      success: boolean;
      data: { commits: GitHubCommit[] };
    }>(`/github/repositories/${repositoryId}/commits`, {
      params: { branch, sync: sync ? 'true' : undefined },
    });
    return res.data.data.commits;
  },

  async listPullRequests(
    repositoryId: string,
    status?: GitHubPRStatus,
    sync?: boolean
  ): Promise<GitHubPullRequest[]> {
    const res = await apiClient.get<{
      success: boolean;
      data: { pullRequests: GitHubPullRequest[] };
    }>(`/github/repositories/${repositoryId}/pull-requests`, {
      params: { status, sync: sync ? 'true' : undefined },
    });
    return res.data.data.pullRequests;
  },

  async listBranches(repositoryId: string): Promise<GitHubBranch[]> {
    const res = await apiClient.get<{
      success: boolean;
      data: { branches: GitHubBranch[] };
    }>(`/github/repositories/${repositoryId}/branches`);
    return res.data.data.branches;
  },

  async listLinks(filter: {
    organizationId?: string;
    projectId?: string;
    taskId?: string;
    issueId?: string;
  }): Promise<GitHubTaskLink[]> {
    const res = await apiClient.get<{
      success: boolean;
      data: { links: GitHubTaskLink[] };
    }>('/github/links', { params: filter });
    return res.data.data.links;
  },

  async createLink(payload: {
    repositoryId: string;
    taskId?: string;
    issueId?: string;
    linkType: GitHubLinkType;
    branchName?: string;
    pullRequestId?: string;
  }): Promise<GitHubTaskLink> {
    const res = await apiClient.post<{
      success: boolean;
      data: { link: GitHubTaskLink };
    }>('/github/links', payload);
    return res.data.data.link;
  },

  async removeLink(linkId: string): Promise<void> {
    await apiClient.delete(`/github/links/${linkId}`);
  },
};
