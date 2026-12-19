'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { isWorkspaceRoute } from '@/lib/workspaceRoutes';

function FooterContent() {
  const { isAuthenticated } = useAuth();
  const pathname = usePathname();

  if (isWorkspaceRoute(pathname)) {
    return null;
  }

  return (
    <footer className="w-full border-t border-[var(--border-subtle)] bg-[var(--bg-page)] py-5 text-[12px] text-[var(--text-muted)] transition-colors duration-[150ms]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[var(--text-main)]">Masar</span>
          <span className="text-[var(--border-strong)]" aria-hidden="true">
            /
          </span>
          <span>Developer Learning Workspace</span>
        </div>

        <nav aria-label="Footer navigation" className="flex items-center gap-5">
          {isAuthenticated ? (
            <Link
              href="/dashboard"
              className="hover:text-[var(--text-main)] transition-colors font-medium text-[var(--text-main)]"
            >
              Open workspace
            </Link>
          ) : (
            <>
              <Link href="/login" className="hover:text-[var(--text-main)] transition-colors">
                Sign in
              </Link>
              <Link
                href="/register"
                className="hover:text-[var(--text-main)] transition-colors font-medium text-[var(--text-main)]"
              >
                Create account
              </Link>
            </>
          )}
        </nav>
      </div>
    </footer>
  );
}

export function Footer() {
  return (
    <Suspense fallback={null}>
      <FooterContent />
    </Suspense>
  );
}
