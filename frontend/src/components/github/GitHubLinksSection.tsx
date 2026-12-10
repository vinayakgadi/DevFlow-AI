import React, { useState, useEffect, useCallback } from 'react';
import {
  GitBranch,
  GitPullRequest as GitPullRequestIcon,
  ExternalLink,
  Plus,
  Trash2,
  AlertCircle,
  Loader2,
  Link2,
} from 'lucide-react';
import {
  githubService,
  GitHubRepository,
  GitHubPullRequest,
  GitHubTaskLink,
  GitHubLinkType,
} from '../../services/github.service';

interface GitHubLinksSectionProps {
  organizationId: string;
  projectId: string;
  taskId?: string;
  issueId?: string;
}

export const PRStatusBadge: React.FC<{ status: GitHubPullRequest['status'] }> = ({ status }) => {
  const styles: Record<GitHubPullRequest['status'], string> = {
    OPEN: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
    MERGED: 'bg-teal-50 text-[#0D9488] border-teal-200',
    CLOSED: 'bg-slate-100 text-[#64748B] border-[#E2E8F0]',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${styles[status]}`}
    >
      {status}
    </span>
  );
};

export const GitHubLinksSection: React.FC<GitHubLinksSectionProps> = ({
  organizationId,
  projectId,
  taskId,
  issueId,
}) => {
  const [links, setLinks] = useState<GitHubTaskLink[]>([]);
  const [repos, setRepos] = useState<GitHubRepository[]>([]);
  const [pullRequests, setPullRequests] = useState<GitHubPullRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedRepoId, setSelectedRepoId] = useState('');
  const [linkType, setLinkType] = useState<GitHubLinkType>(issueId ? 'PULL_REQUEST' : 'BRANCH');
  const [branchName, setBranchName] = useState('');
  const [selectedPrId, setSelectedPrId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!organizationId || !projectId) return;
    try {
      setLoading(true);
      setError(null);
      const [linksData, reposData] = await Promise.all([
        githubService.listLinks({ taskId, issueId }),
        githubService.listConnectedRepositories(organizationId, projectId),
      ]);
      setLinks(linksData);
      setRepos(reposData);
      if (reposData.length > 0 && !selectedRepoId) {
        setSelectedRepoId(reposData[0].id);
      }
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || 'Unable to load GitHub links');
    } finally {
      setLoading(false);
    }
  }, [organizationId, projectId, taskId, issueId, selectedRepoId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedRepoId || linkType !== 'PULL_REQUEST') return;
    let active = true;
    githubService
      .listPullRequests(selectedRepoId)
      .then((prs) => {
        if (!active) return;
        setPullRequests(prs);
        if (prs.length > 0) setSelectedPrId(prs[0].id);
      })
      .catch(() => {
        if (active) setPullRequests([]);
      });
    return () => {
      active = false;
    };
  }, [selectedRepoId, linkType]);

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepoId) return;
    try {
      setSubmitting(true);
      setError(null);
      const created = await githubService.createLink({
        repositoryId: selectedRepoId,
        taskId,
        issueId,
        linkType,
        branchName: linkType === 'BRANCH' ? branchName.trim() : undefined,
        pullRequestId: linkType === 'PULL_REQUEST' ? selectedPrId : undefined,
      });
      setLinks((prev) => [created, ...prev]);
      setBranchName('');
      setShowAddForm(false);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || 'Failed to link GitHub item');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveLink = async (linkId: string) => {
    try {
      setError(null);
      await githubService.removeLink(linkId);
      setLinks((prev) => prev.filter((l) => l.id !== linkId));
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || 'Failed to remove GitHub link');
    }
  };

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-[#14B8A6]" />
          <h4 className="text-xs font-semibold text-[#101C2C]">GitHub Branches &amp; Pull Requests</h4>
          <span className="rounded-full bg-white border border-[#E2E8F0] px-2 py-0.5 text-[10px] font-mono text-[#64748B]">
            {links.length}
          </span>
        </div>
        {repos.length > 0 && (
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#101C2C] hover:border-[#14B8A6] hover:text-[#0D9488] transition-colors"
          >
            <Plus className="h-3 w-3" />
            <span>{showAddForm ? 'Cancel' : 'Link GitHub'}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {showAddForm && repos.length > 0 && (
        <form
          onSubmit={handleCreateLink}
          className="rounded-lg border border-[#E2E8F0] bg-white p-3 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Repository
              </label>
              <select
                value={selectedRepoId}
                onChange={(e) => setSelectedRepoId(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none"
              >
                {repos.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Link Type
              </label>
              <select
                value={linkType}
                onChange={(e) => setLinkType(e.target.value as GitHubLinkType)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none"
              >
                <option value="BRANCH">Branch</option>
                <option value="PULL_REQUEST">Pull Request</option>
              </select>
            </div>
          </div>

          {linkType === 'BRANCH' ? (
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Branch Name
              </label>
              <input
                type="text"
                required
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="e.g. feat/dev-12-oauth-fix"
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none"
              />
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Pull Request
              </label>
              <select
                required
                value={selectedPrId}
                onChange={(e) => setSelectedPrId(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none"
              >
                {pullRequests.length === 0 ? (
                  <option value="">No synced pull requests available</option>
                ) : (
                  pullRequests.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      #{pr.number} [{pr.status}] {pr.title}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || (linkType === 'PULL_REQUEST' && !selectedPrId)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D9488] disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3 w-3 animate-spin" />}
              <span>Save Link</span>
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-2 text-xs text-[#64748B]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#14B8A6]" />
          <span>Loading GitHub links...</span>
        </div>
      ) : links.length === 0 ? (
        <p className="text-xs text-[#64748B]">
          {repos.length === 0
            ? 'Connect a GitHub repository to this project to link branches and pull requests.'
            : 'No GitHub branches or pull requests linked yet.'}
        </p>
      ) : (
        <div className="space-y-2">
          {links.map((link) => (
            <div
              key={link.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                {link.linkType === 'PULL_REQUEST' && link.pullRequest ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <GitPullRequestIcon className="h-3.5 w-3.5 text-[#14B8A6] shrink-0" />
                    <span className="text-xs font-semibold text-[#101C2C] truncate">
                      #{link.pullRequest.number} {link.pullRequest.title}
                    </span>
                    <PRStatusBadge status={link.pullRequest.status} />
                    <span className="text-[11px] font-mono text-[#64748B]">
                      {link.repository.fullName}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <GitBranch className="h-3.5 w-3.5 text-[#14B8A6] shrink-0" />
                    <span className="text-xs font-mono font-medium text-[#101C2C]">
                      {link.branchName}
                    </span>
                    <span className="text-[11px] text-[#64748B]">{link.repository.fullName}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {(link.pullRequest?.htmlUrl || link.branchUrl) && (
                  <a
                    href={link.pullRequest?.htmlUrl || link.branchUrl || '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded p-1 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#14B8A6]"
                    title="Open in GitHub"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleRemoveLink(link.id)}
                  className="rounded p-1 text-[#64748B] hover:bg-red-50 hover:text-[#DC2626]"
                  title="Remove link"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
