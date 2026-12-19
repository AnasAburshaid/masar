'use client';

import React from 'react';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-[var(--radius-md)] bg-[var(--bg-subtle)] ${className}`.trim()}
    />
  );
}

export function SkeletonRow({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-between gap-4 p-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] ${className}`.trim()}
    >
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <Skeleton className="w-8 h-8 rounded-[var(--radius-md)] shrink-0" />
        <div className="space-y-2 flex-1 max-w-sm">
          <Skeleton className="h-3.5 w-3/5" />
          <Skeleton className="h-3 w-2/5" />
        </div>
      </div>
      <Skeleton className="h-7 w-20 shrink-0" />
    </div>
  );
}

export function SkeletonCard({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`p-5 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3 ${className}`.trim()}
    >
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-3.5 w-4/5" />
      <Skeleton className="h-2 w-full mt-2" />
    </div>
  );
}
