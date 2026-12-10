import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Kanban,
  Layers,
  Users,
  Activity,
  AlertCircle,
  Trash2,
  ArrowLeft,
  Calendar,
  UserPlus,
  ExternalLink,
  Bug,
  Plus,
  Bot,
  GitBranch,
} from 'lucide-react';
import {
  Project,
  ProjectMember,
  getProjectById,
  updateProject,
  deleteProject,
  getProjectMembers,
  addProjectMember,
  removeProjectMember,
} from '../services/project.service';
import { Task, getTasks } from '../services/task.service';
import { Sprint, getProjectSprints } from '../services/sprint.service';
import { ActivityItem, getActivities } from '../services/activity.service';
import { issueService, Issue } from '../services/issue.service';
import { KanbanBoard } from '../components/kanban/KanbanBoard';
import { BacklogView } from '../components/backlog/BacklogView';
import { IssueTable } from '../components/issues/IssueTable';
import { CreateIssueModal } from '../components/issues/CreateIssueModal';
import { ProjectGitHubTab } from '../components/github/ProjectGitHubTab';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/api';

type TabType = 'board' | 'backlog' | 'issues' | 'github' | 'members' | 'activity';

export const ProjectDetailsPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { activeOrg } = useAuth();

  const [activeTab, setActiveTab] = useState<TabType>('board');
  const [project, setProject] = useState<Project | null>(null);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Add Member Modal State
  const [showAddMemberModal, setShowAddMemberModal] = useState<boolean>(false);
  const [showCreateIssueModal, setShowCreateIssueModal] = useState<boolean>(false);
  const [orgMembers, setOrgMembers] = useState<any[]>([]);
  const [selectedUserIdToAdd, setSelectedUserIdToAdd] = useState<string>('');
  const [addingMember, setAddingMember] = useState<boolean>(false);
  const [editingDates, setEditingDates] = useState<boolean>(false);
  const [editStartDate, setEditStartDate] = useState<string>('');
  const [editTargetDate, setEditTargetDate] = useState<string>('');
  const [savingDates, setSavingDates] = useState<boolean>(false);

  const loadProjectData = useCallback(async () => {
    if (!projectId) return;
    try {
      setLoading(true);
      setError(null);

      const [projData, membersData, tasksData, sprintsData, issuesData] = await Promise.all([
        getProjectById(projectId),
        getProjectMembers(projectId),
        getTasks({ projectId }),
        getProjectSprints(projectId),
        issueService.getProjectIssues(projectId).catch(() => ({ issues: [] })),
      ]);

      setProject(projData);
      setEditStartDate(projData.startDate ? projData.startDate.split('T')[0] : '');
      setEditTargetDate(projData.targetDate ? projData.targetDate.split('T')[0] : '');
      setMembers(membersData);
      setTasks(tasksData);
      setSprints(sprintsData);
      setIssues(issuesData.issues || []);

      try {
        const activityData = await getActivities({ projectId, limit: 40 });
        setActivities(activityData);
      } catch (actErr) {
        console.warn('Activities not available:', actErr);
      }
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to load project details');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadProjectData();
  }, [loadProjectData]);

  // Status Change
  const handleStatusChange = async (newStatus: Project['status']) => {
    if (!project) return;
    try {
      const updated = await updateProject(project.id, { status: newStatus });
      setProject(updated);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || err?.message || 'Failed to update project status');
    }
  };

  const handleSaveDates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    try {
      setSavingDates(true);
      const updated = await updateProject(project.id, {
        startDate: editStartDate ? new Date(editStartDate).toISOString() : null,
        targetDate: editTargetDate ? new Date(editTargetDate).toISOString() : null,
      });
      setProject(updated);
      setEditStartDate(updated.startDate ? updated.startDate.split('T')[0] : '');
      setEditTargetDate(updated.targetDate ? updated.targetDate.split('T')[0] : '');
      setEditingDates(false);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || err?.message || 'Failed to update project schedule dates');
    } finally {
      setSavingDates(false);
    }
  };

  // Delete Project
  const handleDeleteProject = async () => {
    if (!project) return;
    if (
      !window.confirm(
        `Are you sure you want to permanently delete project "${project.name}" (${project.key})? This action cannot be undone.`
      )
    ) {
      return;
    }

    try {
      await deleteProject(project.id);
      navigate('/projects');
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || err?.message || 'Failed to delete project');
    }
  };

  // Load Organization Members for adding to project
  const handleOpenAddMember = async () => {
    if (!activeOrg) return;
    try {
      setShowAddMemberModal(true);
      const res = await apiClient.get(`/organizations/${activeOrg.id}`);
      const fullOrg = res.data.data.organization;
      const existingMemberIds = new Set(members.map((m) => m.userId));
      const available = (fullOrg.members || []).filter(
        (m: any) => !existingMemberIds.has(m.userId)
      );
      setOrgMembers(available);
      if (available.length > 0) {
        setSelectedUserIdToAdd(available[0].userId);
      }
    } catch (err: any) {
      console.error('Failed to load org members', err);
    }
  };

  const handleAddMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !selectedUserIdToAdd) return;

    try {
      setAddingMember(true);
      const newMember = await addProjectMember(project.id, selectedUserIdToAdd);
      setMembers((prev) => [...prev, newMember]);
      setShowAddMemberModal(false);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || err?.message || 'Failed to add member');
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMember = async (userId: string, userName: string) => {
    if (!project) return;
    if (!window.confirm(`Remove ${userName} from this project?`)) return;

    try {
      await removeProjectMember(project.id, userId);
      setMembers((prev) => prev.filter((m) => m.userId !== userId));
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || err?.message || 'Failed to remove member');
    }
  };

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#14B8A6] border-t-transparent" />
        <p className="text-xs text-[#64748B]">Loading project cockpit...</p>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-[#DC2626] border border-red-200">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-bold text-[#101C2C]">Project Not Found</h2>
        <p className="text-xs text-[#64748B]">
          {error || 'This project may have been deleted or access was restricted.'}
        </p>
        <Link
          to="/projects"
          className="inline-flex items-center gap-2 rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D9488]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Projects</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div className="flex items-center gap-3">
          <Link
            to="/projects"
            className="p-1.5 text-[#64748B] hover:text-[#101C2C] hover:bg-white border border-transparent hover:border-[#E2E8F0] rounded-lg transition-colors"
            title="All Projects"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-teal-50 text-[#0D9488] border border-teal-200">
                {project.key}
              </span>
              <h1 className="text-xl font-bold text-[#101C2C] tracking-tight">{project.name}</h1>
              {/* Status Dropdown */}
              <select
                value={project.status}
                onChange={(e) => handleStatusChange(e.target.value as Project['status'])}
                className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-[#1E293B] focus:border-[#14B8A6] focus:outline-none"
              >
                <option value="PLANNING">Planning</option>
                <option value="ACTIVE">Active</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="COMPLETED">Completed</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
            {project.description && (
              <p className="text-xs text-[#64748B] mt-1 max-w-2xl">{project.description}</p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-[#14B8A6]" />
                <span>
                  Start Date:{' '}
                  <strong className="font-medium text-[#101C2C]">
                    {project.startDate
                      ? new Date(project.startDate).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          timeZone: 'UTC',
                        })
                      : 'Not set'}
                  </strong>
                </span>
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-[#0D9488]" />
                <span>
                  Target Due Date:{' '}
                  <strong className="font-medium text-[#101C2C]">
                    {project.targetDate
                      ? new Date(project.targetDate).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          timeZone: 'UTC',
                        })
                      : 'Not set'}
                  </strong>
                </span>
              </span>
              {!editingDates ? (
                <button
                  type="button"
                  onClick={() => setEditingDates(true)}
                  className="text-[11px] font-medium text-[#0D9488] hover:text-[#14B8A6] underline"
                >
                  Edit Dates
                </button>
              ) : (
                <form onSubmit={handleSaveDates} className="inline-flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    aria-label="Project Start Date"
                    value={editStartDate}
                    onChange={(e) => setEditStartDate(e.target.value)}
                    className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] text-[#1E293B]"
                  />
                  <input
                    type="date"
                    aria-label="Project Target Date"
                    value={editTargetDate}
                    onChange={(e) => setEditTargetDate(e.target.value)}
                    className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] text-[#1E293B]"
                  />
                  <button
                    type="submit"
                    disabled={savingDates}
                    className="rounded bg-[#14B8A6] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#0D9488] disabled:opacity-50"
                  >
                    {savingDates ? 'Saving...' : 'Save Dates'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingDates(false)}
                    className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] text-[#64748B]"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>

        {/* Project Meta / Delete */}
        <div className="flex items-center gap-2.5">
          <Link
            to={`/ai-assistant?projectId=${project.id}&tab=risks`}
            className="flex items-center gap-1.5 text-xs font-semibold text-white bg-[#101C2C] hover:bg-[#182940] px-3 py-1.5 rounded-lg transition-colors"
          >
            <Bot className="h-3.5 w-3.5 text-[#14B8A6]" />
            <span>AI Insights</span>
          </Link>

          {project.repositoryUrl && (
            <a
              href={project.repositoryUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 text-xs font-medium text-[#0D9488] hover:text-[#14B8A6] bg-teal-50 border border-teal-200 px-2.5 py-1.5 rounded-lg transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Repository</span>
            </a>
          )}

          <button
            onClick={handleDeleteProject}
            className="p-2 text-[#64748B] hover:text-[#DC2626] hover:bg-red-50 rounded-lg transition-colors"
            title="Delete Project"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[#E2E8F0]">
        <button
          onClick={() => setActiveTab('board')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'board'
              ? 'border-[#14B8A6] text-[#0D9488] font-semibold'
              : 'border-transparent text-[#64748B] hover:text-[#101C2C]'
          }`}
        >
          <Kanban className="h-4 w-4" />
          <span>Kanban Board</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-[#64748B]">
            {tasks.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('backlog')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'backlog'
              ? 'border-[#14B8A6] text-[#0D9488] font-semibold'
              : 'border-transparent text-[#64748B] hover:text-[#101C2C]'
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>Backlog & Sprints</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-[#64748B]">
            {sprints.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('issues')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'issues'
              ? 'border-[#14B8A6] text-[#0D9488] font-semibold'
              : 'border-transparent text-[#64748B] hover:text-[#101C2C]'
          }`}
        >
          <Bug className="h-4 w-4" />
          <span>Issues & Bugs</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-[#64748B]">
            {issues.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('members')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'members'
              ? 'border-[#14B8A6] text-[#0D9488] font-semibold'
              : 'border-transparent text-[#64748B] hover:text-[#101C2C]'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Team Members</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-[#64748B]">
            {members.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('github')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'github'
              ? 'border-[#14B8A6] text-[#0D9488] font-semibold'
              : 'border-transparent text-[#64748B] hover:text-[#101C2C]'
          }`}
        >
          <GitBranch className="h-4 w-4" />
          <span>GitHub</span>
        </button>

        <button
          onClick={() => setActiveTab('activity')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'activity'
              ? 'border-[#14B8A6] text-[#0D9488] font-semibold'
              : 'border-transparent text-[#64748B] hover:text-[#101C2C]'
          }`}
        >
          <Activity className="h-4 w-4" />
          <span>Activity Stream</span>
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === 'board' && (
        <KanbanBoard
          projectId={project.id}
          tasks={tasks}
          projectMembers={members}
          sprints={sprints}
          onTasksChange={setTasks}
        />
      )}

      {activeTab === 'backlog' && (
        <BacklogView
          projectId={project.id}
          sprints={sprints}
          tasks={tasks}
          projectMembers={members}
          onSprintsChange={setSprints}
          onTasksChange={setTasks}
        />
      )}

      {activeTab === 'issues' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#101C2C]">Project Defect Tracking</h3>
              <p className="text-xs text-[#64748B]">
                Bugs, blockers, and regression issues reported for [{project.key}] {project.name}.
              </p>
            </div>
            <button
              onClick={() => setShowCreateIssueModal(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors shadow-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Report Bug</span>
            </button>
          </div>

          <IssueTable issues={issues} />

          <CreateIssueModal
            isOpen={showCreateIssueModal}
            onClose={() => setShowCreateIssueModal(false)}
            onIssueCreated={(newBug) => setIssues((prev) => [newBug, ...prev])}
            defaultProjectId={project.id}
            organizationId={activeOrg?.id}
          />
        </div>
      )}

      {activeTab === 'members' && (
        <div className="space-y-4 max-w-3xl">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#101C2C]">Project Contributors</h3>
              <p className="text-xs text-[#64748B]">
                Manage developers and leads assigned to this project.
              </p>
            </div>
            <button
              onClick={handleOpenAddMember}
              className="flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors shadow-xs"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add Member</span>
            </button>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0] overflow-hidden shadow-xs">
            {members.map((m) => {
              const isPM = project.projectManagerId === m.userId;
              return (
                <div
                  key={m.id}
                  className="p-3.5 flex items-center justify-between hover:bg-[#F8FAFC]"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-full bg-[#101C2C] flex items-center justify-center text-xs font-bold text-[#14B8A6]">
                      {m.user.name.charAt(0)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#101C2C]">{m.user.name}</span>
                        {isPM && (
                          <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded bg-teal-50 text-[#0D9488] border border-teal-200">
                            Project Manager
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#64748B]">{m.user.email}</span>
                    </div>
                  </div>

                  {!isPM && (
                    <button
                      onClick={() => handleRemoveMember(m.userId, m.user.name)}
                      className="p-1.5 text-[#64748B] hover:text-[#DC2626] rounded transition-colors"
                      title="Remove from project"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add Member Modal */}
          {showAddMemberModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101C2C]/50 backdrop-blur-xs p-4 overflow-y-auto">
              <div className="relative w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white shadow-xl p-6 space-y-4">
                <h3 className="text-base font-semibold text-[#101C2C]">
                  Add Team Member to Project
                </h3>
                {orgMembers.length === 0 ? (
                  <div className="space-y-3 py-2">
                    <p className="text-xs text-[#64748B]">
                      All organization members are already assigned to this project.
                    </p>
                    <Link
                      to="/team"
                      className="inline-flex items-center gap-1.5 text-xs text-[#0D9488] hover:text-[#14B8A6] font-medium"
                    >
                      <span>Invite more developers to organization</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                ) : (
                  <form onSubmit={handleAddMemberSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#1E293B] mb-1">
                        Select Member
                      </label>
                      <select
                        value={selectedUserIdToAdd}
                        onChange={(e) => setSelectedUserIdToAdd(e.target.value)}
                        className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                      >
                        {orgMembers.map((om: any) => (
                          <option key={om.userId} value={om.userId}>
                            {om.user?.name} ({om.user?.email}) - {om.role}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
                      <button
                        type="button"
                        onClick={() => setShowAddMemberModal(false)}
                        className="px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={addingMember}
                        className="rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] disabled:opacity-50"
                      >
                        {addingMember ? 'Adding...' : 'Add to Project'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'github' && <ProjectGitHubTab projectId={project.id} />}

      {activeTab === 'activity' && (
        <div className="space-y-3 max-w-3xl">
          <h3 className="text-sm font-semibold text-[#101C2C]">Project Activity History</h3>
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3 shadow-xs">
            {activities.length === 0 ? (
              <p className="text-xs text-[#64748B] italic">
                No activity recorded for this project yet.
              </p>
            ) : (
              activities.map((a) => (
                <div
                  key={a.id}
                  className="flex items-start gap-3 text-xs border-b border-[#E2E8F0] pb-3 last:border-0 last:pb-0"
                >
                  <div className="h-6 w-6 rounded-full bg-[#101C2C] flex items-center justify-center text-[10px] font-bold text-[#14B8A6] mt-0.5">
                    {a.user.name.charAt(0)}
                  </div>
                  <div className="flex-1 space-y-0.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#101C2C]">{a.user.name}</span>
                      <span className="text-[10px] text-[#64748B]">
                        {new Date(a.createdAt).toLocaleDateString()}{' '}
                        {new Date(a.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-[#64748B]">{a.details || a.action}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
