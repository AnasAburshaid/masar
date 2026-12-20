'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ChevronUp,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { AppearanceMenu } from '@/components/common/ThemeToggle';
import { NotificationBell } from '@/components/notifications/NotificationBell';

const QuickAiWidget = dynamic(
  () => import('@/components/chat/QuickAiWidget').then((m) => m.QuickAiWidget),
  { ssr: false }
);
import {
  BrandMark,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Tooltip,
} from '@/components/ui';
import {
  getActiveNavDestination,
  getWorkspacePageTitle,
  type WorkspaceNavHref,
} from '@/lib/workspaceRoutes';
import { notificationService } from '@/services/api/notifications';
import { revisionService } from '@/services/api/revision';

const SIDEBAR_COLLAPSE_KEY = 'masar_sidebar_collapsed';

interface AppLayoutProps {
  children: React.ReactNode;
  fullBleed?: boolean;
}

interface NavGroupItem {
  label: string;
  href: WorkspaceNavHref;
  Icon: typeof LayoutDashboard;
  badge?: string;
}

function PathnameObserver({ onChange }: { onChange: (pathname: string | null) => void }) {
  const pathname = usePathname();
  useEffect(() => {
    onChange(pathname);
  }, [onChange, pathname]);
  return null;
}

export function AppLayout({ children, fullBleed = false }: AppLayoutProps) {
  const [pathname, setPathname] = useState<string | null>(null);
  const router = useRouter();
  const activeDestination = getActiveNavDestination(pathname);
  const isChatRoute = pathname?.startsWith('/chat') ?? false;
  const effectiveFullBleed = fullBleed || isChatRoute;

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(() => isChatRoute);
  const [isQuickAskOpen, setIsQuickAskOpen] = useState(false);
  const [hasOpenedQuickAsk, setHasOpenedQuickAsk] = useState(false);
  const [dueRevisionCount, setDueRevisionCount] = useState<number>(0);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(0);

  const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const { user, isAuthenticated, logout } = useAuth();

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_COLLAPSE_KEY);
      if (saved === 'true') {
        queueMicrotask(() => setIsCollapsed(true));
      } else if (saved === 'false') {
        queueMicrotask(() => setIsCollapsed(false));
      } else if (isChatRoute) {
        queueMicrotask(() => setIsCollapsed(true));
      }
    } catch {
      // Storage unavailable
    }
  }, [isChatRoute]);

  const toggleCollapsed = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSE_KEY, String(next));
      } catch {
        // Storage unavailable
      }
      return next;
    });
  };

  useEffect(() => {
    if (!isMobileSidebarOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileSidebarOpen(false);
        mobileMenuButtonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMobileSidebarOpen]);

  useEffect(() => {
    if (isQuickAskOpen) {
      queueMicrotask(() => setHasOpenedQuickAsk(true));
    }
  }, [isQuickAskOpen]);

  useEffect(() => {
    if (isChatRoute) return;
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsQuickAskOpen((prev) => !prev);
      }
    };
    document.addEventListener('keydown', handleShortcut);
    return () => document.removeEventListener('keydown', handleShortcut);
  }, [isChatRoute]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    async function loadShellCounts() {
      const [dueRes, unreadRes] = await Promise.allSettled([
        revisionService.listDue(),
        notificationService.getUnreadCount(),
      ]);
      if (!active) return;
      if (dueRes.status === 'fulfilled') setDueRevisionCount(dueRes.value.length);
      if (unreadRes.status === 'fulfilled') {
        setUnreadNotificationsCount(unreadRes.value.unread_count);
      }
    }
    void loadShellCounts();

    const handleRefresh = () => {
      if (active) void loadShellCounts();
    };
    window.addEventListener('masar:revision-updated', handleRefresh);
    window.addEventListener('masar:notifications-updated', handleRefresh);

    const timer = window.setInterval(() => {
      if (active) {
        void notificationService
          .getUnreadCount()
          .then((res) => {
            if (active) setUnreadNotificationsCount(res.unread_count);
          })
          .catch(() => undefined);
      }
    }, 60000);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('masar:revision-updated', handleRefresh);
      window.removeEventListener('masar:notifications-updated', handleRefresh);
    };
  }, [isAuthenticated]);

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const workspaceItems: NavGroupItem[] = [
    { label: 'Dashboard', href: '/dashboard', Icon: LayoutDashboard },
    { label: 'Journeys', href: '/journeys', Icon: MapIcon },
    { label: 'Assessments', href: '/assessments', Icon: ClipboardCheck },
    {
      label: 'Revision Center',
      href: '/revision',
      Icon: RotateCcw,
      badge: dueRevisionCount > 0 ? String(dueRevisionCount) : undefined,
    },
  ];

  const personalItems: NavGroupItem[] = [
    { label: 'AI Mentor', href: '/chat', Icon: MessageSquare },
    { label: 'Knowledge Profile', href: '/profile', Icon: UserCheck },
  ];

  const userInitial = user?.email ? user.email.charAt(0).toUpperCase() : 'U';
  const mobileTitle = getWorkspacePageTitle(pathname);

  const sidebarWidthClass = isCollapsed ? 'md:w-16' : 'md:w-[232px]';
  const contentOffsetClass = isCollapsed ? 'md:pl-16' : 'md:pl-[232px]';
  const fullBleedLeftClass = isCollapsed ? 'md:left-16' : 'md:left-[232px]';

  const renderNavLink = (item: NavGroupItem) => {
    const isActive = activeDestination === item.href;
    const { Icon } = item;

    const linkEl = (
      <Link
        key={item.href}
        href={item.href}
        aria-current={isActive ? 'page' : undefined}
        onClick={() => setIsMobileSidebarOpen(false)}
        className={`relative min-h-[44px] sm:min-h-[36px] flex items-center rounded-[var(--radius-md)] text-[13px] transition-colors duration-[140ms] ${
          isCollapsed ? 'md:justify-center md:px-2 px-2.5 justify-between' : 'justify-between px-2.5'
        } ${
          isActive
            ? 'bg-[var(--brand-soft)] text-[var(--brand-text)] font-medium'
            : 'font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="relative inline-flex shrink-0">
            <Icon
              className={`w-4 h-4 ${
                isActive ? 'text-[var(--brand-highlight)]' : 'text-[var(--text-muted)]'
              }`}
              strokeWidth={1.85}
              aria-hidden="true"
            />
            {isCollapsed && item.badge && (
              <span
                aria-hidden="true"
                className="hidden md:block absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[var(--status-warning-dot)]"
              />
            )}
          </span>
          <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`.trim()}>
            {item.label}
          </span>
        </span>

        {item.badge && (
          <span
            className={`min-w-[20px] h-5 px-1.5 rounded-[var(--radius-sm)] bg-[var(--status-warning-bg)] text-[var(--status-warning-text)] border border-[var(--status-warning-border)] text-[11px] font-semibold tabular-nums flex items-center justify-center ${
              isCollapsed ? 'md:hidden' : ''
            }`.trim()}
          >
            {item.badge}
          </span>
        )}
      </Link>
    );

    if (isCollapsed) {
      return (
        <Tooltip
          key={item.href}
          content={item.badge ? `${item.label} (${item.badge})` : item.label}
          side="right"
          className="w-full"
        >
          {linkEl}
        </Tooltip>
      );
    }

    return linkEl;
  };

  const quickAskButton = !isChatRoute ? (
    isCollapsed ? (
      <Tooltip content="Quick Ask (Ctrl+K)" side="right" className="w-full">
        <button
          type="button"
          onClick={() => {
            setIsMobileSidebarOpen(false);
            setIsQuickAskOpen(true);
          }}
          aria-label="Open Quick Ask"
          className="w-full min-h-[44px] sm:min-h-[36px] flex items-center justify-center px-2 rounded-[var(--radius-md)] text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors duration-[140ms] cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-[var(--brand-highlight)]" strokeWidth={1.85} aria-hidden="true" />
        </button>
      </Tooltip>
    ) : (
      <button
        type="button"
        onClick={() => {
          setIsMobileSidebarOpen(false);
          setIsQuickAskOpen(true);
        }}
        className="w-full min-h-[44px] sm:min-h-[36px] flex items-center justify-between px-2.5 rounded-[var(--radius-md)] text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors duration-[140ms] cursor-pointer"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Sparkles className="w-4 h-4 text-[var(--brand-highlight)] shrink-0" strokeWidth={1.85} aria-hidden="true" />
          <span className="truncate">Quick Ask</span>
        </span>
        <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-muted)]">
          ^K
        </kbd>
      </button>
    )
  ) : null;

  const accountTrigger = (
    <button
      type="button"
      aria-label="Account menu"
      className={`w-full min-h-[44px] sm:min-h-[40px] flex items-center rounded-[var(--radius-md)] hover:bg-[var(--bg-subtle)] transition-colors duration-[140ms] cursor-pointer ${
        isCollapsed ? 'md:justify-center md:px-1.5 px-2 justify-between' : 'justify-between px-2'
      }`}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <span className="w-7 h-7 rounded-[var(--radius-md)] bg-[var(--brand-soft)] text-[var(--brand-text)] border border-[var(--brand-border)] font-semibold text-[12px] flex items-center justify-center shrink-0">
          {userInitial}
        </span>
        <span
          className={`min-w-0 text-left ${isCollapsed ? 'md:hidden' : ''}`.trim()}
        >
          <span className="block text-[13px] font-medium text-[var(--text-main)] truncate">
            {user?.email || 'Account'}
          </span>
        </span>
      </span>
      <ChevronUp
        className={`w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 ${
          isCollapsed ? 'md:hidden' : ''
        }`.trim()}
        aria-hidden="true"
      />
    </button>
  );

  return (
    <div className="flex-1 flex min-h-screen bg-[var(--bg-page)] transition-colors duration-[150ms] overflow-x-hidden">
      <Suspense fallback={null}>
        <PathnameObserver onChange={setPathname} />
      </Suspense>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-3.5 focus:py-2 focus:rounded-[var(--radius-md)] focus:bg-[var(--brand-accent)] focus:text-[var(--brand-on-accent)] focus:text-[13px] focus:font-medium"
      >
        Skip to main content
      </a>

      {/* Mobile sidebar backdrop */}
      {isMobileSidebarOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] md:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* Compact Desktop Sidebar (232px / 64px collapsed) + Mobile Drawer */}
      <aside
        id="workspace-sidebar"
        aria-label="Workspace sidebar"
        className={`fixed inset-y-0 left-0 z-50 w-[232px] ${sidebarWidthClass} h-screen bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] flex flex-col justify-between transition-[width,transform] duration-[180ms] ease-[var(--ease-out-expo)] md:translate-x-0 ${
          isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top Brand + Collapse Control + Grouped Navigation */}
        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto px-3 py-3.5 gap-5">
          <div
            className={`flex items-center ${
              isCollapsed ? 'md:justify-center justify-between' : 'justify-between'
            } px-1`}
          >
            <div className={isCollapsed ? 'md:hidden' : ''}>
              <BrandMark href="/dashboard" size="sm" />
            </div>
            {isCollapsed && (
              <div className="hidden md:block">
                <BrandMark href="/dashboard" size="sm" showWordmark={false} />
              </div>
            )}

            {!isCollapsed && (
              <Tooltip content="Collapse sidebar" side="right">
                <button
                  type="button"
                  onClick={toggleCollapsed}
                  aria-label="Collapse sidebar"
                  aria-expanded="true"
                  className="hidden md:inline-flex w-8 h-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                >
                  <PanelLeftClose className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
                </button>
              </Tooltip>
            )}

            <button
              onClick={() => {
                setIsMobileSidebarOpen(false);
                mobileMenuButtonRef.current?.focus();
              }}
              type="button"
              className="w-10 h-10 inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] md:hidden cursor-pointer"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          {isCollapsed && (
            <div className="hidden md:flex justify-center">
              <Tooltip content="Expand sidebar" side="right">
                <button
                  type="button"
                  onClick={toggleCollapsed}
                  aria-label="Expand sidebar"
                  aria-expanded="false"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                >
                  <PanelLeftOpen className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
                </button>
              </Tooltip>
            </div>
          )}

          {/* Workspace Group */}
          <nav aria-label="Workspace navigation" className="space-y-5">
            <div className="space-y-1">
              {!isCollapsed && (
                <div className="px-2.5 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                  Workspace
                </div>
              )}
              {workspaceItems.map(renderNavLink)}
            </div>

            {/* Personal Learning Group */}
            <div className="space-y-1 pt-2 border-t border-[var(--border-subtle)]">
              {!isCollapsed && (
                <div className="px-2.5 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                  Personal learning
                </div>
              )}
              {personalItems.map(renderNavLink)}
              {quickAskButton}
            </div>
          </nav>
        </div>

        {/* Bottom Account and Utilities */}
        <div className="shrink-0 px-3 py-3 border-t border-[var(--border-subtle)] space-y-1.5">
          <NotificationBell
            variant="sidebar-row"
            collapsed={isCollapsed}
            unreadCount={unreadNotificationsCount}
            onUnreadCountChange={setUnreadNotificationsCount}
          />
          <AppearanceMenu collapsed={isCollapsed} />

          <div className="pt-1.5 mt-1 border-t border-[var(--border-subtle)]">
            <DropdownMenu
              label="Account menu"
              side="top"
              align="left"
              className="w-full"
              menuClassName={isCollapsed ? 'md:left-full md:bottom-0 md:ml-2' : 'w-full'}
              trigger={
                isCollapsed ? (
                  <Tooltip content={user?.email || 'Account'} side="right" className="w-full">
                    {accountTrigger}
                  </Tooltip>
                ) : (
                  accountTrigger
                )
              }
            >
              <div className="px-2.5 py-1.5 text-[12px] text-[var(--text-muted)] truncate">
                {user?.email || 'Signed in'}
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                icon={<UserCheck className="w-3.5 h-3.5" />}
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                  router.push('/profile');
                }}
              >
                Knowledge Profile
              </DropdownMenuItem>
              <DropdownMenuItem
                danger
                icon={<LogOut className="w-3.5 h-3.5" />}
                onClick={handleLogout}
              >
                Sign out
              </DropdownMenuItem>
            </DropdownMenu>
          </div>
        </div>
      </aside>

      {/* Fixed Slim Mobile Top Bar */}
      <div className="fixed top-0 inset-x-0 h-14 z-30 md:hidden flex items-center justify-between px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <button
          ref={mobileMenuButtonRef}
          onClick={() => setIsMobileSidebarOpen(true)}
          type="button"
          aria-expanded={isMobileSidebarOpen}
          aria-controls="workspace-sidebar"
          className="w-10 h-10 inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] border border-[var(--border-subtle)] cursor-pointer shrink-0"
          aria-label="Open navigation sidebar"
        >
          <Menu className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
        </button>

        <span className="text-[14px] font-semibold text-[var(--text-main)] truncate px-2">
          {mobileTitle}
        </span>

        <div className="flex items-center gap-1 shrink-0">
          {!isChatRoute && (
            <button
              type="button"
              onClick={() => setIsQuickAskOpen(true)}
              aria-label="Open Quick Ask"
              className="w-10 h-10 inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--brand-highlight)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <Sparkles className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
            </button>
          )}
          <NotificationBell
            align="right"
            variant="icon"
            unreadCount={unreadNotificationsCount}
            onUnreadCountChange={setUnreadNotificationsCount}
          />
        </div>
      </div>

      {/* Main Content Area */}
      {effectiveFullBleed ? (
        <main
          id="main-content"
          tabIndex={-1}
          className={`fixed top-14 md:top-0 bottom-0 right-0 left-0 ${fullBleedLeftClass} flex flex-col overflow-hidden bg-[var(--bg-page)] transition-[left] duration-[180ms] ease-[var(--ease-out-expo)] focus:outline-none`}
        >
          {children}
        </main>
      ) : (
        <div
          className={`flex-1 flex flex-col min-w-0 pt-14 md:pt-0 ${contentOffsetClass} transition-[padding-left] duration-[180ms] ease-[var(--ease-out-expo)]`}
        >
          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto focus:outline-none"
          >
            {children}
          </main>
        </div>
      )}

      {/* Non-overlapping Quick Ask Slide-over Drawer */}
      {!isChatRoute && (isQuickAskOpen || hasOpenedQuickAsk) && (
        <QuickAiWidget open={isQuickAskOpen} onClose={() => setIsQuickAskOpen(false)} />
      )}
    </div>
  );
}
