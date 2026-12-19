'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Clock,
  Layers,
  MoreHorizontal,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { Journey } from '@/types/journey';
import type { JourneyProgress } from '@/types/progress';
import { getJourneyProgressStats } from '@/lib/journeysHelpers';
import type { JourneyStatusCategory } from '@/lib/dashboardHelpers';
import {
  Badge,
  type BadgeVariant,
  Card,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  IconButton,
  LinkButton,
  ProgressBar,
} from '@/components/ui';

interface JourneyCatalogCardProps {
  journey: Journey;
  progress?: JourneyProgress;
  onEdit: (journey: Journey) => void;
  onDelete: (journey: Journey) => void;
}

const STATUS_META: Record<
  JourneyStatusCategory,
  {
    label: string;
    badgeVariant: BadgeVariant;
    progressTone: 'brand' | 'success' | 'neutral';
    ctaLabel: string;
  }
> = {
  in_progress: {
    label: 'Active',
    badgeVariant: 'brand',
    progressTone: 'brand',
    ctaLabel: 'Continue',
  },
  completed: {
    label: 'Completed',
    badgeVariant: 'success',
    progressTone: 'success',
    ctaLabel: 'Review',
  },
  not_started: {
    label: 'Not started',
    badgeVariant: 'neutral',
    progressTone: 'neutral',
    ctaLabel: 'Open',
  },
};

export function JourneyCatalogCard({
  journey,
  progress,
  onEdit,
  onDelete,
}: JourneyCatalogCardProps) {
  const stats = getJourneyProgressStats(progress);
  const statusMeta = STATUS_META[stats.category];
  const durationLabel = journey.estimated_duration?.trim() || journey.weekly_study_schedule?.trim();

  return (
    <Card
      variant="default"
      padding="md"
      className="flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors duration-[140ms]"
    >
      {/* Top Meta & Contextual Actions */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Badge variant={statusMeta.badgeVariant} dot>
              {statusMeta.label}
            </Badge>
            {durationLabel && (
              <span className="inline-flex items-center gap-1 text-[12px] text-[var(--text-muted)] truncate max-w-[190px]">
                <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">{durationLabel}</span>
              </span>
            )}
          </div>

          <DropdownMenu
            align="right"
            label={`Actions for ${journey.title}`}
            trigger={
              <IconButton label={`More actions for ${journey.title}`}>
                <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </IconButton>
            }
          >
            <DropdownMenuItem
              icon={<Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />}
              onClick={() => onEdit(journey)}
            >
              Edit details
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              danger
              icon={<Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
              onClick={() => onDelete(journey)}
            >
              Delete journey
            </DropdownMenuItem>
          </DropdownMenu>
        </div>

        {/* Title & Concise Description */}
        <div className="space-y-1">
          <Link
            href={`/journeys/${journey.id}`}
            className="block text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-main)] hover:text-[var(--brand-text)] leading-snug line-clamp-2 transition-colors"
          >
            {journey.title}
          </Link>
          <p className="text-[13px] text-[var(--text-muted)] leading-[1.45] line-clamp-2">
            {journey.description?.trim() || 'No description added yet.'}
          </p>
        </div>
      </div>

      {/* Progress & Primary Action */}
      <div className="space-y-3 pt-1">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums">
            <span className="text-[var(--text-muted)]">
              <strong className="font-semibold text-[var(--text-main)]">
                {stats.completedTopics}/{stats.totalTopics}
              </strong>{' '}
              {stats.totalTopics === 1 ? 'topic' : 'topics'} completed
            </span>
            <span className="font-mono font-medium text-[var(--text-main)]">
              {stats.percentage}%
            </span>
          </div>
          <ProgressBar
            value={stats.percentage}
            tone={statusMeta.progressTone}
            size="sm"
            label={`${journey.title} topic completion`}
          />
          {stats.checklistPercentage !== null && (
            <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
              Checklist: {stats.checklistCompleted}/{stats.checklistTotal} sub-items ({stats.checklistPercentage}%)
            </p>
          )}
        </div>

        <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-muted)] tabular-nums">
            <Layers className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {stats.phaseCount} {stats.phaseCount === 1 ? 'phase' : 'phases'}
            </span>
          </span>

          <LinkButton
            href={`/journeys/${journey.id}`}
            variant={stats.category === 'in_progress' ? 'primary' : 'secondary'}
            size="sm"
          >
            <span>{statusMeta.ctaLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
          </LinkButton>
        </div>
      </div>
    </Card>
  );
}
