import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  Sliders,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  notificationService,
  NotificationItem,
  NotificationPreference,
} from '../services/notification.service';

const PREF_LABELS: Array<{
  key: keyof Omit<NotificationPreference, 'id' | 'userId'>;
  title: string;
  description: string;
}> = [
  {
    key: 'inAppEnabled',
    title: 'Master In-App Notifications',
    description: 'Enable or pause all newly generated in-app notifications.',
  },
  {
    key: 'taskAssigned',
    title: 'Task Assigned',
    description: 'Notify when a task is assigned to you.',
  },
  {
    key: 'taskStatusUpdated',
    title: 'Task Status Updates',
    description: 'Notify when tasks you follow or own change workflow status.',
  },
  {
    key: 'taskDueReminder',
    title: 'Due Date Approaching & Overdue',
    description: 'Notify when assigned tasks are due within 48 hours or become overdue.',
  },
  {
    key: 'projectMembership',
    title: 'Project Invitations & Membership',
    description: 'Notify on new invitations or when you are added to a project team.',
  },
  {
    key: 'mentions',
    title: 'Comment @Mentions',
    description: 'Notify when teammates @mention you in task or issue comments.',
  },
  {
    key: 'issueAssigned',
    title: 'Issue & Bug Assignments',
    description: 'Notify when a bug report is assigned to you.',
  },
  {
    key: 'sprintEvents',
    title: 'Sprint Started & Completed',
    description: 'Notify project members when a sprint starts or completes.',
  },
  {
    key: 'githubPrLinked',
    title: 'GitHub Pull Request Linked',
    description: 'Notify when a GitHub pull request is linked to your task.',
  },
];

export const NotificationsPage: React.FC = () => {
  const { activeOrg } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab') === 'preferences' ? 'preferences' : 'inbox';
  const [activeTab, setActiveTab] = useState<'inbox' | 'preferences'>(initialTab);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [preferences, setPreferences] = useState<NotificationPreference | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingPrefKey, setSavingPrefKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [listRes, prefRes] = await Promise.all([
        notificationService.list({
          organizationId: activeOrg?.id,
          unreadOnly,
          page,
          limit: 12,
        }),
        notificationService.getPreferences(),
      ]);
      setNotifications(listRes.notifications);
      setUnreadCount(listRes.unreadCount);
      setTotalPages(listRes.pagination.totalPages);
      setTotal(listRes.pagination.total);
      setPreferences(prefRes);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, unreadOnly, page]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (n: NotificationItem) => {
    try {
      await notificationService.markRead(n.id);
      setNotifications((prev) =>
        prev.map((it) => (it.id === n.id ? { ...it, isRead: true } : it))
      );
      if (!n.isRead) setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err: any) {
      setError(err.message || 'Failed to mark notification read');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllRead(activeOrg?.id);
      setNotifications((prev) => prev.map((it) => ({ ...it, isRead: true })));
      setUnreadCount(0);
      setBanner('All notifications marked as read.');
    } catch (err: any) {
      setError(err.message || 'Failed to mark all read');
    }
  };

  const handleDelete = async (n: NotificationItem) => {
    try {
      await notificationService.remove(n.id);
      setNotifications((prev) => prev.filter((it) => it.id !== n.id));
      setTotal((t) => Math.max(0, t - 1));
      if (!n.isRead) setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err: any) {
      setError(err.message || 'Failed to delete notification');
    }
  };

  const handleOpenRelated = async (n: NotificationItem) => {
    if (!n.isRead) {
      await handleMarkRead(n);
    }
    if (n.linkUrl) {
      navigate(n.linkUrl);
    }
  };

  const handleTogglePreference = async (
    key: keyof Omit<NotificationPreference, 'id' | 'userId'>
  ) => {
    if (!preferences) return;
    try {
      setSavingPrefKey(key);
      setError(null);
      setBanner(null);
      const updated = await notificationService.updatePreferences({
        [key]: !preferences[key],
      });
      setPreferences(updated);
      setBanner('Notification preferences updated.');
    } catch (err: any) {
      setError(err.message || 'Failed to save notification preferences');
    } finally {
      setSavingPrefKey(null);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#101C2C] px-3 py-1 text-[11px] font-semibold text-white mb-2">
            <Bell className="h-3.5 w-3.5 text-[#14B8A6]" />
            <span>Notifications Center</span>
          </div>
          <h1 className="text-2xl font-bold text-[#101C2C]">Notifications &amp; Preferences</h1>
          <p className="text-sm text-[#64748B] mt-1">
            Persistent database-backed activity alerts across tasks, bugs, sprints, teams, and GitHub.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('inbox');
              setSearchParams({}, { replace: true });
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'inbox'
                ? 'bg-[#101C2C] text-white'
                : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#101C2C]'
            }`}
          >
            <Bell className="h-3.5 w-3.5 text-[#14B8A6]" />
            <span>Inbox ({unreadCount})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('preferences');
              setSearchParams({ tab: 'preferences' }, { replace: true });
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'preferences'
                ? 'bg-[#101C2C] text-white'
                : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#101C2C]'
            }`}
          >
            <Sliders className="h-3.5 w-3.5 text-[#14B8A6]" />
            <span>Preferences</span>
          </button>
        </div>
      </div>

      {banner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-[#16A34A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#64748B]">
          <Loader2 className="h-5 w-5 animate-spin text-[#14B8A6]" />
          <span>Loading notifications...</span>
        </div>
      ) : activeTab === 'inbox' ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden">
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setUnreadOnly(false);
                  setPage(1);
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold border ${
                  !unreadOnly
                    ? 'bg-[#14B8A6] text-white border-[#14B8A6]'
                    : 'bg-white text-[#64748B] border-[#E2E8F0]'
                }`}
              >
                All ({total})
              </button>
              <button
                type="button"
                onClick={() => {
                  setUnreadOnly(true);
                  setPage(1);
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold border ${
                  unreadOnly
                    ? 'bg-[#14B8A6] text-white border-[#14B8A6]'
                    : 'bg-white text-[#64748B] border-[#E2E8F0]'
                }`}
              >
                Unread ({unreadCount})
              </button>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0D9488] hover:border-[#14B8A6]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Mark All Read</span>
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#64748B]">
              No notifications match the current filter.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                    n.isRead ? 'bg-white' : 'bg-teal-50/35'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${
                        n.isRead ? 'bg-slate-200' : 'bg-[#14B8A6]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[#101C2C]">{n.title}</span>
                        <span className="rounded bg-[#F8FAFC] border border-[#E2E8F0] px-1.5 py-0.5 text-[10px] font-mono text-[#64748B]">
                          {n.type}
                        </span>
                        <span className="text-[11px] text-[#64748B]">
                          {new Date(n.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-[#1E293B] mt-1">{n.message}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {n.linkUrl && (
                      <button
                        type="button"
                        onClick={() => handleOpenRelated(n)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#101C2C] hover:border-[#14B8A6] hover:text-[#0D9488]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Open</span>
                      </button>
                    )}
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(n)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#16A34A] hover:bg-emerald-50"
                      >
                        <Check className="h-3 w-3" />
                        <span>Read</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(n)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#DC2626] hover:bg-red-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 flex items-center justify-between text-xs text-[#64748B]">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 disabled:opacity-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 disabled:opacity-50"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* MODULE 6: NOTIFICATION PREFERENCES */
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs space-y-4">
          <div className="border-b border-[#E2E8F0] pb-3">
            <h2 className="text-sm font-semibold text-[#101C2C]">Notification Preferences</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Choose which workspace events generate in-app notifications for your account.
            </p>
          </div>

          {preferences && (
            <div className="divide-y divide-[#E2E8F0]">
              {PREF_LABELS.map((item) => {
                const enabled = preferences[item.key];
                const isSaving = savingPrefKey === item.key;
                const isMaster = item.key === 'inAppEnabled';
                const disabledByMaster = !isMaster && !preferences.inAppEnabled;
                return (
                  <div
                    key={item.key}
                    className={`py-3.5 flex items-center justify-between gap-4 ${
                      disabledByMaster ? 'opacity-60' : ''
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#101C2C]">{item.title}</p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">{item.description}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      disabled={isSaving || disabledByMaster}
                      onClick={() => handleTogglePreference(item.key)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors disabled:cursor-not-allowed ${
                        enabled ? 'bg-[#14B8A6]' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          enabled ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
