'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Badge, Card, LinkButton, ProgressBar } from '@/components/ui';
import type { Journey } from '@/types/journey';
import type { JourneyProgress } from '@/types/progress';
import type { JourneyStatusCategory, NextLearningStep } from '@/lib/dashboardHelpers';

interface ContinueLearningCardProps {
  journey: Journey;
  progress?: JourneyProgress;
  category: JourneyStatusCategory;
  nextStep: NextLearningStep | null;
  allCompleted?: boolean;
}

export function ContinueLearningCard({
  journey,
  progress,
  category,
  nextStep,
  allCompleted = false,
}: ContinueLearningCardProps) {
  const topicPct = progress
    ? progress.total_topics > 0
      ? Math.max(0, Math.min(100, Math.round((progress.completed_topics / progress.total_topics) * 100)))
      : Math.round(progress.percentage)
    : 0;

  const statusBadge =
    category === 'completed'
      ? {
          variant: 'success' as const,
          label: allCompleted ? 'All roadmaps completed' : 'Completed roadmap',
          icon: <CheckCircle2 className="w-3 h-3" aria-hidden="true" />,
        }
      : category === 'in_progress'
        ? {
            variant: 'brand' as const,
            label: 'Continue learning',
            dot: true,
          }
        : {
            variant: 'info' as const,
            label: 'Ready to start',
            dot: true,
          };

  const primaryCtaLabel =
    category === 'completed'
      ? 'Review Roadmap'
      : category === 'not_started'
        ? 'Start Learning'
        : 'Resume Learning';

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
              <span className="text-[12px] text-[var(--text-muted)] truncate">
                {nextStep.sectionTitle}
              </span>
            )}
          </div>

          <div className="space-y-1">
            <h2 className="text-[18px] sm:text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-main)] leading-snug">
              {journey.title}
            </h2>
            {category !== 'completed' && nextStep?.itemTitle ? (
              <p className="text-[14px] text-[var(--text-muted)]">
                Next {nextStep.itemType === 'project' ? 'project' : 'topic'}:{' '}
                <span className="font-medium text-[var(--text-main)]">
                  {nextStep.itemTitle}
                </span>
              </p>
            ) : category === 'completed' ? (
              <p className="text-[14px] text-[var(--text-muted)]">
                Every topic in this roadmap is completed. Revisit concepts via assessments or start a new roadmap.
              </p>
            ) : journey.description ? (
              <p className="text-[14px] text-[var(--text-muted)] line-clamp-2 max-w-2xl">
                {journey.description}
              </p>
            ) : null}
          </div>

          {progress && (
            <div className="max-w-lg space-y-1.5 pt-0.5">
              <ProgressBar
                value={topicPct}
                tone={category === 'completed' ? 'success' : 'brand'}
                size="md"
                label={`${journey.title} topic completion`}
              />
              <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)] tabular-nums">
                <span>
                  {progress.completed_topics} of {progress.total_topics} topics completed
                  {progress.sections.length > 0
                    ? ` · ${progress.sections.length} ${progress.sections.length === 1 ? 'phase' : 'phases'}`
                    : ''}
                </span>
                <span className="font-semibold text-[var(--text-main)]">
                  {topicPct}%
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
          <LinkButton
            href={category === 'completed' ? `/journeys/${journey.id}` : nextStep?.href || `/journeys/${journey.id}`}
            variant="primary"
            size="lg"
            className="group w-full sm:w-auto"
          >
            <span>{primaryCtaLabel}</span>
            <ArrowRight
              className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </LinkButton>

          <Link
            href={category === 'completed' ? '/journeys' : `/journeys/${journey.id}`}
            className="text-center text-[13px] font-medium text-[var(--brand-text)] hover:underline px-2 py-1 rounded-[var(--radius-sm)]"
          >
            {category === 'completed' ? 'Browse all roadmaps' : 'View journey overview'}
          </Link>
        </div>
      </div>
    </Card>
  );
}
