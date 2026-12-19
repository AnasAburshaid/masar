'use client';

import React from 'react';
import { Bell, CheckCircle2, RotateCcw } from 'lucide-react';
import { Badge, Card, LinkButton } from '@/components/ui';
import type { RevisionDueItem } from '@/types/revision';

interface RevisionOverviewCardProps {
  dueItems: RevisionDueItem[];
  unreadNotificationsCount: number;
  className?: string;
}

export function RevisionOverviewCard({
  dueItems,
  unreadNotificationsCount,
  className = '',
}: RevisionOverviewCardProps) {
  const topDueItem = dueItems[0] ?? null;

  return (
    <Card
      aria-label="Revision overview"
      padding="md"
      className={`flex flex-col justify-between gap-4 min-w-0 ${className}`.trim()}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-[var(--text-main)]">
            Revision Overview
          </h2>
          <Badge
            variant={dueItems.length > 0 ? 'warning' : 'success'}
            dot={dueItems.length > 0}
            icon={
              dueItems.length === 0 ? (
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              ) : undefined
            }
          >
            {dueItems.length > 0 ? `${dueItems.length} due` : 'Caught up'}
          </Badge>
        </div>

        {topDueItem ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 space-y-0.5">
            <p className="text-[12px] text-[var(--text-muted)]">Next scheduled review</p>
            <p className="text-[14px] font-medium text-[var(--text-main)] truncate">
              {topDueItem.target_title}
            </p>
            <p className="text-[12px] text-[var(--text-muted)] truncate">
              {topDueItem.journey_title}
              {dueItems.length > 1 ? ` · +${dueItems.length - 1} more queued` : ''}
            </p>
          </div>
        ) : (
          <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
            No spaced reviews are due right now. Completed topics enter your spaced recall schedule automatically.
          </p>
        )}
      </div>

      <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-muted)] tabular-nums">
          <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {unreadNotificationsCount}{' '}
            {unreadNotificationsCount === 1 ? 'unread notification' : 'unread notifications'}
          </span>
        </span>

        <LinkButton
          href={
            topDueItem
              ? `/revision?targetType=${topDueItem.target_type}&targetId=${topDueItem.target_id}`
              : '/revision'
          }
          variant={topDueItem ? 'primary' : 'secondary'}
          size="sm"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{topDueItem ? 'Start Review' : 'Revision Center'}</span>
        </LinkButton>
      </div>
    </Card>
  );
}
