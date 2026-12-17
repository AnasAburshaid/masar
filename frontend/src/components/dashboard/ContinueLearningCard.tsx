'use client';

import React from 'react';
import { Badge, Card, LinkButton, ProgressBar } from '@/components/ui';
import type { Journey } from '@/types/journey';
import type { JourneyProgress } from '@/types/progress';
import type { JourneyStatusCategory, NextLearningStep } from '@/lib/dashboardHelpers';

interface ContinueLearningCardProps {
  journey: Journey;
  progress?: JourneyProgress;
  category: JourneyStatusCategory;
  nextStep: NextLearningStep | null;
}

export function ContinueLearningCard({
  journey,
  progress,
  category,
  nextStep,
}: ContinueLearningCardProps) {
  const statusBadge =
    category === 'completed'
      ? {
          variant: 'success' as const,
          label: 'Completed roadmap',
          icon: (
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
          ),
        }
      : category === 'in_progress'
        ? {
            variant: 'brand' as const,
            label: 'Continue learning',
            dot: true,
          }
        : {
            variant: 'info' as const,
            label: 'Up next',
            dot: true,
          };

  return (
    <Card aria-label="Continue learning" padding="lg">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={statusBadge.variant}
              dot={'dot' in statusBadge ? statusBadge.dot : false}
              icon={'icon' in statusBadge ? statusBadge.icon : undefined}
            >
              {statusBadge.label}
            </Badge>
            {nextStep?.sectionTitle && (
              <span className="text-xs text-[var(--text-muted)] truncate">
                {nextStep.sectionTitle}
              </span>
            )}
          </div>

          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-semibold text-[var(--text-main)] leading-snug">
              {journey.title}
            </h2>
            {nextStep?.itemTitle ? (
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                Next {nextStep.itemType === 'project' ? 'project' : 'module'}:{' '}
                <span className="font-medium text-[var(--text-main)]">
                  {nextStep.itemTitle}
                </span>
              </p>
            ) : journey.description ? (
              <p className="text-xs sm:text-sm text-[var(--text-muted)] line-clamp-2 max-w-2xl">
                {journey.description}
              </p>
            ) : null}
          </div>

          {progress && (
            <div className="max-w-lg space-y-1.5 pt-0.5">
              <ProgressBar
                value={progress.percentage}
                tone={category === 'completed' ? 'success' : 'brand'}
                size="md"
                label={`${journey.title} progress`}
              />
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                <span>
                  {progress.completed_topics} of {progress.total_topics} topics done
                  {progress.sections.length > 0
                    ? ` across ${progress.sections.length} phases`
                    : ''}
                </span>
                <span className="font-semibold text-[var(--text-main)]">
                  {progress.percentage}%
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2 shrink-0">
          <LinkButton
            href={nextStep?.href || `/journeys/${journey.id}`}
            variant="primary"
            size="md"
            className="group w-full sm:w-auto"
          >
            <span>
              {category === 'not_started' ? 'Start Journey' : 'Continue Learning'}
            </span>
            <svg
              className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M9 5l7 7-7 7" />
            </svg>
          </LinkButton>

          <LinkButton
            href={`/journeys/${journey.id}`}
            variant="tertiary"
            size="sm"
            className="w-full sm:w-auto"
          >
            View roadmap overview
          </LinkButton>
        </div>
      </div>
    </Card>
  );
}
