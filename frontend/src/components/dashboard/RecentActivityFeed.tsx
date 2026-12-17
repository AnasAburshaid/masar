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
    <section className="space-y-3 min-w-0" aria-label="Recent learning activity">
      <h2 className="text-sm sm:text-base font-semibold text-[var(--text-main)]">
        Recent Learning Activity
      </h2>
      <Card padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
        {events.map((event) => {
          const isCompleted = event.kind === 'completed_item';
          return (
            <Link
              key={event.id}
              href={event.href}
              className="group min-h-[44px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--bg-subtle)]/60 transition-[background-color] duration-150 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]"
            >
              <div className="min-w-0 flex items-center gap-2.5">
                {isCompleted ? (
                  <svg
                    className="w-3.5 h-3.5 text-[var(--status-success-text)] shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <svg
                    className="w-3.5 h-3.5 text-[var(--brand-text)] shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                    />
                  </svg>
                )}
                <span className="sr-only">
                  {isCompleted ? 'Completed item:' : 'Roadmap update:'}
                </span>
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
          );
        })}
      </Card>
    </section>
  );
}
