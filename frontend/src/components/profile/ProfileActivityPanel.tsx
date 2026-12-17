'use client';

import React, { useMemo, useState } from 'react';
import type {
  ProfileActivityItem,
  ProfileItem,
  ProfileMaintenanceSuggestion,
  ProfileTimelineSummary,
} from '@/types/profile';
import { formatCategoryLabel, formatRelativeDateLabel } from '@/lib/profileHubHelpers';

interface ProfileActivityPanelProps {
  activities: ProfileActivityItem[];
  suggestions: ProfileMaintenanceSuggestion[];
  timeline?: ProfileTimelineSummary | null;
  allItems: ProfileItem[];
  onInspectItem: (item: ProfileItem) => void;
  onEditItem: (item: ProfileItem) => void;
  onJumpToPendingReview: () => void;
}

type ActivityFilter = 'all' | 'documents' | 'items' | 'confirmations';

function formatEventLabel(eventType: string): string {
  switch (eventType) {
    case 'document_uploaded':
      return 'Uploaded';
    case 'document_extracted':
      return 'AI Extraction';
    case 'document_extraction_failed':
      return 'Extraction Error';
    case 'item_added':
      return 'Added';
    case 'item_confirmed':
      return 'Confirmed';
    case 'item_updated':
      return 'Updated';
    case 'item_removed':
      return 'Removed';
    case 'bio_updated':
      return 'Summary';
    default:
      return eventType;
  }
}

function getEventDotColor(eventType: string): string {
  switch (eventType) {
    case 'document_extraction_failed':
    case 'item_removed':
      return 'bg-rose-500';
    case 'document_uploaded':
    case 'document_extracted':
      return 'bg-sky-500';
    case 'bio_updated':
      return 'bg-[var(--brand-highlight)]';
    case 'item_confirmed':
    case 'item_added':
    case 'item_updated':
    default:
      return 'bg-blue-500';
  }
}

function getKindBadge(kind: ProfileMaintenanceSuggestion['kind']): {
  label: string;
  badgeClass: string;
} {
  switch (kind) {
    case 'conflict':
      return {
        label: 'Conflict',
        badgeClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
      };
    case 'duplicate':
      return {
        label: 'Duplicate',
        badgeClass: 'bg-amber-500/12 text-amber-800 dark:text-amber-200',
      };
    case 'needs_update':
      return {
        label: 'Review',
        badgeClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
      };
    case 'missing_details':
    default:
      return {
        label: 'Missing detail',
        badgeClass: 'bg-[var(--bg-subtle)] text-[var(--text-muted)]',
      };
  }
}

export function ProfileActivityPanel({
  activities,
  suggestions,
  timeline,
  allItems,
  onInspectItem,
  onEditItem,
  onJumpToPendingReview,
}: ProfileActivityPanelProps) {
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');

  const itemsById = useMemo(() => {
    const map: Record<number, ProfileItem> = {};
    for (const item of allItems) {
      map[item.id] = item;
    }
    return map;
  }, [allItems]);

  const filteredActivities = useMemo(() => {
    return activities.filter((entry) => {
      if (activityFilter === 'documents') {
        return entry.event_type.startsWith('document_');
      }
      if (activityFilter === 'confirmations') {
        return entry.event_type === 'item_confirmed';
      }
      if (activityFilter === 'items') {
        return ['item_added', 'item_updated', 'item_removed', 'bio_updated'].includes(
          entry.event_type
        );
      }
      return true;
    });
  }, [activities, activityFilter]);

  return (
    <div className="space-y-6">
      {/* Compact Inline Timeline Bar (instead of 4 separate loud boxes) */}
      {timeline && (
        <section className="rounded-2xl bg-gradient-to-r from-sky-50/70 via-[var(--bg-surface)] to-blue-50/60 dark:from-sky-950/20 dark:via-[var(--bg-surface)] dark:to-blue-950/20 border border-[var(--border-subtle)] px-6 py-4 grid grid-cols-2 sm:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
          <div className="pt-1 sm:pt-0">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Current / Active</p>
            <p className="text-xl font-semibold tabular-nums text-[var(--text-main)] mt-0.5">
              {timeline.current_count}
            </p>
          </div>
          <div className="pt-2 sm:pt-0 sm:pl-4">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Historical / Past</p>
            <p className="text-xl font-semibold tabular-nums text-[var(--text-main)] mt-0.5">
              {timeline.historical_count}
            </p>
          </div>
          <div className="pt-2 sm:pt-0 sm:pl-4">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Confirmed</p>
            <p className="text-xl font-semibold tabular-nums text-blue-700 dark:text-blue-400 mt-0.5">
              {timeline.confirmed_count}
            </p>
          </div>
          <div className="pt-2 sm:pt-0 sm:pl-4">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Pending review</p>
            <p className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {timeline.pending_count}
            </p>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Visual Activity Timeline */}
        <section className="lg:col-span-7 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                Activity Timeline ({filteredActivities.length})
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Significant uploads, extractions, confirmations, and profile updates
              </p>
            </div>

            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['all', 'All'],
                  ['documents', 'Docs'],
                  ['confirmations', 'Approved'],
                  ['items', 'Edits'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setActivityFilter(val)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    activityFilter === val
                      ? 'bg-[var(--brand-accent)] text-[var(--brand-on-accent)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredActivities.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-muted)]">
              No events match the selected filter yet.
            </div>
          ) : (
            <div className="p-6">
              <ol className="relative border-l border-[var(--border-subtle)] ml-2 space-y-5">
                {filteredActivities.map((act, index) => {
                  const linked = act.item_id ? itemsById[act.item_id] : undefined;
                  return (
                    <li
                      key={act.id ? `act-${act.id}` : `synth-${act.event_type}-${index}`}
                      className="pl-5 relative"
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full ring-4 ring-[var(--bg-surface)] absolute -left-[5.5px] top-1 ${getEventDotColor(act.event_type)}`}
                        aria-hidden="true"
                      />
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                              {formatEventLabel(act.event_type)}
                            </span>
                            <span className="text-[11px] text-[var(--text-muted)]">
                              {formatRelativeDateLabel(act.created_at)}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-main)] leading-relaxed">
                            {act.description}
                          </p>
                        </div>

                        {linked && (
                          <button
                            type="button"
                            onClick={() => onInspectItem(linked)}
                            className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
                          >
                            View
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </section>

        {/* Reviewable Quality & Maintenance Audit */}
        <section className="lg:col-span-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)]">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">
              Quality Audit ({suggestions.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Reviewable suggestions — confirmed data is never auto-overwritten
            </p>
          </div>

          {suggestions.length === 0 ? (
            <div className="p-6 text-xs text-[var(--text-muted)]">
              Your profile looks clean — no duplicates, conflicts, or missing-detail warnings detected.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {suggestions.map((sug) => {
                const badge = getKindBadge(sug.kind);
                const linkedItems = sug.item_ids
                  .map((id) => itemsById[id])
                  .filter((x): x is ProfileItem => Boolean(x));

                return (
                  <li key={sug.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${badge.badgeClass}`}>
                        {badge.label}
                      </span>

                      {sug.id === 'pending-review-queue' ? (
                        <button
                          type="button"
                          onClick={onJumpToPendingReview}
                          className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Review
                        </button>
                      ) : linkedItems[0] ? (
                        <button
                          type="button"
                          onClick={() => onEditItem(linkedItems[0])}
                          className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                      ) : null}
                    </div>

                    <p className="text-xs font-semibold text-[var(--text-main)]">
                      {sug.title}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      {sug.description}
                    </p>

                    {linkedItems.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {linkedItems.map((linked) => (
                          <button
                            key={linked.id}
                            type="button"
                            onClick={() => onInspectItem(linked)}
                            className="px-2 py-0.5 rounded-md text-[11px] bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] hover:border-blue-500/50 cursor-pointer"
                          >
                            {linked.name} ({formatCategoryLabel(linked.category)})
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
