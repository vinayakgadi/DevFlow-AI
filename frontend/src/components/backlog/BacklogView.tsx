import React, { useState } from 'react';
import {
  Play,
  CheckCircle,
  Plus,
  ChevronDown,
  ChevronRight,
  Layers,
  Calendar,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import {
  Sprint,
  createSprint,
  updateSprint,
  deleteSprint,
} from '../../services/sprint.service';
import { Task, updateTask } from '../../services/task.service';
import { ProjectMember } from '../../services/project.service';
import { TaskDetailModal } from '../tasks/TaskDetailModal';
import { CreateTaskModal } from '../tasks/CreateTaskModal';

interface BacklogViewProps {
  projectId: string;
  sprints: Sprint[];
  tasks: Task[];
  projectMembers: ProjectMember[];
  onSprintsChange: (updatedSprints: Sprint[]) => void;
  onTasksChange: (updatedTasks: Task[]) => void;
}

export const BacklogView: React.FC<BacklogViewProps> = ({
  projectId,
  sprints,
  tasks,
  projectMembers,
  onSprintsChange,
  onTasksChange,
}) => {
  const [expandedSprintIds, setExpandedSprintIds] = useState<Record<string, boolean>>({});
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [creatingTaskSprintId, setCreatingTaskSprintId] = useState<string | null | undefined>(undefined);
  const [showCreateSprintModal, setShowCreateSprintModal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New Sprint Form
  const [sprintName, setSprintName] = useState('');
  const [sprintGoal, setSprintGoal] = useState('');
  const [sprintStartDate, setSprintStartDate] = useState('');
  const [sprintEndDate, setSprintEndDate] = useState('');
  const [creatingSprint, setCreatingSprint] = useState(false);

  const toggleSprintExpand = (sprintId: string) => {
    setExpandedSprintIds((prev) => ({
      ...prev,
      [sprintId]: prev[sprintId] === undefined ? false : !prev[sprintId],
    }));
  };

  const isExpanded = (sprintId: string) => expandedSprintIds[sprintId] !== false;

  const handleStartSprint = async (sprint: Sprint) => {
    try {
      setError(null);
      const updated = await updateSprint(sprint.id, { status: 'ACTIVE' });
      onSprintsChange(sprints.map((s) => (s.id === sprint.id ? updated : s)));
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to start sprint');
    }
  };

  const handleCompleteSprint = async (sprint: Sprint) => {
    if (!window.confirm(`Complete sprint "${sprint.name}"?`)) return;
    try {
      setError(null);
      const updated = await updateSprint(sprint.id, { status: 'COMPLETED' });
      onSprintsChange(sprints.map((s) => (s.id === sprint.id ? updated : s)));
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to complete sprint');
    }
  };

  const handleDeleteSprint = async (sprintId: string) => {
    if (!window.confirm('Delete this sprint? Tasks will be returned to the backlog.')) return;
    try {
      setError(null);
      await deleteSprint(sprintId);
      onSprintsChange(sprints.filter((s) => s.id !== sprintId));
      onTasksChange(tasks.map((t) => (t.sprintId === sprintId ? { ...t, sprintId: null } : t)));
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to delete sprint');
    }
  };

  const handleCreateSprintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sprintName.trim()) return;

    try {
      setCreatingSprint(true);
      setError(null);
      const newSprint = await createSprint(projectId, {
        name: sprintName.trim(),
        goal: sprintGoal.trim() || undefined,
        startDate: sprintStartDate ? new Date(sprintStartDate).toISOString() : undefined,
        endDate: sprintEndDate ? new Date(sprintEndDate).toISOString() : undefined,
      });

      onSprintsChange([newSprint, ...sprints]);
      setSprintName('');
      setSprintGoal('');
      setSprintStartDate('');
      setSprintEndDate('');
      setShowCreateSprintModal(false);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to create sprint');
    } finally {
      setCreatingSprint(false);
    }
  };

  const handleMoveTaskToSprint = async (taskId: string, targetSprintId: string | null) => {
    try {
      setError(null);
      const updated = await updateTask(taskId, { sprintId: targetSprintId });
      onTasksChange(tasks.map((t) => (t.id === taskId ? updated : t)));
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to move task');
    }
  };

  const backlogTasks = tasks.filter((t) => !t.sprintId);

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#101C2C] tracking-tight">Backlog & Sprints</h2>
          <p className="text-xs text-[#64748B]">
            Plan iterations, organize user stories, and transition tasks into active sprints.
          </p>
        </div>
        <button
          onClick={() => setShowCreateSprintModal(true)}
          className="flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors shadow-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Create Sprint</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-[#DC2626] text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Sprints Section */}
      <div className="space-y-4">
        {sprints.map((sprint) => {
          const sprintTasks = tasks.filter((t) => t.sprintId === sprint.id);
          const expanded = isExpanded(sprint.id);
          const completedCount = sprintTasks.filter((t) => t.status === 'DONE').length;

          return (
            <div
              key={sprint.id}
              className={`rounded-xl border transition-all shadow-xs ${
                sprint.status === 'ACTIVE'
                  ? 'border-[#14B8A6]/50 bg-white ring-1 ring-[#14B8A6]/10'
                  : 'border-[#E2E8F0] bg-white'
              }`}
            >
              {/* Sprint Header */}
              <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => toggleSprintExpand(sprint.id)}
                    className="p-1 text-[#64748B] hover:text-[#101C2C] rounded transition-colors"
                  >
                    {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </button>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-[#101C2C]">{sprint.name}</span>
                      <span
                        className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${
                          sprint.status === 'ACTIVE'
                            ? 'bg-teal-50 text-[#0D9488] border-teal-200'
                            : sprint.status === 'COMPLETED'
                            ? 'bg-green-50 text-[#16A34A] border-green-200'
                            : 'bg-blue-50 text-[#2563EB] border-blue-200'
                        }`}
                      >
                        {sprint.status}
                      </span>
                    </div>

                    {sprint.goal && (
                      <p className="text-xs text-[#64748B] mt-0.5">Goal: {sprint.goal}</p>
                    )}
                  </div>
                </div>

                {/* Right controls */}
                <div className="flex items-center gap-3">
                  <div className="text-right text-[11px] text-[#64748B]">
                    <span>
                      {sprintTasks.length} tasks ({completedCount} done)
                    </span>
                    {sprint.startDate && sprint.endDate && (
                      <div className="flex items-center gap-1 text-[10px] text-[#64748B]">
                        <Calendar className="h-3 w-3" />
                        <span>
                          {new Date(sprint.startDate).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                          })}{' '}
                          -{' '}
                          {new Date(sprint.endDate).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>
                    )}
                  </div>

                  {sprint.status === 'PLANNED' && (
                    <button
                      onClick={() => handleStartSprint(sprint)}
                      className="flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Start Sprint</span>
                    </button>
                  )}

                  {sprint.status === 'ACTIVE' && (
                    <button
                      onClick={() => handleCompleteSprint(sprint)}
                      className="flex items-center gap-1.5 rounded-lg bg-[#101C2C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#182940] transition-colors"
                    >
                      <CheckCircle className="h-3.5 w-3.5 text-[#14B8A6]" />
                      <span>Complete Sprint</span>
                    </button>
                  )}

                  <button
                    onClick={() => handleDeleteSprint(sprint.id)}
                    className="p-1.5 text-[#64748B] hover:text-[#DC2626] hover:bg-red-50 rounded transition-colors"
                    title="Delete sprint"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Sprint Tasks Table */}
              {expanded && (
                <div className="p-3 space-y-1.5 bg-[#F8FAFC]/50">
                  {sprintTasks.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[#64748B] italic">
                      No tasks in this sprint yet. Move tasks from the backlog below or create one!
                    </div>
                  ) : (
                    sprintTasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 hover:border-[#14B8A6]/50 transition-colors cursor-pointer group"
                        onClick={() => setSelectedTaskId(task.id)}
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs font-semibold text-[#64748B] group-hover:text-[#0D9488]">
                            {task.taskKey}
                          </span>
                          <span className="text-xs font-medium text-[#101C2C]">{task.title}</span>
                        </div>

                        <div
                          className="flex items-center gap-2.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]">
                            {task.status}
                          </span>

                          {task.assignee ? (
                            <span className="text-[11px] text-[#64748B]">{task.assignee.name}</span>
                          ) : (
                            <span className="text-[11px] text-[#64748B] italic">Unassigned</span>
                          )}

                          <button
                            onClick={() => handleMoveTaskToSprint(task.id, null)}
                            className="text-[10px] text-[#64748B] hover:text-[#101C2C] px-2 py-1 rounded hover:bg-[#F8FAFC] border border-transparent hover:border-[#E2E8F0] transition-colors"
                            title="Move to Backlog"
                          >
                            Backlog
                          </button>
                        </div>
                      </div>
                    ))
                  )}

                  <button
                    onClick={() => setCreatingTaskSprintId(sprint.id)}
                    className="flex items-center gap-1.5 text-xs text-[#0D9488] hover:text-[#14B8A6] font-medium p-2"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Task to Sprint</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Backlog Section */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden shadow-xs">
        <div className="p-4 flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC]">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#14B8A6]" />
            <h3 className="font-semibold text-sm text-[#101C2C]">Backlog</h3>
            <span className="text-xs font-mono font-medium px-2 py-0.5 rounded-full bg-white text-[#64748B] border border-[#E2E8F0]">
              {backlogTasks.length} tasks
            </span>
          </div>

          <button
            onClick={() => setCreatingTaskSprintId(null)}
            className="flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Task</span>
          </button>
        </div>

        <div className="p-3 space-y-1.5">
          {backlogTasks.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B] italic">
              Your backlog is clear! All tasks are currently assigned to sprints.
            </div>
          ) : (
            backlogTasks.map((task) => (
              <div
                key={task.id}
                className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-3 py-2.5 hover:border-[#14B8A6]/50 transition-colors cursor-pointer group"
                onClick={() => setSelectedTaskId(task.id)}
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-semibold text-[#64748B] group-hover:text-[#0D9488]">
                    {task.taskKey}
                  </span>
                  <span className="text-xs font-medium text-[#101C2C]">{task.title}</span>
                </div>

                <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                  <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]">
                    {task.status}
                  </span>

                  {/* Move to Sprint Dropdown */}
                  {sprints.length > 0 && (
                    <select
                      onChange={(e) => {
                        if (e.target.value) handleMoveTaskToSprint(task.id, e.target.value);
                      }}
                      defaultValue=""
                      className="text-[11px] rounded border border-[#E2E8F0] bg-white px-2 py-1 text-[#1E293B] focus:border-[#14B8A6] focus:outline-none"
                    >
                      <option value="" disabled>
                        Move to Sprint...
                      </option>
                      {sprints.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Create Sprint Modal */}
      {showCreateSprintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101C2C]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="relative w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white shadow-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#101C2C]">Create New Sprint</h3>
            <form onSubmit={handleCreateSprintSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">
                  Sprint Name *
                </label>
                <input
                  type="text"
                  required
                  value={sprintName}
                  onChange={(e) => setSprintName(e.target.value)}
                  placeholder="e.g. Sprint 1 - Core Services"
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Sprint Goal</label>
                <textarea
                  rows={2}
                  value={sprintGoal}
                  onChange={(e) => setSprintGoal(e.target.value)}
                  placeholder="What is the objective or target milestone for this sprint?"
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1E293B] mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={sprintStartDate}
                    onChange={(e) => setSprintStartDate(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E293B] mb-1">End Date</label>
                  <input
                    type="date"
                    value={sprintEndDate}
                    onChange={(e) => setSprintEndDate(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setShowCreateSprintModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingSprint}
                  className="rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] disabled:opacity-50"
                >
                  {creatingSprint ? 'Creating...' : 'Create Sprint'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Task Detail Modal */}
      {selectedTaskId && (
        <TaskDetailModal
          taskId={selectedTaskId}
          projectMembers={projectMembers}
          sprints={sprints}
          onClose={() => setSelectedTaskId(null)}
          onTaskUpdated={(updated) => {
            onTasksChange(tasks.map((t) => (t.id === updated.id ? updated : t)));
          }}
          onTaskDeleted={(deletedId) => {
            onTasksChange(tasks.filter((t) => t.id !== deletedId));
            setSelectedTaskId(null);
          }}
        />
      )}

      {/* Create Task Modal */}
      {creatingTaskSprintId !== undefined && (
        <CreateTaskModal
          projectId={projectId}
          initialSprintId={creatingTaskSprintId}
          projectMembers={projectMembers}
          sprints={sprints}
          onClose={() => setCreatingTaskSprintId(undefined)}
          onTaskCreated={(newTask) => {
            onTasksChange([...tasks, newTask]);
            setCreatingTaskSprintId(undefined);
          }}
        />
      )}
    </div>
  );
};
