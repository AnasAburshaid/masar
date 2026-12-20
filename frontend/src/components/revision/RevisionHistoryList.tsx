'use client';

import React from 'react';
import { Badge, Card, EmptyState, ListRow, SkeletonRow, type BadgeVariant } from '@/components/ui';
import type { ReviewRecord, RevisionOutcome } from '@/types/revision';

interface RevisionHistoryListProps {
  history: ReviewRecord[];
  isLoading: boolean;
}

const OUTCOME_VARIANT: Record<RevisionOutcome, BadgeVariant> = {
  again: 'danger',
  hard: 'warning',
  good: 'success',
  easy: 'info',
};

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function RevisionHistoryList({ history, isLoading }: RevisionHistoryListProps) {
  if (isLoading) {
    return (
      <div className="space-y-2.5">
        <SkeletonRow />
        <SkeletonRow />
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <EmptyState
        title="No completed reviews yet"
        description="Complete a revision session with flashcards or a short quiz to record your recall history."
      />
    );
  }

  return (
    <Card padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
      {history.map((record) => (
        <ListRow
          key={record.id}
          title={
            <span className="flex flex-wrap items-center gap-2">
              <Badge
                variant={OUTCOME_VARIANT[record.outcome] ?? 'neutral'}
                className="capitalize"
              >
                {record.outcome}
              </Badge>
              <span className="text-xs text-[var(--text-muted)] font-normal capitalize">
                {record.previous_state} → {record.new_state}
              </span>
              {record.score_percentage !== null && (
                <span className="text-xs font-semibold tabular-nums text-[var(--text-main)]">
                  {Math.round(record.score_percentage)}%
                </span>
              )}
            </span>
          }
          trailing={
            <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
              Reviewed {formatDate(record.reviewed_at)}
            </span>
          }
        />
      ))}
    </Card>
  );
}
