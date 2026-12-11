'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { ThemeToggle } from '@/components/common/ThemeToggle';

function LandingNavLinks() {
  const pathname = usePathname();
  if (pathname !== '/') {
    return null;
  }

  return (
    <nav aria-label="Primary sections" className="hidden md:flex items-center gap-6">
      <a
        href="#features"
        className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
      >
        Features
      </a>
      <a
        href="#workflow"
        className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
      >
        How it works
      </a>
      <a
        href="#mentorship"
        className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
      >
        AI Mentorship
      </a>
    </nav>
  );
}

export function Header() {
  const { isAuthenticated, user, logout } = useAuth();

  return (
    <header className="w-full border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-md sticky top-0 z-50 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 dark:bg-emerald-500 flex items-center justify-center text-white shadow-sm shadow-emerald-600/20 group-hover:bg-emerald-500 dark:group-hover:bg-emerald-400 transition-colors">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.25}
                  d="M13 10V3L4 14h7v7l9-11h-7z"
                />
              </svg>
            </div>
            <span className="text-lg font-bold tracking-tight text-[var(--text-main)] group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
              Masar
            </span>
          </Link>

          {!isAuthenticated && (
            <Suspense fallback={null}>
              <LandingNavLinks />
            </Suspense>
          )}
        </div>

        <nav aria-label="Account navigation" className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />

          <div className="h-4 w-px bg-[var(--border-subtle)] mx-1 hidden sm:block" />

          {isAuthenticated ? (
            <>
              <Link
                href="/dashboard"
                className="text-xs sm:text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors"
              >
                Dashboard
              </Link>
              <Link
                href="/journeys"
                className="text-xs sm:text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors"
              >
                Journeys
              </Link>
              <Link
                href="/profile"
                className="hidden sm:inline-flex text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] px-3 py-1.5 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors"
              >
                Knowledge Profile
              </Link>
              <Link
                href="/chat"
                className="text-xs sm:text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors flex items-center gap-1.5"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>AI Chat</span>
              </Link>
              <button
                onClick={logout}
                type="button"
                title={user?.email ? `Signed in as ${user.email}` : 'Sign out'}
                className="text-xs sm:text-sm font-medium text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 px-2.5 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] px-3 py-1.5 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 px-4 py-2 rounded-lg shadow-xs active:scale-[0.98] transition-all"
              >
                Get Started
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
