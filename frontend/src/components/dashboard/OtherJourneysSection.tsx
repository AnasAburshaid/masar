'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle2, ChevronRight, Play } from 'lucide-react';
import { Badge, Button, Card, LinkButton, ProgressBar, Tabs } from '@/components/ui';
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

const FILTER_TABS: ReadonlyArray<{ id: JourneyFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'in_progress', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'not_started', label: 'Not started' },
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
    <section className="space-y-3 min-w-0" aria-label="Other journeys">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-[18px] sm:text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-main)]">
            Other Journeys ({otherJourneys.length})
          </h2>
          <LinkButton href="/journeys" variant="tertiary" size="sm">
            Manage all
          </LinkButton>
        </div>

        {otherJourneys.length > 2 && (
          <Tabs
            items={FILTER_TABS}
            value={journeyFilter}
            onChange={onFilterChange}
            ariaLabel="Filter other journeys"
            variant="segmented"
          />
        )}
      </div>

      {visibleJourneys.length === 0 ? (
        <Card variant="subtle" padding="sm" className="text-center space-y-2">
          <p className="text-[13px] text-[var(--text-muted)]">
            No other journeys match this status filter.
          </p>
          <Button variant="tertiary" size="sm" onClick={() => onFilterChange('all')}>
            Show all
          </Button>
        </Card>
      ) : (
        <Card padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
          {visibleJourneys.map((journey) => {
            const prog = journeyProgressMap[journey.id];
            const category = getJourneyStatusCategory(prog);
            const totalTopics = prog?.total_topics ?? 0;
            const completedTopics = prog?.completed_topics ?? 0;
            const topicPct =
              totalTopics > 0
                ? Math.max(0, Math.min(100, Math.round((completedTopics / totalTopics) * 100)))
                : Math.round(prog?.percentage ?? 0);

            const badgeVariant =
              category === 'completed'
                ? 'success'
                : category === 'in_progress'
                  ? 'brand'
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
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              ) : category === 'in_progress' ? (
                <Play className="w-3 h-3" aria-hidden="true" />
              ) : undefined;

            return (
              <Link
                key={journey.id}
                href={`/journeys/${journey.id}`}
                className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 hover:bg-[var(--bg-subtle)]/55 transition-colors duration-[140ms]"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={badgeVariant}
                      dot={category === 'not_started'}
                      icon={statusIcon}
                    >
                      {statusLabel}
                    </Badge>
                    <span className="text-[14px] font-medium text-[var(--text-main)] truncate">
                      {journey.title}
                    </span>
                  </div>
                  {journey.description && (
                    <p className="text-[12px] text-[var(--text-muted)] line-clamp-1">
                      {journey.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-4 shrink-0 sm:w-56">
                  <div className="flex-1 space-y-1">
                    <ProgressBar
                      value={topicPct}
                      tone={progressTone}
                      size="sm"
                      label={`${journey.title} topic completion`}
                    />
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                      <span>
                        {completedTopics}/{totalTopics} topics
                      </span>
                      <span className="font-medium text-[var(--text-main)]">{topicPct}%</span>
                    </div>
                  </div>
                  <ChevronRight
                    className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--brand-text)] group-hover:translate-x-0.5 transition-[transform,color] duration-[140ms]"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            );
          })}
        </Card>
      )}
    </section>
  );
}
