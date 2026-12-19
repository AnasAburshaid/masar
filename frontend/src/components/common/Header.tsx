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
    <header className="w-full border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] sticky top-0 z-50 transition-colors duration-[150ms]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
        <BrandMark href="/" size="sm" />

        <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-2.5">
          <ThemeToggle />

          <div className="h-4 w-px bg-[var(--border-subtle)] mx-0.5 hidden sm:block" />

          {isAuthenticated ? (
            <>
              <LinkButton href="/dashboard" variant="primary" size="sm">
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
                className="inline-flex items-center h-9 sm:h-8 px-3 rounded-[var(--radius-md)] text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors duration-[140ms]"
              >
                Sign in
              </Link>
              <LinkButton href="/register" variant="primary" size="sm">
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
