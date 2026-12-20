'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell } from 'lucide-react';
import { notificationService } from '@/services/api/notifications';
import { ApiError } from '@/services/api/errors';
import { Tooltip } from '@/components/ui/Tooltip';
import type { InAppNotification } from '@/types/notification';

interface NotificationBellProps {
  align?: 'left' | 'right';
  variant?: 'icon' | 'sidebar-row';
  collapsed?: boolean;
  unreadCount?: number;
  onUnreadCountChange?: (nextCount: number) => void;
}

function formatRelativeOrDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function NotificationBell({
  align = 'left',
  variant = 'icon',
  collapsed = false,
  unreadCount: controlledUnreadCount,
  onUnreadCountChange,
}: NotificationBellProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [internalUnreadCount, setInternalUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isControlled = controlledUnreadCount !== undefined;
  const unreadCount = isControlled ? controlledUnreadCount : internalUnreadCount;

  const updateUnreadCount = useCallback(
    (updater: number | ((prev: number) => number)) => {
      if (typeof updater === 'function') {
        if (onUnreadCountChange) {
          onUnreadCountChange(updater(unreadCount));
        }
        if (!isControlled) {
          setInternalUnreadCount(updater);
        }
      } else {
        onUnreadCountChange?.(updater);
        if (!isControlled) {
          setInternalUnreadCount(updater);
        }
      }
    },
    [isControlled, onUnreadCountChange, unreadCount]
  );

  const refreshUnreadCount = useCallback(async () => {
    try {
      const res = await notificationService.getUnreadCount();
      if (isControlled) {
        onUnreadCountChange?.(res.unread_count);
      } else {
        setInternalUnreadCount(res.unread_count);
      }
    } catch {
      // Quietly skip badge refresh errors (e.g. during auth transitions)
    }
  }, [isControlled, onUnreadCountChange]);

  const loadNotifications = useCallback(async () => {
    setIsLoadingList(true);
    setErrorMsg(null);
    try {
      const [items, countRes] = await Promise.all([
        notificationService.listNotifications(false),
        notificationService.getUnreadCount(),
      ]);
      setNotifications(items);
      if (isControlled) {
        onUnreadCountChange?.(countRes.unread_count);
      } else {
        setInternalUnreadCount(countRes.unread_count);
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof ApiError ? err.userMessage : 'Unable to load notifications.'
      );
    } finally {
      setIsLoadingList(false);
    }
  }, [isControlled, onUnreadCountChange]);

  useEffect(() => {
    if (isControlled) return;
    let active = true;
    async function init() {
      try {
        const res = await notificationService.getUnreadCount();
        if (active) setInternalUnreadCount(res.unread_count);
      } catch {
        // Ignore silent initial badge load failures
      }
    }
    void init();
    const timer = window.setInterval(() => {
      if (active) void refreshUnreadCount();
    }, 60000);
    const onUpdated = () => {
      if (active) void refreshUnreadCount();
    };
    window.addEventListener('masar:notifications-updated', onUpdated);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('masar:notifications-updated', onUpdated);
    };
  }, [isControlled, refreshUnreadCount]);

  useEffect(() => {
    if (!isOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const handleToggle = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen) {
      void loadNotifications();
    }
  };

  const handleOpenNotification = async (item: InAppNotification) => {
    if (!item.is_read) {
      try {
        const updated = await notificationService.markRead(item.id);
        setNotifications((prev) => prev.map((n) => (n.id === item.id ? updated : n)));
        updateUnreadCount((prev) => Math.max(0, prev - 1));
        window.dispatchEvent(new CustomEvent('masar:notifications-updated'));
      } catch {
        // Continue navigation even if markRead transiently fails
      }
    }
    setIsOpen(false);
    if (item.target_type && item.target_id) {
      router.push(`/revision?targetType=${item.target_type}&targetId=${item.target_id}`);
    } else {
      router.push('/revision');
    }
  };

  const handleMarkReadOnly = async (event: React.MouseEvent, item: InAppNotification) => {
    event.stopPropagation();
    if (item.is_read) return;
    try {
      const updated = await notificationService.markRead(item.id);
      setNotifications((prev) => prev.map((n) => (n.id === item.id ? updated : n)));
      updateUnreadCount((prev) => Math.max(0, prev - 1));
      window.dispatchEvent(new CustomEvent('masar:notifications-updated'));
    } catch (err: unknown) {
      setErrorMsg(err instanceof ApiError ? err.userMessage : 'Could not update notification.');
    }
  };

  const handleMarkAllRead = async () => {
    setIsMarkingAll(true);
    setErrorMsg(null);
    try {
      await notificationService.markAllRead();
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.is_read ? n : { ...n, is_read: true, read_at: nowIso }))
      );
      updateUnreadCount(0);
      window.dispatchEvent(new CustomEvent('masar:notifications-updated'));
    } catch (err: unknown) {
      setErrorMsg(err instanceof ApiError ? err.userMessage : 'Could not mark notifications read.');
    } finally {
      setIsMarkingAll(false);
    }
  };

  const badgeLabel = unreadCount > 99 ? '99+' : String(unreadCount);

  const panelPositionClass =
    variant === 'sidebar-row'
      ? 'bottom-full mb-2 left-0 md:bottom-0 md:mb-0 md:left-full md:ml-2'
      : align === 'right'
        ? 'top-16 md:top-full md:right-0 md:mt-2'
        : 'top-16 md:top-full md:left-0 md:mt-2';

  const sidebarButton = (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
      aria-expanded={isOpen}
      className={`relative w-full min-h-[40px] sm:min-h-[36px] flex items-center rounded-[var(--radius-md)] text-[13px] font-medium transition-colors duration-[140ms] cursor-pointer ${
        isOpen
          ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
          : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
      } ${collapsed ? 'justify-center px-2' : 'justify-between px-2.5'}`}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <span className="relative inline-flex shrink-0">
          <Bell className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
          {collapsed && unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[var(--brand-accent)]"
            />
          )}
        </span>
        {!collapsed && <span className="truncate">Notifications</span>}
      </span>

      {!collapsed && unreadCount > 0 && (
        <span className="min-w-[20px] h-5 px-1.5 rounded-[var(--radius-sm)] bg-[var(--brand-soft)] text-[var(--brand-text)] border border-[var(--brand-border)] text-[11px] font-semibold tabular-nums flex items-center justify-center">
          {badgeLabel}
        </span>
      )}
    </button>
  );

  return (
    <div
      ref={containerRef}
      className={`relative ${variant === 'sidebar-row' ? 'w-full' : ''}`.trim()}
    >
      {variant === 'sidebar-row' ? (
        collapsed ? (
          <Tooltip
            content={
              unreadCount > 0 ? `Notifications (${unreadCount})` : 'Notifications'
            }
            side="right"
            className="w-full"
          >
            {sidebarButton}
          </Tooltip>
        ) : (
          sidebarButton
        )
      ) : (
        <button
          type="button"
          onClick={handleToggle}
          aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
          aria-expanded={isOpen}
          className="relative w-10 h-10 inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] border border-transparent hover:border-[var(--border-subtle)] transition-colors duration-[140ms] cursor-pointer"
        >
          <Bell className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--brand-accent)] text-[var(--brand-on-accent)] text-[10px] font-bold tabular-nums flex items-center justify-center leading-none">
              {badgeLabel}
            </span>
          )}
        </button>
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-label="In-app notifications"
          className={`fixed md:absolute z-50 inset-x-3 md:inset-x-auto md:w-80 rounded-[var(--radius-lg)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] shadow-[var(--shadow-popover)] overflow-hidden ${panelPositionClass}`}
        >
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-semibold text-[var(--text-main)]">
                Notifications
              </h2>
              <p className="text-[12px] text-[var(--text-muted)]">
                {unreadCount > 0
                  ? `${unreadCount} due revision alert${unreadCount === 1 ? '' : 's'}`
                  : 'All caught up'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                disabled={isMarkingAll}
                className="text-[12px] font-medium text-[var(--brand-text)] hover:underline disabled:opacity-50 cursor-pointer"
              >
                {isMarkingAll ? 'Updating…' : 'Mark all read'}
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {isLoadingList ? (
              <div className="p-4 space-y-2.5 animate-pulse">
                <div className="h-12 rounded-[var(--radius-md)] bg-[var(--bg-subtle)]" />
                <div className="h-12 rounded-[var(--radius-md)] bg-[var(--bg-subtle)]" />
              </div>
            ) : errorMsg ? (
              <div className="p-4 text-[12px] text-[var(--status-danger-text)] space-y-2">
                <p>{errorMsg}</p>
                <button
                  type="button"
                  onClick={() => void loadNotifications()}
                  className="text-[12px] font-semibold underline cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center space-y-1.5">
                <p className="text-[13px] font-medium text-[var(--text-main)]">
                  No revision notifications yet
                </p>
                <p className="text-[12px] text-[var(--text-muted)]">
                  When a completed topic or section is ready for review, an alert appears here.
                </p>
              </div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  onClick={() => void handleOpenNotification(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void handleOpenNotification(item);
                    }
                  }}
                  className={`p-3.5 transition-colors cursor-pointer ${
                    item.is_read
                      ? 'bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] opacity-85'
                      : 'bg-[var(--brand-soft)] hover:opacity-95'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                          item.is_read
                            ? 'bg-[var(--border-strong)]'
                            : 'bg-[var(--brand-accent)]'
                        }`}
                      />
                      <div className="min-w-0 space-y-1">
                        <p className="text-[13px] font-medium text-[var(--text-main)] leading-snug break-words">
                          {item.title}
                        </p>
                        <p className="text-[12px] text-[var(--text-muted)] leading-relaxed break-words">
                          {item.message}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {formatRelativeOrDate(item.created_at)}
                        </p>
                      </div>
                    </div>
                    {!item.is_read && (
                      <button
                        type="button"
                        onClick={(e) => void handleMarkReadOnly(e, item)}
                        className="text-[12px] font-medium text-[var(--brand-text)] hover:underline shrink-0 cursor-pointer px-1.5 py-1 rounded"
                      >
                        Read
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
