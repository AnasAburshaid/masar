'use client';

import React from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle2, ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui';
import type { RecentLearningEvent } from '@/lib/dashboardHelpers';

interface RecentActivityFeedProps {
  events: RecentLearningEvent[];
}

function formatActivityTimestamp(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return '';
  const date = new Date(parsed);
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function RecentActivityFeed({ events }: RecentActivityFeedProps) {
  return (
    <section className="space-y-3 min-w-0" aria-label="Recent learning activity">
      <h2 className="text-[18px] sm:text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-main)]">
        Recent Learning Activity
      </h2>

      {events.length > 0 ? (
        <Card padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
          {events.map((event) => {
            const isCompleted = event.kind === 'completed_item';
            return (
              <Link
                key={event.id}
                href={event.href}
                className="group min-h-[44px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--bg-subtle)]/55 transition-colors duration-[140ms] text-[13px]"
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  {isCompleted ? (
                    <CheckCircle2
                      className="w-4 h-4 text-[var(--status-success-text)] shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <BookOpen
                      className="w-4 h-4 text-[var(--brand-text)] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span className="sr-only">
                    {isCompleted ? 'Completed item:' : 'Roadmap update:'}
                  </span>
                  <span className="font-medium text-[var(--text-main)] truncate">
                    {event.title}
                  </span>
                  <span className="text-[12px] text-[var(--text-muted)] truncate hidden sm:inline">
                    — {event.context}
                  </span>
                </div>

                <span className="inline-flex items-center gap-1.5 text-[12px] font-mono text-[var(--text-muted)] tabular-nums shrink-0">
                  <span>{formatActivityTimestamp(event.timestamp)}</span>
                  <ChevronRight
                    className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-[opacity,transform] duration-[140ms]"
                    aria-hidden="true"
                  />
                </span>
              </Link>
            );
          })}
        </Card>
      ) : (
        <Card padding="md">
          <p className="text-[13px] text-[var(--text-muted)]">
            No learning activity recorded yet. Complete a topic or create a roadmap to populate your timeline.
          </p>
        </Card>
      )}
    </section>
  );
}
