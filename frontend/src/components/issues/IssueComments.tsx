import React, { useState } from 'react';
import {
  MessageSquare,
  Search,
  Send,
  Trash2,
  Clock,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { IssueComment } from '../../services/issue.service';

interface Props {
  comments: IssueComment[];
  currentUserId?: string;
  onAddComment: (content: string, isInvestigationNote: boolean) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
}

export const IssueComments: React.FC<Props> = ({
  comments,
  currentUserId,
  onAddComment,
  onDeleteComment,
}) => {
  const [content, setContent] = useState('');
  const [isInvestigationNote, setIsInvestigationNote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    setSubmitting(true);
    setError(null);
    try {
      await onAddComment(content.trim(), isInvestigationNote);
      setContent('');
      setIsInvestigationNote(false);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to post note');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    if (!confirm('Are you sure you want to delete this comment?')) return;
    setDeletingId(commentId);
    try {
      await onDeleteComment(commentId);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || 'Failed to delete comment');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-[#101C2C] flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#14B8A6]" />
          <span>Discussion & Investigation Notes ({comments.length})</span>
        </h3>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Add Comment Box */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-3 shadow-xs"
      >
        <textarea
          rows={3}
          placeholder="Add an update, repro observation, or technical investigation notes..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#1E293B] text-sm placeholder-[#64748B] focus:outline-none focus:bg-white focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {/* Investigation Note Toggle */}
          <label className="flex items-center gap-2 cursor-pointer text-xs select-none">
            <input
              type="checkbox"
              checked={isInvestigationNote}
              onChange={(e) => setIsInvestigationNote(e.target.checked)}
              className="w-4 h-4 rounded text-[#14B8A6] bg-white border-[#CBD5E1] focus:ring-[#14B8A6]"
            />
            <span
              className={`font-medium flex items-center gap-1.5 ${
                isInvestigationNote ? 'text-amber-700' : 'text-[#64748B]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              Mark as Technical Investigation Note
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting || !content.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#14B8A6] hover:bg-[#0D9488] text-white rounded-lg text-xs font-semibold shadow-xs transition-colors disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'Posting...' : 'Post Comment'}</span>
          </button>
        </div>
      </form>

      {/* Comments List */}
      <div className="space-y-4">
        {comments.length === 0 ? (
          <div className="text-center py-8 text-[#64748B] text-xs italic bg-white rounded-xl border border-[#E2E8F0]">
            No discussion or investigation notes recorded yet.
          </div>
        ) : (
          comments.map((comment) => {
            const isAuthor = currentUserId === comment.userId;
            const isNote = comment.isInvestigationNote;

            return (
              <div
                key={comment.id}
                className={`p-4 rounded-xl border transition-all ${
                  isNote
                    ? 'bg-amber-50/70 border-amber-200'
                    : 'bg-white border-[#E2E8F0] shadow-xs'
                }`}
              >
                {/* Comment Header */}
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-[#101C2C] text-[#14B8A6] font-bold text-xs flex items-center justify-center">
                      {comment.user.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#101C2C]">
                          {comment.user.name}
                        </span>
                        {isNote && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                            <Sparkles className="w-2.5 h-2.5" />
                            Investigation Note
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-[#64748B]">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(comment.createdAt).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>

                  {isAuthor && (
                    <button
                      onClick={() => handleDelete(comment.id)}
                      disabled={deletingId === comment.id}
                      className="p-1.5 text-[#64748B] hover:text-[#DC2626] rounded-lg hover:bg-red-50 transition-colors"
                      title="Delete Comment"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Comment Content */}
                <div className="text-sm text-[#1E293B] whitespace-pre-wrap pl-9 font-normal leading-relaxed">
                  {comment.content}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
