'use client';

import React, { Suspense } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { RevisionCenterView } from '@/components/revision/RevisionCenterView';

export default function RevisionPage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <Suspense
          fallback={
            <div className="space-y-6 animate-pulse">
              <div className="h-14 w-64 rounded-xl bg-[var(--bg-subtle)]" />
              <div className="h-80 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
            </div>
          }
        >
          <RevisionCenterView />
        </Suspense>
      </AppLayout>
    </ProtectedRoute>
  );
}
