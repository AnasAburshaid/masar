'use client';

import React, { Suspense } from 'react';
import { RevisionCenterView } from '@/components/revision/RevisionCenterView';

export default function RevisionPage() {
  return (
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
  );
}
