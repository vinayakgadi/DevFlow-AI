import React, { useState, useEffect, useCallback } from 'react';
import { CheckSquare, Search, Clock, Plus } from 'lucide-react';
import { Task, TaskStatus, TaskPriority, getTasks } from '../services/task.service';
import { Project, getProjects } from '../services/project.service';
import { useAuth } from '../context/AuthContext';
import { TaskDetailModal } from '../components/tasks/TaskDetailModal';
import { CreateTaskModal } from '../components/tasks/CreateTaskModal';

export const TasksPage: React.FC = () => {
  const { activeOrg, user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [onlyMyTasks, setOnlyMyTasks] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'createdAt' | 'dueDate' | 'priority'>('createdAt');

  // Modals
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    if (!activeOrg) return;
    try {
      setLoading(true);
      const orgProjects = await getProjects(activeOrg.id);
      setProjects(orgProjects);

      const allTasks = await getTasks({
        organizationId: activeOrg.id,
        projectId: selectedProjectId !== 'ALL' ? selectedProjectId : undefined,
        status: statusFilter !== 'ALL' ? (statusFilter as TaskStatus) : undefined,
        priority: priorityFilter !== 'ALL' ? (priorityFilter as TaskPriority) : undefined,
        assigneeId: onlyMyTasks && user ? user.id : undefined,
        search: searchQuery || undefined,
        sortBy,
      });

      setTasks(allTasks);
    } catch (err) {
      console.error('Failed to load tasks:', err);
    } finally {
      setLoading(false);
    }
  }, [activeOrg, selectedProjectId, statusFilter, priorityFilter, onlyMyTasks, searchQuery, sortBy, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const currentProject = projects.find((p) => p.id === selectedProjectId) || projects[0];

  const getTaskStatusBadge = (status: TaskStatus) => {
    switch (status) {
      case 'DONE':
        return 'bg-green-50 text-[#16A34A] border-green-200';
      case 'IN_PROGRESS':
        return 'bg-teal-50 text-[#0D9488] border-teal-200';
      case 'IN_REVIEW':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'TODO':
        return 'bg-blue-50 text-[#2563EB] border-blue-200';
      case 'BACKLOG':
      default:
        return 'bg-slate-100 text-[#64748B] border-[#E2E8F0]';
    }
  };

  const getTaskPriorityBadge = (priority: TaskPriority) => {
    switch (priority) {
      case 'URGENT':
        return 'bg-red-50 text-[#DC2626] border-red-200';
      case 'HIGH':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'MEDIUM':
        return 'bg-teal-50 text-[#0D9488] border-teal-200';
      case 'LOW':
      default:
        return 'bg-slate-100 text-[#64748B] border-[#E2E8F0]';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#101C2C] tracking-tight">Tasks Workspace</h1>
          <p className="text-xs text-[#64748B]">
            View, filter, and prioritize tasks across all projects in{' '}
            <span className="text-[#0D9488] font-medium">{activeOrg?.name}</span>.
          </p>
        </div>
        {projects.length > 0 && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 rounded-lg bg-[#14B8A6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors shadow-xs"
          >
            <Plus className="h-4 w-4" />
            <span>Create Task</span>
          </button>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter tasks..."
              className="h-8 pl-8 pr-3 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20 w-48 md:w-60"
            />
          </div>

          {/* Project filter */}
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
          >
            <option value="ALL">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.key} - {p.name}
              </option>
            ))}
          </select>

          {/* Status filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
          >
            <option value="ALL">All Statuses</option>
            <option value="BACKLOG">Backlog</option>
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="IN_REVIEW">In Review</option>
            <option value="DONE">Done</option>
          </select>

          {/* Priority filter */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
          >
            <option value="ALL">All Priorities</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
          </select>

          {/* Only My Tasks Toggle */}
          <button
            onClick={() => setOnlyMyTasks(!onlyMyTasks)}
            className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors ${
              onlyMyTasks
                ? 'bg-teal-50 border-[#14B8A6] text-[#0D9488]'
                : 'bg-white border-[#E2E8F0] text-[#64748B] hover:text-[#101C2C]'
            }`}
          >
            Assigned to Me
          </button>
        </div>

        {/* Sort By */}
        <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
          <span>Sort:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none"
          >
            <option value="createdAt">Date Created</option>
            <option value="dueDate">Due Date</option>
            <option value="priority">Priority</option>
          </select>
        </div>
      </div>

      {/* Tasks Table / List */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#14B8A6] border-t-transparent" />
          <p className="text-xs text-[#64748B]">Loading tasks...</p>
        </div>
      ) : tasks.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-12 text-center space-y-3 shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488] border border-teal-200">
            <CheckSquare className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-semibold text-[#101C2C]">No tasks match your filter</h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            Try adjusting your search criteria, or create a new task to track progress.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0] overflow-hidden shadow-xs">
          {tasks.map((task) => {
            const isOverdue =
              task.dueDate &&
              new Date(task.dueDate) < new Date() &&
              task.status !== 'DONE';

            return (
              <div
                key={task.id}
                onClick={() => setSelectedTaskId(task.id)}
                className="p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 flex-1 min-w-[280px]">
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0] group-hover:text-[#0D9488] group-hover:border-teal-200 transition-colors">
                    {task.taskKey}
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#101C2C] group-hover:text-[#0D9488] transition-colors">
                      {task.title}
                    </h4>
                    <div className="flex items-center gap-2 text-[10px] text-[#64748B] mt-0.5">
                      <span>Project: {task.project?.name}</span>
                      {task.sprint && <span>• Sprint: {task.sprint.name}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  {/* Status Badge */}
                  <span
                    className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${getTaskStatusBadge(
                      task.status
                    )}`}
                  >
                    {task.status.replace('_', ' ')}
                  </span>

                  {/* Priority Badge */}
                  <span
                    className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${getTaskPriorityBadge(
                      task.priority
                    )}`}
                  >
                    {task.priority}
                  </span>

                  {/* Assignee */}
                  {task.assignee ? (
                    <div
                      className="h-6 w-6 rounded-full bg-[#101C2C] flex items-center justify-center text-[10px] font-bold text-[#14B8A6]"
                      title={`Assigned to ${task.assignee.name}`}
                    >
                      {task.assignee.name.charAt(0)}
                    </div>
                  ) : (
                    <div className="h-6 w-6 rounded-full border border-dashed border-[#E2E8F0] flex items-center justify-center text-[10px] text-[#64748B]">
                      ?
                    </div>
                  )}

                  {/* Due Date */}
                  {task.dueDate && (
                    <span
                      className={`flex items-center gap-1 text-[11px] ${
                        isOverdue ? 'text-[#DC2626] font-medium' : 'text-[#64748B]'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {new Date(task.dueDate).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Task Detail Modal */}
      {selectedTaskId && currentProject && (
        <TaskDetailModal
          taskId={selectedTaskId}
          projectMembers={currentProject.members || []}
          sprints={[]}
          onClose={() => setSelectedTaskId(null)}
          onTaskUpdated={(updated) => {
            setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          }}
          onTaskDeleted={(deletedId) => {
            setTasks((prev) => prev.filter((t) => t.id !== deletedId));
            setSelectedTaskId(null);
          }}
        />
      )}

      {/* Create Task Modal */}
      {showCreateModal && currentProject && (
        <CreateTaskModal
          projectId={currentProject.id}
          projectMembers={currentProject.members || []}
          sprints={[]}
          onClose={() => setShowCreateModal(false)}
          onTaskCreated={(newTask) => {
            setTasks((prev) => [newTask, ...prev]);
            setShowCreateModal(false);
          }}
        />
      )}
    </div>
  );
};
