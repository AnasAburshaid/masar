'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { BrandMark, Button, LinkButton } from '@/components/ui';
import { isWorkspaceRoute } from '@/lib/workspaceRoutes';

function HeaderContent() {
  const { isAuthenticated, user, logout } = useAuth();
  const pathname = usePathname();

  if (isWorkspaceRoute(pathname)) {
    return null;
  }

  return (
    <header className="w-full border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/95 backdrop-blur-sm sticky top-0 z-50 transition-colors duration-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <BrandMark href="/" />

        <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />

          <div className="h-4 w-px bg-[var(--border-subtle)] mx-1 hidden sm:block" />

          {isAuthenticated ? (
            <>
              <LinkButton href="/dashboard" variant="primary" size="md">
                Open workspace
              </LinkButton>
              <Button
                onClick={logout}
                variant="ghost"
                size="sm"
                title={user?.email ? `Signed in as ${user.email}` : 'Sign out'}
                className="hover:text-[var(--status-danger-text)] hover:bg-[var(--status-danger-bg)]"
              >
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="text-xs sm:text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] px-3 py-1.5 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors"
              >
                Sign in
              </Link>
              <LinkButton href="/register" variant="primary" size="md">
                Get started
              </LinkButton>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export function Header() {
  return (
    <Suspense fallback={null}>
      <HeaderContent />
    </Suspense>
  );
}
