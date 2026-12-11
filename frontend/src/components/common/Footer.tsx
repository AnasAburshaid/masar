'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

export function Footer() {
  const { isAuthenticated } = useAuth();

  return (
    <footer className="w-full border-t border-[var(--border-subtle)] bg-[var(--bg-page)] py-6 text-xs text-[var(--text-muted)] transition-colors duration-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[var(--text-main)]">Masar</span>
          <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
          <span>Developer Learning Workspace</span>
        </div>

        <nav aria-label="Footer navigation" className="flex items-center gap-5">
          {isAuthenticated ? (
            <>
              <Link href="/dashboard" className="hover:text-[var(--text-main)] transition-colors">
                Dashboard
              </Link>
              <Link href="/journeys" className="hover:text-[var(--text-main)] transition-colors">
                Journeys
              </Link>
              <Link href="/profile" className="hover:text-[var(--text-main)] transition-colors">
                Profile
              </Link>
              <Link href="/chat" className="hover:text-[var(--text-main)] transition-colors">
                AI Chat
              </Link>
            </>
          ) : (
            <>
              <Link href="/login" className="hover:text-[var(--text-main)] transition-colors">
                Sign in
              </Link>
              <Link href="/register" className="hover:text-[var(--text-main)] transition-colors font-medium text-[var(--text-main)]">
                Create account
              </Link>
            </>
          )}
        </nav>
      </div>
    </footer>
  );
}
