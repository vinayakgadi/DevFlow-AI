import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  FolderGit2,
  User,
  Clock,
  Trash2,
  CheckCircle2,
  RotateCcw,
  AlertTriangle,
  Monitor,
  Globe,
  HardDrive,
  FileText,
  Sparkles,
  Eye,
  XCircle,
  PlayCircle,
  Bot,
} from 'lucide-react';
import { issueService, Issue, IssueStatus } from '../services/issue.service';
import { projectService } from '../services/project.service';
import { useAuth } from '../context/AuthContext';
import { IssueStatusBadge } from '../components/issues/IssueStatusBadge';
import { SeverityBadge } from '../components/issues/SeverityBadge';
import { PriorityBadge } from '../components/issues/PriorityBadge';
import { IssueComments } from '../components/issues/IssueComments';
import { IssueActivityTimeline } from '../components/issues/IssueActivityTimeline';
import { IssueAttachmentsList } from '../components/issues/IssueAttachmentsList';
import { BugAnalysisPanel } from '../components/ai/BugAnalysisPanel';
import { GitHubLinksSection } from '../components/github/GitHubLinksSection';

export const IssueDetailsPage: React.FC = () => {
  const { issueId } = useParams<{ issueId: string }>();
  const navigate = useNavigate();
  const { user, activeOrg } = useAuth();

  const [issue, setIssue] = useState<Issue | null>(null);
  const [projectMembers, setProjectMembers] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'comments' | 'attachments' | 'activity' | 'ai'>('comments');
  const [loading, setLoading] = useState<boolean>(true);
  const [updating, setUpdating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Status transition modal
  const [showStatusModal, setShowStatusModal] = useState<boolean>(false);
  const [targetStatus, setTargetStatus] = useState<IssueStatus | null>(null);
  const [transitionReason, setTransitionReason] = useState<string>('');
  const [resolutionDetails, setResolutionDetails] = useState<string>('');

  const loadIssue = useCallback(async () => {
    if (!issueId) return;
    try {
      setLoading(true);
      setError(null);
      const data = await issueService.getIssueById(issueId);
      setIssue(data);

      if (data.projectId) {
        const memRes = await projectService.getProjectMembers(data.projectId);
        setProjectMembers(memRes.members || []);
      }

      const acts = await issueService.getActivities(issueId);
      setActivities(acts || []);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to load defect details');
    } finally {
      setLoading(false);
    }
  }, [issueId]);

  useEffect(() => {
    loadIssue();
  }, [loadIssue]);

  const handleAssigneeChange = async (newAssigneeId: string) => {
    if (!issue) return;
    setUpdating(true);
    try {
      const updated = await issueService.updateIssueAssignee(
        issue.id,
        newAssigneeId || null
      );
      setIssue(updated);
      const acts = await issueService.getActivities(issue.id);
      setActivities(acts || []);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || 'Failed to update assignee');
    } finally {
      setUpdating(false);
    }
  };

  const promptStatusTransition = (status: IssueStatus) => {
    setTargetStatus(status);
    setTransitionReason('');
    setResolutionDetails(issue?.resolutionDetails || '');
    setShowStatusModal(true);
  };

  const handleConfirmStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue || !targetStatus) return;

    if (targetStatus === 'RESOLVED' && !resolutionDetails.trim()) {
      alert('Please document resolution details when marking a bug as RESOLVED.');
      return;
    }

    setUpdating(true);
    try {
      const updated = await issueService.updateIssueStatus(issue.id, {
        status: targetStatus,
        reason: transitionReason.trim() || undefined,
        resolutionDetails: resolutionDetails.trim() || undefined,
      });
      setIssue(updated);
      setShowStatusModal(false);
      const acts = await issueService.getActivities(issue.id);
      setActivities(acts || []);
    } catch (err: any) {
      alert(err.response?.data?.message || err.message || 'Failed to update issue status');
    } finally {
      setUpdating(false);
    }
  };

  const handleDeleteIssue = async () => {
    if (!issue) return;
    if (
      !confirm(
        `Are you sure you want to permanently delete bug ${issue.issueKey}? This will also delete its comments and attachments.`
      )
    ) {
      return;
    }

    try {
      await issueService.deleteIssue(issue.id);
      navigate('/issues');
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || 'Failed to delete issue');
    }
  };

  const handleAddComment = async (content: string, isInvestigationNote: boolean) => {
    if (!issue) return;
    const newComment = await issueService.addIssueComment(
      issue.id,
      content,
      isInvestigationNote
    );
    setIssue({
      ...issue,
      comments: [newComment, ...(issue.comments || [])],
      _count: {
        comments: (issue._count?.comments || 0) + 1,
        attachments: issue._count?.attachments || 0,
      },
    });
    const acts = await issueService.getActivities(issue.id);
    setActivities(acts || []);
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!issue) return;
    await issueService.deleteIssueComment(issue.id, commentId);
    setIssue({
      ...issue,
      comments: (issue.comments || []).filter((c: any) => c.id !== commentId),
      _count: {
        comments: Math.max(0, (issue._count?.comments || 1) - 1),
        attachments: issue._count?.attachments || 0,
      },
    });
  };

  const handleUploadAttachment = async (
    fileName: string,
    mimeType: string,
    fileData: string
  ) => {
    if (!issue) return;
    const newAttachment = await issueService.uploadAttachment(issue.id, {
      fileName,
      mimeType,
      fileData,
    });
    setIssue({
      ...issue,
      attachments: [newAttachment, ...(issue.attachments || [])],
      _count: {
        comments: issue._count?.comments || 0,
        attachments: (issue._count?.attachments || 0) + 1,
      },
    });
    const acts = await issueService.getActivities(issue.id);
    setActivities(acts || []);
  };

  const handleDownloadAttachment = async (attachmentId: string, fileName: string) => {
    if (!issue) return;
    const blob = await issueService.downloadAttachment(issue.id, attachmentId);
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!issue) return;
    await issueService.deleteAttachment(issue.id, attachmentId);
    setIssue({
      ...issue,
      attachments: (issue.attachments || []).filter((a: any) => a.id !== attachmentId),
      _count: {
        comments: issue._count?.comments || 0,
        attachments: Math.max(0, (issue._count?.attachments || 1) - 1),
      },
    });
  };

  if (loading) {
    return (
      <div className="py-24 text-center">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-2 border-[#14B8A6] border-t-transparent mb-4" />
        <p className="text-[#64748B] text-sm">Loading defect details...</p>
      </div>
    );
  }

  if (error || !issue) {
    return (
      <div className="py-16 text-center">
        <div className="w-12 h-12 rounded-2xl bg-red-50 text-[#DC2626] flex items-center justify-center mx-auto mb-4 border border-red-200">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-[#101C2C] mb-2">Defect Not Found</h2>
        <p className="text-sm text-[#64748B] mb-6">
          {error || 'This bug does not exist or has been removed.'}
        </p>
        <Link
          to="/issues"
          className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-[#F8FAFC] text-[#1E293B] rounded-lg text-xs font-semibold border border-[#E2E8F0] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Bug Tracker</span>
        </Link>
      </div>
    );
  }

  const getAvailableTransitions = () => {
    switch (issue.status) {
      case 'OPEN':
        return [
          {
            status: 'IN_PROGRESS' as IssueStatus,
            label: 'Start Investigating',
            icon: PlayCircle,
            color: 'bg-[#14B8A6] hover:bg-[#0D9488] text-white',
          },
        ];
      case 'IN_PROGRESS':
        return [
          {
            status: 'IN_REVIEW' as IssueStatus,
            label: 'Submit for Review',
            icon: Eye,
            color: 'bg-[#F59E0B] hover:bg-amber-600 text-white',
          },
          {
            status: 'RESOLVED' as IssueStatus,
            label: 'Resolve Defect',
            icon: CheckCircle2,
            color: 'bg-[#16A34A] hover:bg-green-700 text-white',
          },
          {
            status: 'OPEN' as IssueStatus,
            label: 'Move back to Open',
            icon: RotateCcw,
            color: 'bg-[#2563EB] hover:bg-blue-700 text-white',
          },
        ];
      case 'IN_REVIEW':
        return [
          {
            status: 'RESOLVED' as IssueStatus,
            label: 'Verify & Resolve',
            icon: CheckCircle2,
            color: 'bg-[#16A34A] hover:bg-green-700 text-white',
          },
          {
            status: 'IN_PROGRESS' as IssueStatus,
            label: 'Changes Requested',
            icon: PlayCircle,
            color: 'bg-[#14B8A6] hover:bg-[#0D9488] text-white',
          },
        ];
      case 'RESOLVED':
        return [
          {
            status: 'CLOSED' as IssueStatus,
            label: 'Close Bug',
            icon: XCircle,
            color: 'bg-[#64748B] hover:bg-slate-600 text-white',
          },
          {
            status: 'REOPENED' as IssueStatus,
            label: 'Reopen Defect',
            icon: RotateCcw,
            color: 'bg-[#DC2626] hover:bg-red-700 text-white',
          },
        ];
      case 'CLOSED':
        return [
          {
            status: 'REOPENED' as IssueStatus,
            label: 'Reopen Defect',
            icon: RotateCcw,
            color: 'bg-[#DC2626] hover:bg-red-700 text-white',
          },
        ];
      case 'REOPENED':
        return [
          {
            status: 'IN_PROGRESS' as IssueStatus,
            label: 'Resume Investigation',
            icon: PlayCircle,
            color: 'bg-[#14B8A6] hover:bg-[#0D9488] text-white',
          },
          {
            status: 'RESOLVED' as IssueStatus,
            label: 'Resolve Defect',
            icon: CheckCircle2,
            color: 'bg-[#16A34A] hover:bg-green-700 text-white',
          },
        ];
      default:
        return [];
    }
  };

  const transitions = getAvailableTransitions();

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Breadcrumb & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div className="flex items-center gap-3">
          <Link
            to="/issues"
            className="p-2 bg-white hover:bg-[#F8FAFC] text-[#64748B] hover:text-[#101C2C] rounded-lg border border-[#E2E8F0] transition-colors"
            title="Back to Bug List"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-teal-50 text-[#0D9488] border border-teal-200">
                {issue.issueKey}
              </span>
              <span className="text-xs text-[#64748B]">•</span>
              <span className="text-xs text-[#64748B] flex items-center gap-1">
                <FolderGit2 className="w-3.5 h-3.5 text-[#14B8A6]" />
                {issue.project.name}
              </span>
            </div>
            <h1 className="text-xl font-bold text-[#101C2C] tracking-tight mt-1">{issue.title}</h1>
          </div>
        </div>

        {/* Transition Buttons & Delete */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('ai')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#101C2C] hover:bg-[#182940] text-white shadow-xs transition-colors"
          >
            <Bot className="w-3.5 h-3.5 text-[#14B8A6]" />
            <span>Analyze with AI</span>
          </button>

          {transitions.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.status}
                onClick={() => promptStatusTransition(t.status)}
                disabled={updating}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold shadow-xs transition-colors ${t.color}`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}

          <button
            onClick={handleDeleteIssue}
            className="p-2 text-[#64748B] hover:text-[#DC2626] bg-white hover:bg-red-50 border border-[#E2E8F0] rounded-lg transition-colors"
            title="Delete Bug"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Grid: Left (Content) & Right (Metadata Cockpit) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (Content & Tabs) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Status, Severity & Priority Badges */}
          <div className="flex flex-wrap items-center gap-2.5 p-4 bg-white border border-[#E2E8F0] rounded-xl shadow-xs">
            <IssueStatusBadge status={issue.status} />
            <SeverityBadge severity={issue.severity} />
            <PriorityBadge priority={issue.priority} />
            {issue.environment && (
              <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-[#F8FAFC] text-[#1E293B] border border-[#E2E8F0]">
                Env: {issue.environment}
              </span>
            )}
          </div>

          {/* Description Card */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3 shadow-xs">
            <h3 className="text-xs font-semibold text-[#64748B] uppercase tracking-wider flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#14B8A6]" />
              Description & Problem Statement
            </h3>
            <div className="text-sm text-[#1E293B] whitespace-pre-wrap leading-relaxed">
              {issue.description}
            </div>
          </div>

          {/* Steps to Reproduce */}
          {issue.stepsToReproduce && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3 shadow-xs">
              <h3 className="text-xs font-semibold text-amber-700 uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#F59E0B]" />
                Steps to Reproduce
              </h3>
              <div className="text-xs font-mono text-[#1E293B] whitespace-pre-wrap bg-[#F8FAFC] p-4 rounded-lg border border-[#E2E8F0] leading-relaxed">
                {issue.stepsToReproduce}
              </div>
            </div>
          )}

          {/* Expected vs Actual Result */}
          {(issue.expectedResult || issue.actualResult) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {issue.expectedResult && (
                <div className="bg-green-50/70 border border-green-200 rounded-xl p-4 space-y-2">
                  <h4 className="text-xs font-semibold text-[#16A34A] uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Expected Result
                  </h4>
                  <p className="text-xs text-[#1E293B] whitespace-pre-wrap leading-relaxed">
                    {issue.expectedResult}
                  </p>
                </div>
              )}
              {issue.actualResult && (
                <div className="bg-red-50/70 border border-red-200 rounded-xl p-4 space-y-2">
                  <h4 className="text-xs font-semibold text-[#DC2626] uppercase tracking-wider flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Actual Result
                  </h4>
                  <p className="text-xs text-[#1E293B] whitespace-pre-wrap leading-relaxed">
                    {issue.actualResult}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Resolution Details Card */}
          {issue.resolutionDetails && (
            <div className="bg-green-50 border border-green-200 rounded-xl p-5 space-y-2">
              <h3 className="text-xs font-semibold text-[#16A34A] uppercase tracking-wider flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Verified Resolution Details
              </h3>
              <p className="text-xs text-[#1E293B] whitespace-pre-wrap leading-relaxed">
                {issue.resolutionDetails}
              </p>
            </div>
          )}

          {/* GitHub Branch & Pull Request Links */}
          {activeOrg?.id && issue.projectId && (
            <GitHubLinksSection
              organizationId={activeOrg.id}
              projectId={issue.projectId}
              issueId={issue.id}
            />
          )}

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-2">
            <button
              onClick={() => setActiveTab('comments')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
                activeTab === 'comments'
                  ? 'bg-[#14B8A6] text-white shadow-xs'
                  : 'text-[#64748B] hover:text-[#101C2C] hover:bg-white'
              }`}
            >
              Discussion & Notes ({issue.comments?.length || 0})
            </button>
            <button
              onClick={() => setActiveTab('attachments')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
                activeTab === 'attachments'
                  ? 'bg-[#14B8A6] text-white shadow-xs'
                  : 'text-[#64748B] hover:text-[#101C2C] hover:bg-white'
              }`}
            >
              Attachments ({issue.attachments?.length || 0})
            </button>
            <button
              onClick={() => setActiveTab('activity')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
                activeTab === 'activity'
                  ? 'bg-[#14B8A6] text-white shadow-xs'
                  : 'text-[#64748B] hover:text-[#101C2C] hover:bg-white'
              }`}
            >
              Lifecycle Audit Trail ({activities.length})
            </button>
            <button
              onClick={() => setActiveTab('ai')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
                activeTab === 'ai'
                  ? 'bg-[#101C2C] text-white shadow-xs'
                  : 'text-[#64748B] hover:text-[#101C2C] hover:bg-white'
              }`}
            >
              <Bot className={`w-3.5 h-3.5 ${activeTab === 'ai' ? 'text-[#14B8A6]' : 'text-[#14B8A6]'}`} />
              <span>AI Bug Analyzer</span>
            </button>
          </div>

          {/* Tab Content Panes */}
          <div className="pt-2">
            {activeTab === 'comments' && (
              <IssueComments
                comments={issue.comments || []}
                currentUserId={user?.id}
                onAddComment={handleAddComment}
                onDeleteComment={handleDeleteComment}
              />
            )}
            {activeTab === 'attachments' && (
              <IssueAttachmentsList
                attachments={issue.attachments || []}
                currentUserId={user?.id}
                onUpload={handleUploadAttachment}
                onDownload={handleDownloadAttachment}
                onDelete={handleDeleteAttachment}
              />
            )}
            {activeTab === 'activity' && (
              <IssueActivityTimeline activities={activities} />
            )}
            {activeTab === 'ai' && (
              <BugAnalysisPanel fixedIssueId={issue.id} fixedIssueKey={issue.issueKey} />
            )}
          </div>
        </div>

        {/* Right Column: Metadata Cockpit */}
        <div className="space-y-6">
          {/* Attributes Panel */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4 shadow-xs">
            <h3 className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">
              Issue Attributes
            </h3>

            {/* Assignee Selector */}
            <div>
              <label className="block text-xs text-[#64748B] mb-1.5 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#14B8A6]" />
                Assignee
              </label>
              <select
                value={issue.assigneeId || ''}
                onChange={(e) => handleAssigneeChange(e.target.value)}
                disabled={updating}
                className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-xs focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
              >
                <option value="">Unassigned</option>
                {projectMembers.map((m) => (
                  <option key={m.userId || m.id} value={m.userId || m.id}>
                    {m.user?.name || m.user?.email || 'Developer'}
                  </option>
                ))}
              </select>
            </div>

            {/* Reporter */}
            <div className="pt-2 border-t border-[#E2E8F0]">
              <span className="block text-xs text-[#64748B] mb-1.5">Reporter</span>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-[#101C2C] text-[#14B8A6] font-bold text-xs flex items-center justify-center">
                  {issue.reporter.name.charAt(0).toUpperCase()}
                </div>
                <div className="text-xs">
                  <p className="font-semibold text-[#101C2C]">{issue.reporter.name}</p>
                  <p className="text-[11px] text-[#64748B]">{issue.reporter.email}</p>
                </div>
              </div>
            </div>

            {/* Project */}
            <div className="pt-2 border-t border-[#E2E8F0]">
              <span className="block text-xs text-[#64748B] mb-1">Associated Project</span>
              <Link
                to={`/projects/${issue.project.id}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] hover:text-[#14B8A6]"
              >
                <FolderGit2 className="w-3.5 h-3.5" />
                <span>
                  [{issue.project.key}] {issue.project.name}
                </span>
              </Link>
            </div>

            {/* Timestamps */}
            <div className="pt-2 border-t border-[#E2E8F0] space-y-1.5 text-[11px] text-[#64748B]">
              <div className="flex items-center justify-between">
                <span>Created</span>
                <span className="text-[#1E293B] flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-400" />
                  {new Date(issue.createdAt).toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Last Updated</span>
                <span className="text-[#1E293B] flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-400" />
                  {new Date(issue.updatedAt).toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* Environment Specifications */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3 shadow-xs">
            <h3 className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">
              Environment Specifications
            </h3>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                <Monitor className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                <div>
                  <span className="text-[#64748B] block text-[11px]">Target Environment</span>
                  <span className="text-[#101C2C] font-medium">
                    {issue.environment || 'Not specified'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Globe className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <div>
                  <span className="text-[#64748B] block text-[11px]">Browser / Engine</span>
                  <span className="text-[#101C2C] font-medium">
                    {issue.browser || 'Not specified'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <HardDrive className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                <div>
                  <span className="text-[#64748B] block text-[11px]">Operating System</span>
                  <span className="text-[#101C2C] font-medium">
                    {issue.operatingSystem || 'Not specified'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Status Transition Modal */}
      {showStatusModal && targetStatus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101C2C]/50 backdrop-blur-xs">
          <div className="relative w-full max-w-lg bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-[#101C2C]">
              Change Defect Status to{' '}
              <span className="text-[#0D9488]">{targetStatus.replace('_', ' ')}</span>
            </h3>

            <form onSubmit={handleConfirmStatusChange} className="space-y-4">
              {targetStatus === 'RESOLVED' && (
                <div>
                  <label className="block text-xs font-medium text-[#16A34A] mb-1.5">
                    Resolution Details * (Root Cause & Fix)
                  </label>
                  <textarea
                    rows={3}
                    required
                    placeholder="Describe how the bug was fixed (e.g. Added mutex lock to token refresh service, updated validation rule)..."
                    value={resolutionDetails}
                    onChange={(e) => setResolutionDetails(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-xs placeholder-[#64748B] focus:outline-none focus:border-[#16A34A] focus:ring-2 focus:ring-[#16A34A]/20"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
                  Transition Reason / Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Verified on staging cluster; regression tests passing"
                  value={transitionReason}
                  onChange={(e) => setTransitionReason(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] text-xs placeholder-[#64748B] focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setShowStatusModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="px-4 py-2 bg-[#14B8A6] hover:bg-[#0D9488] text-white rounded-lg text-xs font-semibold shadow-xs transition-colors disabled:opacity-50"
                >
                  {updating ? 'Updating...' : 'Confirm Status Change'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
