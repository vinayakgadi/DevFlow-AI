import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  GitBranch,
  GitCommit as GitCommitIcon,
  GitPullRequest as GitPullRequestIcon,
  ExternalLink,
  RefreshCw,
  Plug,
  Unplug,
  Search,
  CheckCircle2,
  AlertCircle,
  Lock,
  Globe,
  ShieldCheck,
  Loader2,
  Link2,
  FolderGit2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  githubService,
  GitHubStatusResponse,
  GitHubRepository,
  AvailableGitHubRepo,
  GitHubCommit,
  GitHubPullRequest,
  GitHubPRStatus,
  GitHubTaskLink,
} from '../services/github.service';
import { getProjects, Project } from '../services/project.service';
import { PRStatusBadge } from '../components/github/GitHubLinksSection';

type RepoSubTab = 'commits' | 'prs' | 'links';

export const GitHubIntegrationPage: React.FC = () => {
  const { activeOrg, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [statusData, setStatusData] = useState<GitHubStatusResponse | null>(null);
  const [connectedRepos, setConnectedRepos] = useState<GitHubRepository[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [availableRepos, setAvailableRepos] = useState<AvailableGitHubRepo[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepository | null>(null);

  const [repoSubTab, setRepoSubTab] = useState<RepoSubTab>('commits');
  const [commits, setCommits] = useState<GitHubCommit[]>([]);
  const [pullRequests, setPullRequests] = useState<GitHubPullRequest[]>([]);
  const [repoLinks, setRepoLinks] = useState<GitHubTaskLink[]>([]);
  const [prFilter, setPrFilter] = useState<GitHubPRStatus | 'ALL'>('ALL');

  const [repoSearch, setRepoSearch] = useState('');
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState('');

  const [loading, setLoading] = useState(true);
  const [loadingAvailable, setLoadingAvailable] = useState(false);
  const [loadingRepoFeed, setLoadingRepoFeed] = useState(false);
  const [connectingAuth, setConnectingAuth] = useState(false);
  const [connectingRepoId, setConnectingRepoId] = useState<string | null>(null);
  const [refreshingInstId, setRefreshingInstId] = useState<string | null>(null);
  const [syncingRepoId, setSyncingRepoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const processedCallbackKeyRef = useRef<string | null>(null);

  const canManageConnections =
    Boolean(user?.isSuperAdmin) ||
    activeOrg?.role === 'SUPER_ADMIN' ||
    activeOrg?.role === 'PROJECT_MANAGER' ||
    activeOrg?.role === 'TEAM_LEAD';

  const activeInstallations = (statusData?.installations || []).filter(
    (inst) => inst.status === 'ACTIVE'
  );
  const hasEmptyPermissions = (permissions?: Record<string, string> | null) =>
    !permissions || Object.keys(permissions).length === 0;
  const hasPartialRepoPermissions = (permissions?: Record<string, string> | null) =>
    !hasEmptyPermissions(permissions) &&
    (!permissions?.contents || !permissions?.pull_requests);
  const emptyPermissionInstallations = activeInstallations.filter((inst) =>
    hasEmptyPermissions(inst.permissions)
  );
  const getInstallationSettingsUrl = (externalId?: string | null) =>
    externalId && /^\d+$/.test(externalId)
      ? `https://github.com/settings/installations/${externalId}`
      : null;

  const loadWorkspace = useCallback(async () => {
    if (!activeOrg?.id) return;
    try {
      setLoading(true);
      setError(null);
      const [statusRes, reposRes, projectsRes] = await Promise.all([
        githubService.getStatus(activeOrg.id),
        githubService.listConnectedRepositories(activeOrg.id),
        getProjects(activeOrg.id),
      ]);
      setStatusData(statusRes);
      setConnectedRepos(reposRes);
      setProjects(projectsRes);
      setSelectedProjectId((prev) =>
        projectsRes.length === 0
          ? ''
          : prev && projectsRes.some((p) => p.id === prev)
          ? prev
          : projectsRes[0].id
      );
      if (reposRes.length > 0) {
        setSelectedRepo((prev) =>
          prev && reposRes.some((r) => r.id === prev.id) ? prev : reposRes[0]
        );
      } else {
        setSelectedRepo(null);
      }
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || 'Failed to load GitHub integration state');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id]);

  useEffect(() => {
    setConnectModalOpen(false);
    setAvailableRepos([]);
    setRepoSearch('');
    setCommits([]);
    setPullRequests([]);
    setRepoLinks([]);
  }, [activeOrg?.id]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Handle GitHub App / OAuth callback query parameters safely
  useEffect(() => {
    const state = searchParams.get('state');
    const installationId = searchParams.get('installation_id');
    const code = searchParams.get('code');
    const setupAction = searchParams.get('setup_action');

    const canProcessWithState = Boolean(state && (installationId || code));
    const canProcessOrgUpdate = Boolean(!state && installationId && activeOrg?.id);
    if (!canProcessWithState && !canProcessOrgUpdate) return;

    const callbackKey = `${state || activeOrg?.id || ''}:${installationId || code || ''}:${setupAction || ''}`;
    if (processedCallbackKeyRef.current === callbackKey) return;
    processedCallbackKeyRef.current = callbackKey;

    let cancelled = false;
    (async () => {
      try {
        setError(null);
        const inst = await githubService.handleCallback({
          state: state || undefined,
          organizationId: state ? undefined : activeOrg?.id,
          installationId: installationId || undefined,
          code: code || undefined,
          setupAction: setupAction || undefined,
        });
        if (!cancelled) {
          setBannerSuccess(`Connected GitHub account @${inst.accountLogin} successfully.`);
          setSearchParams({}, { replace: true });
          await loadWorkspace();
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err.response?.data?.error?.message || err.message || 'GitHub authorization callback failed');
          setSearchParams({}, { replace: true });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, setSearchParams, loadWorkspace, activeOrg?.id]);

  const loadRepoActivity = useCallback(
    async (repo: GitHubRepository | null) => {
      if (!repo) {
        setCommits([]);
        setPullRequests([]);
        setRepoLinks([]);
        return;
      }
      try {
        setLoadingRepoFeed(true);
        const [cData, prData, linksData] = await Promise.all([
          githubService.listCommits(repo.id),
          githubService.listPullRequests(repo.id, prFilter === 'ALL' ? undefined : prFilter),
          githubService.listLinks({ projectId: repo.projectId }),
        ]);
        setCommits(cData);
        setPullRequests(prData);
        setRepoLinks(linksData.filter((l) => l.repositoryId === repo.id));
      } catch (err: any) {
        setError(err.response?.data?.error?.message || err.message || 'Failed to load repository activity');
      } finally {
        setLoadingRepoFeed(false);
      }
    },
    [prFilter]
  );

  useEffect(() => {
    loadRepoActivity(selectedRepo);
  }, [selectedRepo, loadRepoActivity]);

  const handleConnectGitHub = async () => {
    if (!activeOrg?.id) return;
    try {
      setConnectingAuth(true);
      setError(null);
      const res = await githubService.authorize(activeOrg.id);
      window.location.href = res.authorizeUrl;
    } catch (err: any) {
      setError(
        err.response?.data?.error?.message || err.message ||
          'Unable to start GitHub authorization. Check backend GitHub App configuration.'
      );
      setConnectingAuth(false);
    }
  };

  const handleDisconnectInstallation = async (installationId: string) => {
    if (!activeOrg?.id) return;
    if (!window.confirm('Disconnect this GitHub account from DevFlow AI?')) return;
    try {
      setError(null);
      await githubService.disconnect(activeOrg.id, installationId);
      setConnectModalOpen(false);
      setAvailableRepos([]);
      setBannerSuccess('GitHub account disconnected cleanly.');
      await loadWorkspace();
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || 'Failed to disconnect GitHub account');
    }
  };

  const openRepositorySelector = async (searchText = repoSearch) => {
    if (!activeOrg?.id) return;
    setConnectModalOpen(true);
    try {
      setLoadingAvailable(true);
      setError(null);
      const list = await githubService.listAvailableRepositories(
        activeOrg.id,
        undefined,
        searchText
      );
      setAvailableRepos(list);
    } catch (err: any) {
      setError(
        err.response?.data?.error?.message || err.message || 'Failed to fetch repositories from GitHub'
      );
    } finally {
      setLoadingAvailable(false);
    }
  };

  const handleRefreshInstallation = async (installationId: string) => {
    if (!activeOrg?.id) return;
    try {
      setRefreshingInstId(installationId);
      setError(null);
      const updated = await githubService.refreshInstallation(activeOrg.id, installationId);
      setBannerSuccess(`Refreshed GitHub installation @${updated.accountLogin}.`);
      await loadWorkspace();
    } catch (err: any) {
      setError(
        err.response?.data?.error?.message ||
          err.message ||
          'Failed to refresh GitHub installation status'
      );
      await loadWorkspace();
    } finally {
      setRefreshingInstId(null);
    }
  };

  const handleConnectRepo = async (repo: AvailableGitHubRepo) => {
    if (!activeOrg?.id || !selectedProjectId) {
      setError('Select a DevFlow AI project first.');
      return;
    }
    try {
      setConnectingRepoId(repo.githubRepoId);
      setError(null);
      const connected = await githubService.connectRepository({
        organizationId: activeOrg.id,
        projectId: selectedProjectId,
        installationId: repo.installationId,
        owner: repo.owner,
        name: repo.name,
        githubRepoId: repo.githubRepoId,
      });
      setBannerSuccess(`Connected repository ${connected.fullName}.`);
      setConnectModalOpen(false);
      await loadWorkspace();
      setSelectedRepo(connected);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || 'Failed to connect repository');
    } finally {
      setConnectingRepoId(null);
    }
  };

  const handleDisconnectRepo = async (repo: GitHubRepository) => {
    if (!window.confirm(`Disconnect ${repo.fullName} from project ${repo.project?.name || ''}?`)) {
      return;
    }
    try {
      setError(null);
      await githubService.disconnectRepository(repo.id);
      setBannerSuccess(`Disconnected ${repo.fullName}.`);
      await loadWorkspace();
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || 'Failed to disconnect repository');
    }
  };

  const handleSyncRepo = async (repo: GitHubRepository) => {
    try {
      setSyncingRepoId(repo.id);
      setError(null);
      const updated = await githubService.syncRepository(repo.id);
      setConnectedRepos((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      if (selectedRepo?.id === updated.id) {
        setSelectedRepo(updated);
        await loadRepoActivity(updated);
      }
      setBannerSuccess(`Synced commits and pull requests for ${repo.fullName}.`);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || 'Failed to synchronize repository');
    } finally {
      setSyncingRepoId(null);
    }
  };

  if (!activeOrg) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center">
        <p className="text-sm text-[#64748B]">Select an organization to manage GitHub integrations.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#101C2C] px-3 py-1 text-[11px] font-semibold text-white mb-2">
            <GitBranch className="h-3.5 w-3.5 text-[#14B8A6]" />
            <span>GitHub Integration</span>
          </div>
          <h1 className="text-2xl font-bold text-[#101C2C]">
            Repositories, Commits &amp; Pull Requests
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Connect GitHub repositories to {activeOrg.name} projects, track commits and pull requests,
            and link tasks or defects cleanly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canManageConnections && statusData?.connected && (
            <button
              type="button"
              onClick={() => openRepositorySelector('')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors shadow-xs"
            >
              <Plug className="h-4 w-4" />
              <span>Connect Repository</span>
            </button>
          )}
          {canManageConnections && (
            <button
              type="button"
              onClick={handleConnectGitHub}
              disabled={connectingAuth}
              className="inline-flex items-center gap-2 rounded-lg bg-[#101C2C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#182940] transition-colors disabled:opacity-60"
            >
              {connectingAuth ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#14B8A6]" />
              ) : (
                <GitBranch className="h-4 w-4 text-[#14B8A6]" />
              )}
              <span>{statusData?.connected ? 'Reconnect / Add App' : 'Connect GitHub'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Banners */}
      {bannerSuccess && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-[#16A34A]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{bannerSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerSuccess(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Connection Status Card */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#101C2C] text-[#14B8A6]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#101C2C]">GitHub Connection Status</h2>
              <p className="text-xs text-[#64748B]">
                Credentials remain encrypted on the backend server; DevFlow AI never merges PRs or modifies git history automatically.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span
              className={`rounded-full px-2.5 py-1 font-semibold border ${
                statusData?.connected
                  ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                  : 'bg-amber-50 text-[#F59E0B] border-amber-200'
              }`}
            >
              {statusData?.connected ? 'Connected' : 'Not Connected'}
            </span>
            <span className="rounded-full bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 text-[#64748B]">
              App Auth: {statusData?.config.appConfigured || statusData?.config.oauthConfigured ? 'Ready' : 'Not Configured'}
            </span>
            <span className="rounded-full bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 text-[#64748B]">
              Webhooks: {statusData?.config.webhookConfigured ? 'Verified' : 'Secret Unset'}
            </span>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-xs text-[#64748B] py-2">
            <Loader2 className="h-4 w-4 animate-spin text-[#14B8A6]" />
            <span>Loading GitHub status...</span>
          </div>
        ) : statusData && statusData.installations.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {statusData.installations.map((inst) => (
              <div
                key={inst.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#101C2C]">
                      @{inst.accountLogin}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        inst.status === 'ACTIVE'
                          ? 'bg-emerald-50 text-[#16A34A]'
                          : inst.status === 'REVOKED' || inst.status === 'EXPIRED'
                          ? 'bg-red-50 text-[#DC2626]'
                          : 'bg-slate-200 text-[#64748B]'
                      }`}
                    >
                      {inst.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    {inst.accountType} · Connected by {inst.connectedBy?.name || 'Admin'}
                  </p>
                  {inst.status === 'ACTIVE' && hasEmptyPermissions(inst.permissions) && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>
                        No GitHub repository permissions granted yet (Metadata, Contents, and Pull requests Read-only required). Click Refresh after updating GitHub.
                      </span>
                      {getInstallationSettingsUrl(inst.installationExternalId) && (
                        <a
                          href={getInstallationSettingsUrl(inst.installationExternalId)!}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold underline hover:text-amber-900"
                        >
                          <span>Configure on GitHub</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  )}
                  {inst.status === 'ACTIVE' && hasPartialRepoPermissions(inst.permissions) && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>
                        Repository connection is enabled, but Contents and Pull requests Read-only permissions are not granted yet — commit and PR sync will be limited.
                      </span>
                      {getInstallationSettingsUrl(inst.installationExternalId) && (
                        <a
                          href={getInstallationSettingsUrl(inst.installationExternalId)!}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold underline hover:text-amber-900"
                        >
                          <span>Review on GitHub</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {canManageConnections && (inst.status === 'ACTIVE' || inst.status === 'REVOKED' || inst.status === 'EXPIRED') && (
                  <div className="flex items-center gap-2 shrink-0">
                    {!inst.installationExternalId.startsWith('oauth:') && (
                      <button
                        type="button"
                        onClick={() => handleRefreshInstallation(inst.id)}
                        disabled={refreshingInstId === inst.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#1E293B] hover:border-[#14B8A6] transition-colors disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${refreshingInstId === inst.id ? 'animate-spin text-[#14B8A6]' : ''}`}
                        />
                        <span>Refresh</span>
                      </button>
                    )}
                    {inst.status === 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={() => handleDisconnectInstallation(inst.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#DC2626] hover:bg-red-50 transition-colors"
                      >
                        <Unplug className="h-3.5 w-3.5" />
                        <span>Disconnect</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs text-[#64748B] space-y-2">
            <p>
              No GitHub account connected yet.{' '}
              {!statusData?.config.appConfigured && !statusData?.config.oauthConfigured
                ? 'Update your GitHub App settings in backend/.env and restart the backend server to enable live GitHub App authorization.'
                : 'Click "Connect GitHub" above to authorize repository access for this organization.'}
            </p>
            {statusData?.config.diagnostics && statusData.config.diagnostics.length > 0 && (
              <ul className="list-disc pl-5 space-y-0.5 text-[11px] text-[#DC2626]">
                {statusData.config.diagnostics.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Repository Selection Drawer/Modal */}
      {connectModalOpen && (
        <div className="rounded-xl border border-[#14B8A6]/40 bg-white p-5 shadow-md space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#101C2C]">
                Select Repository to Connect
              </h3>
              <p className="text-xs text-[#64748B]">
                Choose a target DevFlow AI project and search repositories accessible to your installation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConnectModalOpen(false)}
              className="text-xs font-medium text-[#64748B] hover:text-[#101C2C]"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Target Project
              </label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                disabled={projects.length === 0}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none disabled:bg-slate-50"
              >
                {projects.length === 0 ? (
                  <option value="">No projects available</option>
                ) : (
                  projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.key}] {p.name}
                    </option>
                  ))
                )}
              </select>
              {projects.length === 0 && (
                <p className="mt-1 text-[11px] text-[#DC2626]">
                  Create a project in{' '}
                  <Link to="/projects" className="underline font-medium">
                    Projects
                  </Link>{' '}
                  before connecting a repository.
                </p>
              )}
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Search Available Repositories
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
                  <input
                    type="text"
                    value={repoSearch}
                    onChange={(e) => setRepoSearch(e.target.value)}
                    placeholder="Filter by owner, name, or description..."
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-8 pr-3 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => openRepositorySelector(repoSearch)}
                  className="rounded-lg bg-[#101C2C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#182940]"
                >
                  Search
                </button>
              </div>
            </div>
          </div>

          {loadingAvailable ? (
            <div className="flex items-center gap-2 py-4 text-xs text-[#64748B]">
              <Loader2 className="h-4 w-4 animate-spin text-[#14B8A6]" />
              <span>Fetching repositories from GitHub...</span>
            </div>
          ) : availableRepos.length === 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 space-y-1.5">
              <p className="font-medium">
                {repoSearch.trim()
                  ? `No accessible repositories matched "${repoSearch.trim()}".`
                  : 'GitHub returned 0 accessible repositories for this installation.'}
              </p>
              {!repoSearch.trim() && (
                <>
                  <p className="text-[11px] text-amber-800">
                    {emptyPermissionInstallations.length > 0
                      ? 'Your GitHub App installation currently has no permissions granted (permissions: {}). Update the GitHub App permissions (Contents: Read-only, Pull requests: Read-only, Metadata: Read-only), then approve permissions and select repositories in GitHub.'
                      : 'Verify that repository access is granted to at least one repository under the connected GitHub account.'}
                  </p>
                  {activeInstallations[0] &&
                    getInstallationSettingsUrl(activeInstallations[0].installationExternalId) && (
                      <a
                        href={getInstallationSettingsUrl(
                          activeInstallations[0].installationExternalId
                        )!}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900 underline"
                      >
                        <span>Review repository access on GitHub</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1">
              {availableRepos.map((repo) => (
                <div
                  key={repo.githubRepoId}
                  className="flex items-start justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#101C2C] truncate">
                        {repo.fullName}
                      </span>
                      <span className="rounded bg-white border border-[#E2E8F0] px-1.5 py-0.5 text-[10px] text-[#64748B]">
                        {repo.visibility}
                      </span>
                    </div>
                    {repo.description && (
                      <p className="text-[11px] text-[#64748B] line-clamp-2 mt-1">
                        {repo.description}
                      </p>
                    )}
                    <p className="text-[10px] font-mono text-[#64748B] mt-1">
                      default: {repo.defaultBranch}
                    </p>
                  </div>

                  {repo.alreadyConnected ? (
                    <span className="shrink-0 rounded-lg bg-slate-200 px-2.5 py-1 text-[10px] font-semibold text-[#64748B]">
                      Linked ({repo.connectedProject?.key || 'Project'})
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleConnectRepo(repo)}
                      disabled={connectingRepoId === repo.githubRepoId || !selectedProjectId}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0D9488] disabled:opacity-60"
                    >
                      {connectingRepoId === repo.githubRepoId && (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      )}
                      <span>{connectingRepoId === repo.githubRepoId ? 'Connecting...' : 'Connect'}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Split View: Connected Repositories + Activity Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Connected Repositories Column */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#101C2C]">
              Connected Repositories ({connectedRepos.length})
            </h2>
          </div>

          {connectedRepos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-white p-8 text-center">
              <FolderGit2 className="mx-auto h-8 w-8 text-[#64748B] mb-2" />
              <p className="text-sm font-medium text-[#101C2C]">No connected repositories yet</p>
              <p className="text-xs text-[#64748B] mt-1">
                Connect a GitHub account and attach repositories to DevFlow AI projects.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {connectedRepos.map((repo) => {
                const isSelected = selectedRepo?.id === repo.id;
                return (
                  <div
                    key={repo.id}
                    onClick={() => setSelectedRepo(repo)}
                    className={`cursor-pointer rounded-xl border p-4 transition-all ${
                      isSelected
                        ? 'border-[#14B8A6] bg-white ring-2 ring-[#14B8A6]/15 shadow-xs'
                        : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[#101C2C] truncate">
                            {repo.fullName}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-medium text-[#64748B]">
                            {repo.isPrivate ? (
                              <Lock className="h-2.5 w-2.5" />
                            ) : (
                              <Globe className="h-2.5 w-2.5" />
                            )}
                            {repo.visibility}
                          </span>
                        </div>
                        {repo.description && (
                          <p className="text-xs text-[#64748B] mt-1 line-clamp-2">
                            {repo.description}
                          </p>
                        )}
                      </div>

                      <a
                        href={repo.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#14B8A6]"
                        title="Open repository on GitHub"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0]">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        {repo.project && (
                          <Link
                            to={`/projects/${repo.project.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="rounded bg-[#101C2C] px-2 py-0.5 font-mono text-[10px] font-semibold text-white hover:bg-[#182940]"
                          >
                            {repo.project.key}
                          </Link>
                        )}
                        <span className="font-mono text-[#64748B]">
                          branch: {repo.defaultBranch}
                        </span>
                        <span className="text-[#64748B]">
                          {repo._count?.commits ?? 0} commits · {repo._count?.pullRequests ?? 0} PRs
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleSyncRepo(repo)}
                          disabled={syncingRepoId === repo.id}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[11px] font-medium text-[#1E293B] hover:border-[#14B8A6]"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${syncingRepoId === repo.id ? 'animate-spin text-[#14B8A6]' : ''}`}
                          />
                          <span>Sync</span>
                        </button>
                        {canManageConnections && (
                          <button
                            type="button"
                            onClick={() => handleDisconnectRepo(repo)}
                            className="rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#DC2626] hover:bg-red-50"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Commits, Pull Requests & Links Column */}
        <div className="lg:col-span-7">
          {!selectedRepo ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-xs text-[#64748B]">
              Select a connected repository to inspect recent commits, pull requests, and task links.
            </div>
          ) : (
            <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden">
              <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#101C2C]">{selectedRepo.fullName}</h3>
                  <p className="text-[11px] text-[#64748B]">
                    Default branch: <span className="font-mono">{selectedRepo.defaultBranch}</span>
                    {selectedRepo.lastSyncedAt &&
                      ` · Last synced ${new Date(selectedRepo.lastSyncedAt).toLocaleString()}`}
                  </p>
                </div>

                <div className="flex items-center gap-1 bg-white border border-[#E2E8F0] rounded-lg p-1">
                  <button
                    type="button"
                    onClick={() => setRepoSubTab('commits')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      repoSubTab === 'commits'
                        ? 'bg-[#101C2C] text-white'
                        : 'text-[#64748B] hover:text-[#101C2C]'
                    }`}
                  >
                    <GitCommitIcon className="h-3.5 w-3.5" />
                    <span>Commits ({commits.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRepoSubTab('prs')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      repoSubTab === 'prs'
                        ? 'bg-[#101C2C] text-white'
                        : 'text-[#64748B] hover:text-[#101C2C]'
                    }`}
                  >
                    <GitPullRequestIcon className="h-3.5 w-3.5" />
                    <span>PRs ({pullRequests.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRepoSubTab('links')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      repoSubTab === 'links'
                        ? 'bg-[#101C2C] text-white'
                        : 'text-[#64748B] hover:text-[#101C2C]'
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>Links ({repoLinks.length})</span>
                  </button>
                </div>
              </div>

              <div className="p-5">
                {loadingRepoFeed ? (
                  <div className="flex items-center gap-2 py-8 justify-center text-xs text-[#64748B]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#14B8A6]" />
                    <span>Loading repository activity...</span>
                  </div>
                ) : repoSubTab === 'commits' ? (
                  commits.length === 0 ? (
                    <p className="text-xs text-[#64748B] py-4 text-center">
                      No commits recorded yet. Click Sync to fetch latest commits.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E2E8F0]">
                      {commits.map((c) => (
                        <div key={c.id} className="py-3 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#101C2C] truncate">
                              {c.message.split('\n')[0]}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                              <span className="font-mono rounded bg-[#F8FAFC] border border-[#E2E8F0] px-1.5 py-0.5 text-[10px] text-[#101C2C]">
                                {c.sha.slice(0, 7)}
                              </span>
                              <span>{c.authorLogin || c.authorName}</span>
                              {c.branch && (
                                <span className="inline-flex items-center gap-1 rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-mono text-[#0D9488]">
                                  <GitBranch className="h-2.5 w-2.5" />
                                  {c.branch}
                                </span>
                              )}
                              <span>{new Date(c.committedAt).toLocaleString()}</span>
                            </div>
                          </div>
                          <a
                            href={c.htmlUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0 rounded-lg border border-[#E2E8F0] p-1.5 text-[#64748B] hover:border-[#14B8A6] hover:text-[#14B8A6]"
                            title="Open commit on GitHub"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      ))}
                    </div>
                  )
                ) : repoSubTab === 'prs' ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {(['ALL', 'OPEN', 'MERGED', 'CLOSED'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setPrFilter(st)}
                          className={`rounded-full px-3 py-1 text-[11px] font-semibold border transition-colors ${
                            prFilter === st
                              ? 'bg-[#14B8A6] text-white border-[#14B8A6]'
                              : 'bg-white text-[#64748B] border-[#E2E8F0] hover:text-[#101C2C]'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>

                    {pullRequests.length === 0 ? (
                      <p className="text-xs text-[#64748B] py-4 text-center">
                        No pull requests match the selected filter.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2E8F0]">
                        {pullRequests.map((pr) => (
                          <div key={pr.id} className="py-3 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-mono font-semibold text-[#64748B]">
                                  #{pr.number}
                                </span>
                                <span className="text-xs font-semibold text-[#101C2C]">
                                  {pr.title}
                                </span>
                                <PRStatusBadge status={pr.status} />
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                                <span>by @{pr.authorLogin}</span>
                                <span className="font-mono text-[#1E293B]">
                                  {pr.sourceBranch} → {pr.targetBranch}
                                </span>
                                <span>{new Date(pr.githubCreatedAt).toLocaleDateString()}</span>
                              </div>
                            </div>
                            <a
                              href={pr.htmlUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 rounded-lg border border-[#E2E8F0] p-1.5 text-[#64748B] hover:border-[#14B8A6] hover:text-[#14B8A6]"
                              title="View PR on GitHub"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : repoLinks.length === 0 ? (
                  <p className="text-xs text-[#64748B] py-4 text-center">
                    No tasks or bugs linked to this repository yet. Link branches or PRs from any Task or Issue page.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {repoLinks.map((link) => (
                      <div key={link.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {link.task && (
                              <span className="rounded bg-[#101C2C] px-2 py-0.5 text-[10px] font-mono font-semibold text-white">
                                {link.task.taskKey}
                              </span>
                            )}
                            {link.issue && (
                              <Link
                                to={`/issues/${link.issue.id}`}
                                className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-mono font-semibold text-[#F59E0B]"
                              >
                                {link.issue.issueKey}
                              </Link>
                            )}
                            <span className="text-xs font-medium text-[#1E293B]">
                              {link.task?.title || link.issue?.title}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-[#64748B]">
                            {link.pullRequest ? (
                              <>
                                <span>
                                  PR #{link.pullRequest.number}: {link.pullRequest.title}
                                </span>
                                <PRStatusBadge status={link.pullRequest.status} />
                              </>
                            ) : (
                              <span className="font-mono">Branch: {link.branchName}</span>
                            )}
                          </div>
                        </div>
                        {(link.pullRequest?.htmlUrl || link.branchUrl) && (
                          <a
                            href={link.pullRequest?.htmlUrl || link.branchUrl || '#'}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#64748B] hover:border-[#14B8A6] hover:text-[#14B8A6]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
