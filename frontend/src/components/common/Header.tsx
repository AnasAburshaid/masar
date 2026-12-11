'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { ThemeToggle } from '@/components/common/ThemeToggle';

export function Header() {
  const { isAuthenticated, user, logout } = useAuth();

  return (
    <header className="w-full border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/90 backdrop-blur-md sticky top-0 z-50 transition-colors duration-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-600 dark:bg-emerald-500 flex items-center justify-center text-white dark:text-zinc-950 shadow-xs transition-transform group-hover:scale-[1.03]">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.4}
                d="M13 10V3L4 14h7v7l9-11h-7z"
              />
            </svg>
          </div>
          <span className="text-base font-bold tracking-tight text-[var(--text-main)]">
            Masar
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-3">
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
                Profile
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
                className="text-sm font-semibold bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 px-4 py-2 rounded-lg active:scale-[0.98] transition-all"
              >
                Get started
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
