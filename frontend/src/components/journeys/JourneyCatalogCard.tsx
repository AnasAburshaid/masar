'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Badge, LinkButton, ProgressBar } from '@/components/ui';
import type { Journey } from '@/types/journey';
import type { JourneyProgress } from '@/types/progress';
import { getJourneyProgressStats } from '@/lib/journeysHelpers';

interface JourneyCatalogCardProps {
  journey: Journey;
  progress?: JourneyProgress;
  onEdit: (journey: Journey) => void;
  onDelete: (journey: Journey) => void;
}

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return '';
  return new Date(parsed).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function JourneyCatalogCard({
  journey,
  progress,
  onEdit,
  onDelete,
}: JourneyCatalogCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const stats = getJourneyProgressStats(progress);
  const badgeVariant =
    stats.category === 'completed'
      ? 'success'
      : stats.category === 'in_progress'
        ? 'brand'
        : 'neutral';
  const progressTone =
    stats.category === 'completed'
      ? 'success'
      : stats.category === 'in_progress'
        ? 'brand'
        : 'neutral';

  const statusLabel =
    stats.category === 'completed'
      ? 'Completed'
      : stats.category === 'in_progress'
        ? 'Active'
        : 'Not started';

  const statusIcon =
    stats.category === 'completed' ? (
      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
      </svg>
    ) : stats.category === 'in_progress' ? (
      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2.2}
          d="M14.752 11.168l-4.586-2.66A1 1 0 008.7 9.37v5.26a1 1 0 001.466.862l4.586-2.66a1 1 0 000-1.664z"
        />
      </svg>
    ) : undefined;

  const ctaLabel =
    stats.category === 'in_progress'
      ? 'Continue roadmap'
      : stats.category === 'completed'
        ? 'Review roadmap'
        : 'Open roadmap';

  const skills = journey.target_skills ?? [];
  const visibleSkills = skills.slice(0, 3);
  const extraSkillCount = Math.max(0, skills.length - visibleSkills.length);
  const updatedLabel = formatShortDate(journey.updated_at || journey.created_at);

  return (
    <article className="min-w-0 rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-5 transition-[border-color] duration-150">
      {/* Top Body: Status, Overflow Menu, Title, Description, Skills */}
      <div className="space-y-3 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Badge
              variant={badgeVariant}
              dot={stats.category === 'not_started'}
              icon={statusIcon}
            >
              {statusLabel}
            </Badge>
            {journey.estimated_duration && (
              <span className="text-[11px] font-medium text-[var(--text-muted)] px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] truncate max-w-[160px]">
                {journey.estimated_duration}
              </span>
            )}
            {stats.phaseCount > 0 && (
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {stats.phaseCount} {stats.phaseCount === 1 ? 'phase' : 'phases'}
              </span>
            )}
          </div>

          {/* Subtle Accessible Secondary Actions Menu */}
          <div ref={menuContainerRef} className="relative shrink-0 -mr-1 -mt-1">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={`More actions for ${journey.title}`}
              title="Journey options"
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z"
                />
              </svg>
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label={`Actions for ${journey.title}`}
                className="absolute right-0 top-full mt-1.5 z-30 w-44 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)] py-1.5 origin-top-right"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit(journey);
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)] flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5 text-[var(--text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.9} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                  <span>Edit details</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(journey);
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium text-[var(--status-danger-text)] hover:bg-[var(--status-danger-bg)] flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.9} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  <span>Delete journey</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <Link
            href={`/journeys/${journey.id}`}
            className="block text-base font-semibold leading-snug text-[var(--text-main)] hover:text-[var(--brand-text)] transition-colors break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)] rounded"
          >
            {journey.title}
          </Link>
          {journey.description?.trim() && (
            <p className="text-xs sm:text-[13px] text-[var(--text-muted)] leading-relaxed line-clamp-2">
              {journey.description}
            </p>
          )}
        </div>

        {visibleSkills.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {visibleSkills.map((skill) => (
              <span
                key={skill}
                className="px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-muted)] max-w-full truncate"
              >
                {skill}
              </span>
            ))}
            {extraSkillCount > 0 && (
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums px-1">
                +{extraSkillCount} more
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bottom Progress & Primary Action Footer */}
      <div className="space-y-3.5">
        <div className="space-y-1.5">
          <ProgressBar
            value={stats.percentage}
            tone={progressTone}
            size="sm"
            label={`${journey.title} topic completion`}
          />
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
            <span>
              {stats.totalTopics > 0
                ? `${stats.completedTopics} of ${stats.totalTopics} topics`
                : 'No topics yet'}
            </span>
            <span className="font-semibold text-[var(--text-main)]">
              {stats.percentage}%
            </span>
          </div>
          {stats.checklistTotal > 0 && stats.checklistPercentage !== null && (
            <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
              Checklist completion: {stats.checklistCompleted}/{stats.checklistTotal} items ({stats.checklistPercentage}%)
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <LinkButton
            href={`/journeys/${journey.id}`}
            variant="tertiary"
            size="sm"
            className="group -ml-2"
          >
            <span>{ctaLabel}</span>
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

          {updatedLabel && (
            <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
              Updated {updatedLabel}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
