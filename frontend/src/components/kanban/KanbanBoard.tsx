import React, { useState } from 'react';
import { Plus, Search, Filter, Clock, MessageSquare } from 'lucide-react';
import {
  Task,
  TaskStatus,
  TaskPriority,
  updateTask,
} from '../../services/task.service';
import { ProjectMember } from '../../services/project.service';
import { Sprint } from '../../services/sprint.service';
import { TaskDetailModal } from '../tasks/TaskDetailModal';
import { CreateTaskModal } from '../tasks/CreateTaskModal';

interface KanbanBoardProps {
  projectId: string;
  tasks: Task[];
  projectMembers: ProjectMember[];
  sprints: Sprint[];
  onTasksChange: (updatedTasks: Task[]) => void;
}

const COLUMNS: { id: TaskStatus; label: string; color: string; bgBadge: string }[] = [
  {
    id: 'BACKLOG',
    label: 'Backlog',
    color: 'text-[#64748B]',
    bgBadge: 'bg-slate-100 text-[#64748B] border-[#E2E8F0]',
  },
  {
    id: 'TODO',
    label: 'To Do',
    color: 'text-[#2563EB]',
    bgBadge: 'bg-blue-50 text-[#2563EB] border-blue-200',
  },
  {
    id: 'IN_PROGRESS',
    label: 'In Progress',
    color: 'text-[#0D9488]',
    bgBadge: 'bg-teal-50 text-[#0D9488] border-teal-200',
  },
  {
    id: 'IN_REVIEW',
    label: 'In Review',
    color: 'text-amber-700',
    bgBadge: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  {
    id: 'DONE',
    label: 'Done',
    color: 'text-[#16A34A]',
    bgBadge: 'bg-green-50 text-[#16A34A] border-green-200',
  },
];

const PRIORITY_BADGES: Record<TaskPriority, { label: string; classes: string }> = {
  LOW: { label: 'Low', classes: 'bg-slate-100 text-[#64748B] border-[#E2E8F0]' },
  MEDIUM: { label: 'Medium', classes: 'bg-teal-50 text-[#0D9488] border-teal-200' },
  HIGH: { label: 'High', classes: 'bg-amber-50 text-amber-700 border-amber-200' },
  URGENT: { label: 'Urgent', classes: 'bg-red-50 text-[#DC2626] border-red-200' },
};

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  projectId,
  tasks,
  projectMembers,
  sprints,
  onTasksChange,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL');
  const [sprintFilter, setSprintFilter] = useState<string>('ALL');

  // Drag and drop state
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);

  // Modals state
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [creatingInColumn, setCreatingInColumn] = useState<TaskStatus | null>(null);

  // Filter tasks
  const filteredTasks = tasks.filter((task) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchTitle = task.title.toLowerCase().includes(q);
      const matchKey = task.taskKey.toLowerCase().includes(q);
      if (!matchTitle && !matchKey) return false;
    }
    if (priorityFilter !== 'ALL' && task.priority !== priorityFilter) return false;
    if (assigneeFilter !== 'ALL') {
      if (assigneeFilter === 'UNASSIGNED' && task.assigneeId) return false;
      if (assigneeFilter !== 'UNASSIGNED' && task.assigneeId !== assigneeFilter) return false;
    }
    if (sprintFilter !== 'ALL') {
      if (sprintFilter === 'NONE' && task.sprintId) return false;
      if (sprintFilter !== 'NONE' && task.sprintId !== sprintFilter) return false;
    }
    return true;
  });

  // Drag Handlers
  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
    setDraggedTaskId(taskId);
  };

  const handleDragOver = (e: React.DragEvent, columnId: TaskStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== columnId) {
      setDragOverColumn(columnId);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = async (e: React.DragEvent, targetStatus: TaskStatus) => {
    e.preventDefault();
    setDragOverColumn(null);
    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    setDraggedTaskId(null);

    if (!taskId) return;

    const taskToMove = tasks.find((t) => t.id === taskId);
    if (!taskToMove || taskToMove.status === targetStatus) return;

    // Optimistic UI update
    const previousTasks = [...tasks];
    const updatedTasks = tasks.map((t) =>
      t.id === taskId ? { ...t, status: targetStatus, order: 0 } : t
    );
    onTasksChange(updatedTasks);

    try {
      await updateTask(taskId, {
        status: targetStatus,
        order: 0,
      });
    } catch (err) {
      console.error('Failed to move task on backend, reverting...', err);
      onTasksChange(previousTasks);
    }
  };

  const handleTaskUpdated = (updatedTask: Task) => {
    const nextTasks = tasks.map((t) => (t.id === updatedTask.id ? updatedTask : t));
    onTasksChange(nextTasks);
  };

  const handleTaskDeleted = (taskId: string) => {
    const nextTasks = tasks.filter((t) => t.id !== taskId);
    onTasksChange(nextTasks);
    setSelectedTaskId(null);
  };

  const handleTaskCreated = (newTask: Task) => {
    onTasksChange([...tasks, newTask]);
    setCreatingInColumn(null);
  };

  return (
    <div className="space-y-4">
      {/* Board Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks or key..."
              className="h-8 pl-8 pr-3 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20 w-44 md:w-56"
            />
          </div>

          {/* Priority filter */}
          <div className="flex items-center gap-1.5 text-xs">
            <Filter className="h-3.5 w-3.5 text-[#64748B]" />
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
          </div>

          {/* Assignee filter */}
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
          >
            <option value="ALL">All Assignees</option>
            <option value="UNASSIGNED">Unassigned</option>
            {projectMembers.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.user.name}
              </option>
            ))}
          </select>

          {/* Sprint filter */}
          <select
            value={sprintFilter}
            onChange={(e) => setSprintFilter(e.target.value)}
            className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
          >
            <option value="ALL">All Sprints</option>
            <option value="NONE">No Sprint (Backlog)</option>
            {sprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={() => setCreatingInColumn('TODO')}
          className="flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors shadow-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Task</span>
        </button>
      </div>

      {/* Columns Container */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5 items-start overflow-x-auto pb-4">
        {COLUMNS.map((col) => {
          const colTasks = filteredTasks.filter((t) => t.status === col.id);
          const isOver = dragOverColumn === col.id;

          return (
            <div
              key={col.id}
              onDragOver={(e) => handleDragOver(e, col.id)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, col.id)}
              className={`flex flex-col rounded-xl border transition-all min-h-[500px] ${
                isOver
                  ? 'border-[#14B8A6] bg-teal-50/40 shadow-sm'
                  : 'border-[#E2E8F0] bg-[#F1F5F9]/70'
              }`}
            >
              {/* Column Header */}
              <div className="p-3 border-b border-[#E2E8F0] flex items-center justify-between bg-white rounded-t-xl">
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-semibold ${col.color}`}>{col.label}</span>
                  <span
                    className={`text-[10px] font-mono font-medium px-1.5 py-0.5 rounded-full border ${col.bgBadge}`}
                  >
                    {colTasks.length}
                  </span>
                </div>
                <button
                  onClick={() => setCreatingInColumn(col.id)}
                  className="p-1 text-[#64748B] hover:text-[#101C2C] hover:bg-[#F8FAFC] rounded transition-colors"
                  title={`Add task to ${col.label}`}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Tasks List Drop Area */}
              <div className="p-2 space-y-2.5 flex-1">
                {colTasks.length === 0 ? (
                  <div
                    className={`h-28 rounded-lg border border-dashed flex flex-col items-center justify-center p-3 text-center transition-colors ${
                      isOver
                        ? 'border-[#14B8A6] bg-teal-50 text-[#0D9488]'
                        : 'border-[#CBD5E1] text-[#64748B]'
                    }`}
                  >
                    <p className="text-[11px] font-medium">Drop tasks here</p>
                  </div>
                ) : (
                  colTasks.map((task) => {
                    const isDragging = draggedTaskId === task.id;
                    const priorityBadge =
                      PRIORITY_BADGES[task.priority] || PRIORITY_BADGES.MEDIUM;
                    const isOverdue =
                      task.dueDate &&
                      new Date(task.dueDate) < new Date() &&
                      task.status !== 'DONE';

                    return (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, task.id)}
                        onClick={() => setSelectedTaskId(task.id)}
                        className={`group relative rounded-lg border border-[#E2E8F0] bg-white p-3 hover:border-[#14B8A6]/60 hover:shadow-xs transition-all cursor-grab active:cursor-grabbing space-y-2.5 ${
                          isDragging ? 'opacity-40 border-dashed border-[#14B8A6]' : ''
                        }`}
                      >
                        {/* Top: Task Key & Priority */}
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0] group-hover:text-[#0D9488] group-hover:border-teal-200 transition-colors">
                            {task.taskKey}
                          </span>
                          <span
                            className={`text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded border ${priorityBadge.classes}`}
                          >
                            {priorityBadge.label}
                          </span>
                        </div>

                        {/* Title */}
                        <p className="text-xs font-medium text-[#101C2C] line-clamp-2 leading-relaxed">
                          {task.title}
                        </p>

                        {/* Sprint badge if any */}
                        {task.sprint && (
                          <div className="text-[10px] text-[#64748B] bg-[#F8FAFC] px-1.5 py-0.5 rounded border border-[#E2E8F0] inline-block truncate max-w-full">
                            {task.sprint.name}
                          </div>
                        )}

                        {/* Footer: Date, Comments, Assignee */}
                        <div className="flex items-center justify-between pt-1.5 border-t border-[#E2E8F0] text-[10px] text-[#64748B]">
                          <div className="flex items-center gap-2">
                            {task.dueDate && (
                              <span
                                className={`flex items-center gap-1 ${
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
                            {(task._count?.comments ?? 0) > 0 && (
                              <span className="flex items-center gap-0.5 text-[#64748B]">
                                <MessageSquare className="h-3 w-3" />
                                {task._count?.comments}
                              </span>
                            )}
                          </div>

                          {/* Assignee Avatar */}
                          {task.assignee ? (
                            <div
                              className="h-5 w-5 rounded-full bg-[#101C2C] flex items-center justify-center text-[10px] font-bold text-[#14B8A6]"
                              title={`Assigned to ${task.assignee.name}`}
                            >
                              {task.assignee.name.charAt(0)}
                            </div>
                          ) : (
                            <div
                              className="h-5 w-5 rounded-full border border-dashed border-[#CBD5E1] flex items-center justify-center text-[9px] text-[#64748B]"
                              title="Unassigned"
                            >
                              ?
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Task Detail Modal */}
      {selectedTaskId && (
        <TaskDetailModal
          taskId={selectedTaskId}
          projectMembers={projectMembers}
          sprints={sprints}
          onClose={() => setSelectedTaskId(null)}
          onTaskUpdated={handleTaskUpdated}
          onTaskDeleted={handleTaskDeleted}
        />
      )}

      {/* Create Task Modal */}
      {creatingInColumn && (
        <CreateTaskModal
          projectId={projectId}
          initialStatus={creatingInColumn}
          projectMembers={projectMembers}
          sprints={sprints}
          onClose={() => setCreatingInColumn(null)}
          onTaskCreated={handleTaskCreated}
        />
      )}
    </div>
  );
};
