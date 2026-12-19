'use client';

import React, { useRef } from 'react';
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
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (otherJourneys.length === 0) return null;

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = index;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % FILTER_TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + FILTER_TABS.length) % FILTER_TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = FILTER_TABS.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    const targetTab = FILTER_TABS[nextIndex];
    onFilterChange(targetTab.key);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <section className="space-y-3.5 min-w-0" aria-label="Other journeys">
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
            className="max-w-full inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
          >
            {FILTER_TABS.map((tab, idx) => {
              const active = journeyFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  onClick={() => onFilterChange(tab.key)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-[background-color,color] duration-150 cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--brand-text)] font-semibold'
                      : 'text-[var(--text-on-subtle)] hover:text-[var(--text-main)]'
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

            const statusIcon =
              category === 'completed' ? (
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </svg>
              ) : category === 'in_progress' ? (
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M14.752 11.168l-4.586-2.66A1 1 0 008.7 9.37v5.26a1 1 0 001.466.862l4.586-2.66a1 1 0 000-1.664z" />
                </svg>
              ) : undefined;

            return (
              <Link
                key={journey.id}
                href={`/journeys/${journey.id}`}
                className="group block min-w-0 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] p-4 sm:p-5 transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={badgeVariant}
                        dot={category === 'not_started'}
                        icon={statusIcon}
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
