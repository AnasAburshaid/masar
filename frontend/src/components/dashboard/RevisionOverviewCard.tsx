'use client';

import React from 'react';
import { Badge, Card, LinkButton } from '@/components/ui';
import type { RevisionDueItem } from '@/types/revision';

interface RevisionOverviewCardProps {
  dueItems: RevisionDueItem[];
  className?: string;
}

export function RevisionOverviewCard({
  dueItems,
  className = '',
}: RevisionOverviewCardProps) {
  const topDueItem = dueItems[0] ?? null;

  return (
    <Card className={`flex flex-col justify-between gap-4 ${className}`.trim()} padding="md">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-main)]">
            Revision Overview
          </h2>
          <Badge
            variant={dueItems.length > 0 ? 'warning' : 'success'}
            dot={dueItems.length > 0}
            icon={
              dueItems.length === 0 ? (
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </svg>
              ) : undefined
            }
          >
            {dueItems.length > 0 ? `${dueItems.length} due` : 'Caught up'}
          </Badge>
        </div>

        {topDueItem ? (
          <div className="rounded-xl bg-[var(--bg-subtle)]/60 p-3 space-y-1">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">
              Next scheduled review
            </p>
            <p className="text-sm font-semibold text-[var(--text-main)] leading-snug">
              {topDueItem.target_title}
            </p>
            <p className="text-xs text-[var(--text-muted)] truncate">
              {topDueItem.journey_title}
            </p>
            {dueItems.length > 1 && (
              <p className="text-[11px] text-[var(--text-muted)] pt-0.5">
                +{dueItems.length - 1} more queued in Revision Center
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            No spaced reviews are due right now. Completed modules automatically enter your recall queue.
          </p>
        )}
      </div>

      <LinkButton
        href={
          topDueItem
            ? `/revision?targetType=${topDueItem.target_type}&targetId=${topDueItem.target_id}`
            : '/revision'
        }
        variant={topDueItem ? 'primary' : 'secondary'}
        size="sm"
        className="w-full"
      >
        {topDueItem ? 'Start Spaced Review' : 'Open Revision Center'}
      </LinkButton>
    </Card>
  );
}
