import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  GitBranch,
  GitCommit as GitCommitIcon,
  GitPullRequest as GitPullRequestIcon,
  ExternalLink,
  RefreshCw,
  Loader2,
  AlertCircle,
  Lock,
  Globe,
  Link2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  githubService,
  GitHubRepository,
  GitHubCommit,
  GitHubPullRequest,
  GitHubTaskLink,
} from '../../services/github.service';
import { PRStatusBadge } from './GitHubLinksSection';

interface ProjectGitHubTabProps {
  projectId: string;
}

export const ProjectGitHubTab: React.FC<ProjectGitHubTabProps> = ({ projectId }) => {
  const { activeOrg } = useAuth();
  const [repos, setRepos] = useState<GitHubRepository[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepository | null>(null);
  const [commits, setCommits] = useState<GitHubCommit[]>([]);
  const [pullRequests, setPullRequests] = useState<GitHubPullRequest[]>([]);
  const [links, setLinks] = useState<GitHubTaskLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProjectGitHub = useCallback(async () => {
    if (!activeOrg?.id || !projectId) return;
    try {
      setLoading(true);
      setError(null);
      const [repoList, linkList] = await Promise.all([
        githubService.listConnectedRepositories(activeOrg.id, projectId),
        githubService.listLinks({ projectId }),
      ]);
      setRepos(repoList);
      setLinks(linkList);
      const active = repoList[0] || null;
      setSelectedRepo(active);
      if (active) {
        const [c, pr] = await Promise.all([
          githubService.listCommits(active.id),
          githubService.listPullRequests(active.id),
        ]);
        setCommits(c);
        setPullRequests(pr);
      } else {
        setCommits([]);
        setPullRequests([]);
      }
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || 'Unable to load project GitHub data');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, projectId]);

  useEffect(() => {
    loadProjectGitHub();
  }, [loadProjectGitHub]);

  const handleSelectRepo = async (repo: GitHubRepository) => {
    setSelectedRepo(repo);
    try {
      const [c, pr] = await Promise.all([
        githubService.listCommits(repo.id),
        githubService.listPullRequests(repo.id),
      ]);
      setCommits(c);
      setPullRequests(pr);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || 'Failed to load repository details');
    }
  };

  const handleSync = async () => {
    if (!selectedRepo) return;
    try {
      setSyncing(true);
      setError(null);
      await githubService.syncRepository(selectedRepo.id);
      await handleSelectRepo(selectedRepo);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || 'Failed to sync repository');
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 justify-center text-xs text-[#64748B]">
        <Loader2 className="h-4 w-4 animate-spin text-[#14B8A6]" />
        <span>Loading GitHub repositories...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {repos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-white p-8 text-center space-y-3">
          <GitBranch className="mx-auto h-8 w-8 text-[#64748B]" />
          <div>
            <h3 className="text-sm font-semibold text-[#101C2C]">
              No GitHub Repositories Connected to This Project
            </h3>
            <p className="text-xs text-[#64748B] mt-1">
              Connect your organization&apos;s GitHub account and attach a repository in the GitHub Integration hub.
            </p>
          </div>
          <Link
            to="/github"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D9488]"
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span>Open GitHub Integration</span>
          </Link>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {repos.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleSelectRepo(r)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedRepo?.id === r.id
                      ? 'border-[#14B8A6] bg-[#101C2C] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#1E293B] hover:border-[#14B8A6]'
                  }`}
                >
                  {r.isPrivate ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                  <span>{r.fullName}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {selectedRepo && (
                <>
                  <button
                    type="button"
                    onClick={handleSync}
                    disabled={syncing}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:border-[#14B8A6]"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${syncing ? 'animate-spin text-[#14B8A6]' : ''}`}
                    />
                    <span>Sync Repo</span>
                  </button>
                  <a
                    href={selectedRepo.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#101C2C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#182940]"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[#14B8A6]" />
                    <span>Open on GitHub</span>
                  </a>
                </>
              )}
              <Link
                to="/github"
                className="text-xs font-semibold text-[#0D9488] hover:underline px-2"
              >
                Manage All →
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Recent Commits */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-[#101C2C] flex items-center gap-1.5">
                  <GitCommitIcon className="h-4 w-4 text-[#14B8A6]" />
                  Recent Commits ({commits.length})
                </h4>
              </div>
              {commits.length === 0 ? (
                <p className="text-xs text-[#64748B]">No commits synced yet.</p>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {commits.slice(0, 8).map((c) => (
                    <div key={c.id} className="py-2.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#101C2C] truncate">
                          {c.message.split('\n')[0]}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          <span className="font-mono">{c.sha.slice(0, 7)}</span> ·{' '}
                          {c.authorLogin || c.authorName} ·{' '}
                          {new Date(c.committedAt).toLocaleDateString()}
                        </p>
                      </div>
                      <a
                        href={c.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1 text-[#64748B] hover:text-[#14B8A6]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Pull Requests */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-[#101C2C] flex items-center gap-1.5">
                  <GitPullRequestIcon className="h-4 w-4 text-[#14B8A6]" />
                  Pull Requests ({pullRequests.length})
                </h4>
              </div>
              {pullRequests.length === 0 ? (
                <p className="text-xs text-[#64748B]">No pull requests synced yet.</p>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {pullRequests.slice(0, 8).map((pr) => (
                    <div key={pr.id} className="py-2.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-mono text-[#64748B]">#{pr.number}</span>
                          <span className="text-xs font-medium text-[#101C2C] truncate">
                            {pr.title}
                          </span>
                          <PRStatusBadge status={pr.status} />
                        </div>
                        <p className="text-[11px] text-[#64748B] font-mono">
                          {pr.sourceBranch} → {pr.targetBranch}
                        </p>
                      </div>
                      <a
                        href={pr.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1 text-[#64748B] hover:text-[#14B8A6]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Project Task & Issue Links Summary */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs space-y-2.5">
            <h4 className="text-xs font-semibold text-[#101C2C] flex items-center gap-1.5">
              <Link2 className="h-4 w-4 text-[#14B8A6]" />
              Linked Tasks &amp; Bugs ({links.length})
            </h4>
            {links.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                No tasks or bugs in this project are linked to GitHub branches or pull requests yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {links.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-[#101C2C] mr-2">
                        {l.task?.taskKey || l.issue?.issueKey}
                      </span>
                      <span className="text-[#64748B]">
                        {l.pullRequest
                          ? `PR #${l.pullRequest.number} (${l.pullRequest.status})`
                          : `Branch ${l.branchName}`}
                      </span>
                    </div>
                    {(l.pullRequest?.htmlUrl || l.branchUrl) && (
                      <a
                        href={l.pullRequest?.htmlUrl || l.branchUrl || '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#64748B] hover:text-[#14B8A6]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
