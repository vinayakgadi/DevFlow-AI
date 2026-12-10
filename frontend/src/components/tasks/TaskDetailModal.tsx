import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  User,
  AlertCircle,
  MessageSquare,
  Trash2,
  Send,
  Clock,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import {
  Task,
  TaskStatus,
  TaskPriority,
  getTaskById,
  updateTask,
  deleteTask,
} from '../../services/task.service';
import {
  TaskComment,
  getTaskComments,
  createComment,
  deleteComment,
} from '../../services/comment.service';
import { ProjectMember } from '../../services/project.service';
import { Sprint } from '../../services/sprint.service';
import { useAuth } from '../../context/AuthContext';
import { GitHubLinksSection } from '../github/GitHubLinksSection';

interface TaskDetailModalProps {
  taskId: string;
  projectMembers: ProjectMember[];
  sprints: Sprint[];
  onClose: () => void;
  onTaskUpdated: (updatedTask: Task) => void;
  onTaskDeleted: (taskId: string) => void;
}

export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({
  taskId,
  projectMembers,
  sprints,
  onClose,
  onTaskUpdated,
  onTaskDeleted,
}) => {
  const { activeOrg } = useAuth();
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [sprintId, setSprintId] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>('');

  // Comments
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadTaskDetails() {
      try {
        setLoading(true);
        const fetched = await getTaskById(taskId);
        if (!isMounted) return;
        setTask(fetched);
        setTitle(fetched.title);
        setDescription(fetched.description || '');
        setStatus(fetched.status);
        setPriority(fetched.priority);
        setAssigneeId(fetched.assigneeId || '');
        setSprintId(fetched.sprintId || '');
        setDueDate(fetched.dueDate ? fetched.dueDate.split('T')[0] : '');

        const commentsList = await getTaskComments(taskId);
        if (isMounted) setComments(commentsList);
      } catch (err: any) {
        if (isMounted) {
          setError(err?.response?.data?.error?.message || err?.message || 'Failed to load task details');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadTaskDetails();
    return () => {
      isMounted = false;
    };
  }, [taskId]);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!title.trim()) return;

    try {
      setSaving(true);
      setError(null);
      const updated = await updateTask(taskId, {
        title: title.trim(),
        description: description.trim() || null,
        status,
        priority,
        assigneeId: assigneeId || null,
        sprintId: sprintId || null,
        dueDate: dueDate ? new Date(dueDate).toISOString() : null,
      });
      setTask(updated);
      onTaskUpdated(updated);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to update task');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Are you sure you want to delete task ${task?.taskKey}?`)) return;
    try {
      setSaving(true);
      await deleteTask(taskId);
      onTaskDeleted(taskId);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to delete task');
      setSaving(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    try {
      setSubmittingComment(true);
      const created = await createComment(taskId, newComment.trim());
      setComments((prev) => [...prev, created]);
      setNewComment('');
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to post comment');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteComment(taskId, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to delete comment');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101C2C]/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-3xl rounded-xl border border-[#E2E8F0] bg-white shadow-xl overflow-hidden my-8">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4 bg-[#F8FAFC]">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-teal-50 text-[#0D9488] border border-teal-200">
              {task?.taskKey || 'TASK'}
            </span>
            <span className="text-xs text-[#64748B]">
              Project: <span className="text-[#101C2C] font-semibold">{task?.project?.name}</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDelete}
              disabled={saving}
              className="p-1.5 text-[#DC2626] hover:bg-red-50 rounded-lg transition-colors"
              title="Delete Task"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-[#64748B] hover:text-[#101C2C] hover:bg-white rounded-lg transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-[#DC2626] text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#14B8A6] border-t-transparent" />
            <p className="text-xs text-[#64748B]">Loading task data...</p>
          </div>
        ) : (
          <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6 max-h-[75vh] overflow-y-auto">
            {/* Left Column: Title, Description, Comments */}
            <div className="md:col-span-2 space-y-6">
              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={() => handleSave()}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm text-[#101C2C] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20 font-medium"
                  placeholder="Task summary..."
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Description</label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  onBlur={() => handleSave()}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20 resize-none leading-relaxed"
                  placeholder="Add details, acceptance criteria, steps to reproduce..."
                />
              </div>

              {/* GitHub Branch & Pull Request Links */}
              {activeOrg?.id && task && (
                <GitHubLinksSection
                  organizationId={activeOrg.id}
                  projectId={task.projectId}
                  taskId={task.id}
                />
              )}

              {/* Discussion & Comments */}
              <div className="border-t border-[#E2E8F0] pt-5 space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#101C2C]">
                  <MessageSquare className="h-4 w-4 text-[#14B8A6]" />
                  <span>Discussion & Comments ({comments.length})</span>
                </div>

                <div className="space-y-3">
                  {comments.length === 0 ? (
                    <p className="text-xs text-[#64748B] italic">
                      No comments yet. Start the conversation!
                    </p>
                  ) : (
                    comments.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="h-5 w-5 rounded-full bg-[#101C2C] flex items-center justify-center text-[10px] font-bold text-[#14B8A6]">
                              {c.user.name.charAt(0)}
                            </div>
                            <span className="text-xs font-semibold text-[#101C2C]">
                              {c.user.name}
                            </span>
                            <span className="text-[10px] text-[#64748B]">
                              {new Date(c.createdAt).toLocaleDateString()}{' '}
                              {new Date(c.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <button
                            onClick={() => handleDeleteComment(c.id)}
                            className="text-[#64748B] hover:text-[#DC2626] transition-colors p-1"
                            title="Delete comment"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                        <p className="text-xs text-[#1E293B] pl-7 leading-relaxed whitespace-pre-wrap">
                          {c.content}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                {/* Add Comment Input */}
                <form onSubmit={handleAddComment} className="flex gap-2">
                  <input
                    type="text"
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder="Write a comment or update..."
                    className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                  />
                  <button
                    type="submit"
                    disabled={submittingComment || !newComment.trim()}
                    className="flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] disabled:opacity-50 transition-colors"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Post</span>
                  </button>
                </form>
              </div>
            </div>

            {/* Right Column: Meta Attributes */}
            <div className="space-y-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <h4 className="text-xs font-semibold text-[#64748B] uppercase tracking-wider mb-2">
                Attributes
              </h4>

              <div>
                <label className="block text-[11px] font-medium text-[#1E293B] mb-1 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#14B8A6]" /> Status
                </label>
                <select
                  value={status}
                  onChange={(e) => {
                    const newStatus = e.target.value as TaskStatus;
                    setStatus(newStatus);
                    updateTask(taskId, { status: newStatus })
                      .then((updated) => {
                        setTask(updated);
                        onTaskUpdated(updated);
                      })
                      .catch((err) => setError(err?.response?.data?.error?.message || err?.message || 'Failed to update status'));
                  }}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                >
                  <option value="BACKLOG">Backlog</option>
                  <option value="TODO">To Do</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="IN_REVIEW">In Review</option>
                  <option value="DONE">Done</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#1E293B] mb-1 flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5 text-[#F59E0B]" /> Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => {
                    const newPri = e.target.value as TaskPriority;
                    setPriority(newPri);
                    updateTask(taskId, { priority: newPri })
                      .then((updated) => {
                        setTask(updated);
                        onTaskUpdated(updated);
                      })
                      .catch((err) => setError(err?.response?.data?.error?.message || err?.message || 'Failed to update priority'));
                  }}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#1E293B] mb-1 flex items-center gap-1">
                  <User className="h-3.5 w-3.5 text-[#64748B]" /> Assignee
                </label>
                <select
                  value={assigneeId}
                  onChange={(e) => {
                    const newAssignee = e.target.value;
                    setAssigneeId(newAssignee);
                    updateTask(taskId, { assigneeId: newAssignee || null })
                      .then((updated) => {
                        setTask(updated);
                        onTaskUpdated(updated);
                      })
                      .catch((err) => setError(err?.response?.data?.error?.message || err?.message || 'Failed to update assignee'));
                  }}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                >
                  <option value="">Unassigned</option>
                  {projectMembers.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.user.name} ({m.user.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#1E293B] mb-1 flex items-center gap-1">
                  <Layers className="h-3.5 w-3.5 text-[#64748B]" /> Sprint
                </label>
                <select
                  value={sprintId}
                  onChange={(e) => {
                    const newSprint = e.target.value;
                    setSprintId(newSprint);
                    updateTask(taskId, { sprintId: newSprint || null })
                      .then((updated) => {
                        setTask(updated);
                        onTaskUpdated(updated);
                      })
                      .catch((err) => setError(err?.response?.data?.error?.message || err?.message || 'Failed to update sprint'));
                  }}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                >
                  <option value="">No Sprint (Backlog)</option>
                  {sprints.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#1E293B] mb-1 flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[#64748B]" /> Due Date
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => {
                    const newDate = e.target.value;
                    setDueDate(newDate);
                    updateTask(taskId, {
                      dueDate: newDate ? new Date(newDate).toISOString() : null,
                    })
                      .then((updated) => {
                        setTask(updated);
                        onTaskUpdated(updated);
                      })
                      .catch((err) => setError(err?.response?.data?.error?.message || err?.message || 'Failed to update due date'));
                  }}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                />
              </div>

              <div className="pt-4 border-t border-[#E2E8F0] space-y-1.5 text-[10px] text-[#64748B]">
                <div className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  <span>Created: {task ? new Date(task.createdAt).toLocaleDateString() : '-'}</span>
                </div>
                <div>Created by: {task?.creator?.name || 'Unknown'}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
