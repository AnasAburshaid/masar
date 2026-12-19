'use client';

import React from 'react';
import { Card, ProgressBar } from '@/components/ui';
import type { DashboardStats } from '@/types/progress';

interface LearningProgressCardProps {
  stats: DashboardStats;
  className?: string;
}

export function LearningProgressCard({
  stats,
  className = '',
}: LearningProgressCardProps) {
  return (
    <Card
      aria-label="Learning progress overview"
      padding="md"
      className={`flex flex-col justify-between gap-4 min-w-0 ${className}`.trim()}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-[var(--text-main)]">
            Learning Progress
          </h2>
          <span className="text-[13px] font-semibold tabular-nums text-[var(--brand-text)]">
            {stats.overallPercentage}% topic completion
          </span>
        </div>

        <ProgressBar
          value={stats.overallPercentage}
          tone={stats.overallPercentage >= 100 && stats.totalTopics > 0 ? 'success' : 'brand'}
          size="md"
          label="Overall topic completion across all journeys"
        />
      </div>

      <dl className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] pt-3 border-t border-[var(--border-subtle)] text-left">
        <div className="pr-2 sm:pr-3 min-w-0">
          <dt className="text-[12px] text-[var(--text-muted)]">Topics done</dt>
          <dd className="mt-0.5 text-[18px] font-semibold tabular-nums text-[var(--text-main)]">
            {stats.completedTopics}
            <span className="text-[12px] font-normal text-[var(--text-muted)]">
              /{stats.totalTopics}
            </span>
          </dd>
        </div>

        <div className="px-2 sm:px-3 min-w-0">
          <dt className="text-[12px] text-[var(--text-muted)]">Active</dt>
          <dd className="mt-0.5 text-[18px] font-semibold tabular-nums text-[var(--text-main)]">
            {stats.inProgressJourneys}
          </dd>
        </div>

        <div className="pl-2 sm:pl-3 min-w-0">
          <dt className="text-[12px] text-[var(--text-muted)]">Completed</dt>
          <dd className="mt-0.5 text-[18px] font-semibold tabular-nums text-[var(--status-success-text)]">
            {stats.completedJourneys}
          </dd>
        </div>
      </dl>
    </Card>
  );
}
