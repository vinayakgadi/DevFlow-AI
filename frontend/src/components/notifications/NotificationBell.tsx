import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Check, CheckCheck, Trash2, ExternalLink, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { notificationService, NotificationItem } from '../../services/notification.service';

export const NotificationBell: React.FC = () => {
  const { user, activeOrg } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchUnreadCount = useCallback(async () => {
    if (!user) return;
    try {
      const count = await notificationService.getUnreadCount(activeOrg?.id);
      setUnreadCount(count);
    } catch {
      // Ignore transient polling failures silently
    }
  }, [user, activeOrg?.id]);

  const fetchLatestList = useCallback(async () => {
    if (!user) return;
    try {
      setLoadingList(true);
      const res = await notificationService.list({
        organizationId: activeOrg?.id,
        limit: 6,
        page: 1,
      });
      setItems(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // Handled gracefully in dropdown
    } finally {
      setLoadingList(false);
    }
  }, [user, activeOrg?.id]);

  useEffect(() => {
    fetchUnreadCount();
    const timer = setInterval(fetchUnreadCount, 30000);
    return () => clearInterval(timer);
  }, [fetchUnreadCount]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  if (!user) return null;

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      fetchLatestList();
    }
  };

  const handleItemClick = async (n: NotificationItem) => {
    if (!n.isRead) {
      try {
        await notificationService.markRead(n.id);
        setUnreadCount((c) => Math.max(0, c - 1));
        setItems((prev) => prev.map((it) => (it.id === n.id ? { ...it, isRead: true } : it)));
      } catch {
        // Non-blocking
      }
    }
    setOpen(false);
    if (n.linkUrl) {
      navigate(n.linkUrl);
    } else {
      navigate('/notifications');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllRead(activeOrg?.id);
      setUnreadCount(0);
      setItems((prev) => prev.map((it) => ({ ...it, isRead: true })));
    } catch {
      // Non-blocking
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string, wasUnread: boolean) => {
    e.stopPropagation();
    try {
      await notificationService.remove(id);
      setItems((prev) => prev.filter((it) => it.id !== id));
      if (wasUnread) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch {
      // Non-blocking
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#101C2C] hover:border-[#14B8A6] hover:text-[#0D9488] transition-colors"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#14B8A6] px-1 text-[10px] font-bold text-white shadow-xs">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[340px] max-w-[92vw] rounded-xl border border-[#E2E8F0] bg-white shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#101C2C]">Notifications</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#14B8A6]/15 px-2 py-0.5 text-[10px] font-semibold text-[#0D9488]">
                  {unreadCount} unread
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D9488] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0]">
            {loadingList ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#64748B]">
                <Loader2 className="h-4 w-4 animate-spin text-[#14B8A6]" />
                <span>Loading notifications...</span>
              </div>
            ) : items.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#64748B]">
                You are all caught up. No notifications yet.
              </div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  onClick={() => handleItemClick(n)}
                  className={`cursor-pointer px-4 py-3 transition-colors hover:bg-[#F8FAFC] flex items-start gap-2.5 ${
                    n.isRead ? 'bg-white' : 'bg-teal-50/40'
                  }`}
                >
                  <span
                    className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                      n.isRead ? 'bg-slate-200' : 'bg-[#14B8A6]'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#101C2C] truncate">{n.title}</p>
                      <span className="text-[10px] text-[#64748B] shrink-0">
                        {new Date(n.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B] line-clamp-2 mt-0.5">{n.message}</p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={async () => {
                          await notificationService.markRead(n.id);
                          setUnreadCount((c) => Math.max(0, c - 1));
                          setItems((prev) =>
                            prev.map((it) => (it.id === n.id ? { ...it, isRead: true } : it))
                          );
                        }}
                        className="rounded p-1 text-[#64748B] hover:text-[#16A34A]"
                        title="Mark read"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => handleDelete(e, n.id, !n.isRead)}
                      className="rounded p-1 text-[#64748B] hover:text-[#DC2626]"
                      title="Delete notification"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 flex items-center justify-between">
            <Link
              to="/notifications?tab=preferences"
              onClick={() => setOpen(false)}
              className="text-[11px] font-medium text-[#64748B] hover:text-[#101C2C]"
            >
              Preferences
            </Link>
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488] hover:underline"
            >
              <span>View all notifications</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};
