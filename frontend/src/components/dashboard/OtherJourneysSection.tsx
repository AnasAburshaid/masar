'use client';

import React from 'react';
import Link from 'next/link';
import { Badge, Button, Card, LinkButton, ProgressBar } from '@/components/ui';
import type { Journey } from '@/types/journey';
import type { JourneyProgress } from '@/types/progress';
import {
  getJourneyStatusCategory,
  type JourneyFilter,
} from '@/lib/dashboardHelpers';

interface OtherJourneysSectionProps {
  otherJourneys: Journey[];
  visibleJourneys: Journey[];
  journeyProgressMap: Record<number, JourneyProgress>;
  journeyFilter: JourneyFilter;
  onFilterChange: (next: JourneyFilter) => void;
}

const FILTER_TABS: Array<{ key: JourneyFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'in_progress', label: 'Active' },
  { key: 'completed', label: 'Completed' },
  { key: 'not_started', label: 'Not started' },
];

export function OtherJourneysSection({
  otherJourneys,
  visibleJourneys,
  journeyProgressMap,
  journeyFilter,
  onFilterChange,
}: OtherJourneysSectionProps) {
  if (otherJourneys.length === 0) return null;

  return (
    <section className="space-y-3.5" aria-label="Other journeys">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm sm:text-base font-semibold text-[var(--text-main)]">
            Other Journeys ({otherJourneys.length})
          </h2>
          <LinkButton href="/journeys" variant="tertiary" size="sm">
            Manage all
          </LinkButton>
        </div>

        {otherJourneys.length > 2 && (
          <div
            role="tablist"
            aria-label="Filter other journeys"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
          >
            {FILTER_TABS.map((tab) => {
              const active = journeyFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onFilterChange(tab.key)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-[background-color,color] duration-150 cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-main)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {visibleJourneys.length === 0 ? (
        <Card variant="subtle" padding="sm" className="text-center space-y-2">
          <p className="text-xs text-[var(--text-muted)]">
            No other journeys match this status filter.
          </p>
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => onFilterChange('all')}
          >
            Show all
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visibleJourneys.map((journey) => {
            const prog = journeyProgressMap[journey.id] || {
              journey_id: journey.id,
              title: journey.title,
              completed_topics: 0,
              total_topics: 0,
              percentage: 0,
              is_complete: false,
              sections: [],
            };
            const category = getJourneyStatusCategory(prog);
            const badgeVariant =
              category === 'completed'
                ? 'success'
                : category === 'in_progress'
                  ? 'info'
                  : 'neutral';
            const progressTone =
              category === 'completed'
                ? 'success'
                : category === 'in_progress'
                  ? 'brand'
                  : 'neutral';
            const statusLabel =
              category === 'completed'
                ? 'Done'
                : category === 'in_progress'
                  ? 'Active'
                  : 'Not started';

            return (
              <Link
                key={journey.id}
                href={`/journeys/${journey.id}`}
                className="group block rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] p-4 sm:p-5 transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={badgeVariant}
                        dot={category !== 'completed'}
                        icon={
                          category === 'completed' ? (
                            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                            </svg>
                          ) : undefined
                        }
                      >
                        {statusLabel}
                      </Badge>
                      {prog.sections.length > 0 && (
                        <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                          {prog.sections.length} {prog.sections.length === 1 ? 'phase' : 'phases'}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-semibold text-[var(--text-main)] truncate pt-0.5">
                      {journey.title}
                    </h3>

                    {journey.description && (
                      <p className="text-xs text-[var(--text-muted)] line-clamp-1">
                        {journey.description}
                      </p>
                    )}
                  </div>

                  <svg
                    className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--brand-text)] group-hover:translate-x-0.5 transition-[transform,color] duration-150 shrink-0 mt-1"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </div>

                <div className="mt-3.5 space-y-1.5">
                  <ProgressBar
                    value={prog.percentage}
                    tone={progressTone}
                    size="sm"
                    label={`${journey.title} progress`}
                  />
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                    <span>
                      {prog.completed_topics}/{prog.total_topics} topics
                    </span>
                    <span className="font-semibold text-[var(--text-main)]">
                      {prog.percentage}%
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
