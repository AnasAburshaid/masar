'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { QuickAiWidget } from '@/components/chat/QuickAiWidget';
import { revisionService } from '@/services/api/revision';

interface AppLayoutProps {
  children: React.ReactNode;
  fullBleed?: boolean;
}

export function AppLayout({ children, fullBleed = false }: AppLayoutProps) {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [dueRevisionCount, setDueRevisionCount] = useState<number>(0);
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    let active = true;
    async function loadDueCount() {
      try {
        const items = await revisionService.listDue();
        if (active) setDueRevisionCount(items.length);
      } catch {
        // Ignore silent sidebar count failures
      }
    }
    void loadDueCount();
    return () => {
      active = false;
    };
  }, [pathname]);

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const navItems = [
    {
      label: 'Dashboard',
      href: '/dashboard',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.9}
            d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
          />
        </svg>
      ),
    },
    {
      label: 'Journeys',
      href: '/journeys',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.9}
            d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"
          />
        </svg>
      ),
    },
    {
      label: 'Assessments',
      href: '/assessments',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.9}
            d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
          />
        </svg>
      ),
    },
    {
      label: 'Revision Center',
      href: '/revision',
      badge: dueRevisionCount > 0 ? String(dueRevisionCount) : undefined,
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.9}
            d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
          />
        </svg>
      ),
    },
    {
      label: 'AI Mentor',
      href: '/chat',
      badge: 'AI',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.9}
            d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
          />
        </svg>
      ),
    },
    {
      label: 'Knowledge Profile',
      href: '/profile',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.9}
            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
          />
        </svg>
      ),
    },
  ];

  const userInitial = user?.email ? user.email.charAt(0).toUpperCase() : 'U';

  const mobileTitle = pathname.startsWith('/journeys')
    ? 'Journeys'
    : pathname.startsWith('/assessments') || pathname.includes('/assessment')
      ? 'Assessments'
      : pathname.startsWith('/revision')
        ? 'Revision Center'
        : pathname.startsWith('/chat')
        ? 'AI Mentor'
        : pathname.startsWith('/profile')
          ? 'Knowledge Profile'
          : 'Dashboard';

  return (
    <div className="flex-1 flex min-h-screen bg-[var(--bg-page)] transition-colors duration-200">
      {/* Mobile sidebar backdrop */}
      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-zinc-950/50 backdrop-blur-xs md:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* Constant Fixed Sidebar on Desktop, Slide-over Drawer on Mobile */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 h-screen bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] flex flex-col justify-between transition-transform duration-200 ease-in-out md:translate-x-0 ${
          isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 space-y-6">
          {/* Brand Row */}
          <div className="flex items-center justify-between px-1.5 pt-1">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-teal-600 dark:bg-teal-500 flex items-center justify-center text-white dark:text-slate-950">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <span className="text-base font-bold tracking-tight text-[var(--text-main)]">
                Masar
              </span>
            </Link>

            <div className="flex items-center gap-1.5">
              <NotificationBell align="left" />
              <ThemeToggle />
              <button
                onClick={() => setIsMobileSidebarOpen(false)}
                className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] md:hidden cursor-pointer"
                aria-label="Close navigation"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Primary Workspace Links */}
          <nav aria-label="Workspace navigation" className="space-y-1">
            {navItems.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href !== '/dashboard' && pathname.startsWith(item.href));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-teal-50/90 dark:bg-teal-500/15 text-teal-900 dark:text-teal-200 font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)]/70'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={
                        isActive
                          ? 'text-teal-600 dark:text-teal-400'
                          : 'text-[var(--text-muted)]'
                      }
                    >
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </div>

                  {item.badge && (
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                        item.href === '/chat'
                          ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* User Footer */}
        <div className="p-4 border-t border-[var(--border-subtle)]">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-teal-600/15 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300 font-semibold text-xs flex items-center justify-center shrink-0">
                {userInitial}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-[var(--text-main)] truncate">
                  {user?.email || 'Account'}
                </div>
              </div>
            </div>

            <button
              onClick={handleLogout}
              type="button"
              title="Sign out"
              aria-label="Sign out"
              className="p-2 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
            </button>
          </div>
        </div>
      </aside>

      {/* Fixed Slim Mobile Navigation Bar */}
      <div className="fixed top-0 inset-x-0 h-14 z-30 md:hidden flex items-center justify-between px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <button
          onClick={() => setIsMobileSidebarOpen(true)}
          type="button"
          className="p-2 rounded-lg text-[var(--text-main)] hover:bg-[var(--bg-subtle)] border border-[var(--border-subtle)] cursor-pointer"
          aria-label="Open navigation sidebar"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <span className="text-sm font-semibold text-[var(--text-main)]">{mobileTitle}</span>

        <div className="flex items-center gap-1.5">
          <NotificationBell align="right" />
          <Link
            href="/chat"
            aria-label="Open AI Mentor"
            className="p-2 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
              />
            </svg>
          </Link>
        </div>
      </div>

      {/* Main Content Area */}
      {fullBleed ? (
        <main className="fixed top-14 md:top-0 bottom-0 right-0 left-0 md:left-64 flex flex-col overflow-hidden bg-[var(--bg-page)]">
          {children}
        </main>
      ) : (
        <div className="flex-1 flex flex-col min-w-0 pt-14 md:pt-0 md:pl-64">
          <main className="flex-1 p-5 sm:p-8 lg:p-10 max-w-6xl w-full mx-auto">
            {children}
          </main>
        </div>
      )}

      {/* Floating Quick AI Mentor Popover Icon */}
      <QuickAiWidget />
    </div>
  );
}
