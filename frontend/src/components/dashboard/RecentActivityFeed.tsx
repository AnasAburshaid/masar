'use client';

import React from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui';
import type { RecentLearningEvent } from '@/lib/dashboardHelpers';

interface RecentActivityFeedProps {
  events: RecentLearningEvent[];
}

function formatShortDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return '';
  return new Date(parsed).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function RecentActivityFeed({ events }: RecentActivityFeedProps) {
  if (events.length === 0) return null;

  return (
    <section className="space-y-3" aria-label="Recent learning activity">
      <h2 className="text-sm sm:text-base font-semibold text-[var(--text-main)]">
        Recent Learning Activity
      </h2>
      <Card padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
        {events.map((event) => (
          <Link
            key={event.id}
            href={event.href}
            className="group px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--bg-subtle)]/60 transition-[background-color] duration-150 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]"
          >
            <div className="min-w-0 flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  event.kind === 'completed_item'
                    ? 'bg-[var(--status-success-dot)]'
                    : 'bg-[var(--brand-accent)]'
                }`}
              />
              <span className="font-medium text-[var(--text-main)] truncate">
                {event.title}
              </span>
              <span className="text-[var(--text-muted)] truncate hidden sm:inline">
                — {event.context}
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
              <span>{formatShortDate(event.timestamp)}</span>
              <svg
                className="w-3 h-3 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-[opacity,transform] duration-150"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </span>
          </Link>
        ))}
      </Card>
    </section>
  );
}
