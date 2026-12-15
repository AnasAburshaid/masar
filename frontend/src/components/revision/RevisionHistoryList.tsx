'use client';

import React from 'react';
import type { ReviewRecord, RevisionOutcome } from '@/types/revision';

interface RevisionHistoryListProps {
  history: ReviewRecord[];
  isLoading: boolean;
}

const OUTCOME_BADGE: Record<RevisionOutcome, string> = {
  again: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  hard: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  good: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  easy: 'bg-sky-500/15 text-sky-800 dark:text-sky-300',
};

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function RevisionHistoryList({ history, isLoading }: RevisionHistoryListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3 animate-pulse">
        <div className="h-16 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
        <div className="h-16 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div className="p-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center space-y-1.5">
        <p className="text-sm font-medium text-[var(--text-main)]">No completed reviews yet</p>
        <p className="text-xs text-[var(--text-muted)]">
          Complete a revision session with flashcards or a quiz to record your progress here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {history.map((record) => (
        <div
          key={record.id}
          className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`text-xs font-semibold px-2.5 py-0.5 rounded-full capitalize ${
                OUTCOME_BADGE[record.outcome] || 'bg-[var(--bg-subtle)] text-[var(--text-main)]'
              }`}
            >
              {record.outcome}
            </span>
            <span className="text-xs text-[var(--text-muted)] capitalize">
              {record.previous_state} → {record.new_state}
            </span>
            {record.score_percentage !== null && (
              <span className="text-xs font-medium text-[var(--text-main)]">
                Score {record.score_percentage.toFixed(0)}%
              </span>
            )}
          </div>

          <span className="text-xs text-[var(--text-muted)]">
            Reviewed {formatDate(record.reviewed_at)}
          </span>
        </div>
      ))}
    </div>
  );
}
