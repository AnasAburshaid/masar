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
      return 'Document Upload';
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

function getKindBadge(kind: ProfileMaintenanceSuggestion['kind']): {
  label: string;
  badgeClass: string;
} {
  switch (kind) {
    case 'conflict':
      return {
        label: 'Conflict',
        badgeClass:
          'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25',
      };
    case 'duplicate':
      return {
        label: 'Possible Duplicate',
        badgeClass:
          'bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/25',
      };
    case 'needs_update':
      return {
        label: 'Review Needed',
        badgeClass:
          'bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/20',
      };
    case 'missing_details':
    default:
      return {
        label: 'Missing Details',
        badgeClass:
          'bg-[var(--bg-subtle)] text-[var(--text-muted)] border border-[var(--border-subtle)]',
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
      {/* Timeline Balance Strip */}
      {timeline && (
        <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Current / Active</p>
            <p className="text-xl font-bold tabular-nums text-[var(--text-main)] mt-1">
              {timeline.current_count}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Historical / Past</p>
            <p className="text-xl font-bold tabular-nums text-[var(--text-main)] mt-1">
              {timeline.historical_count}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Confirmed Entries</p>
            <p className="text-xl font-bold tabular-nums text-teal-700 dark:text-teal-300 mt-1">
              {timeline.confirmed_count}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Pending Review</p>
            <p className="text-xl font-bold tabular-nums text-amber-700 dark:text-amber-300 mt-1">
              {timeline.pending_count}
            </p>
          </div>
        </section>
      )}

      {/* Profile Quality & Maintenance Checks */}
      <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-subtle)]">
          <h2 className="text-base font-semibold text-[var(--text-main)]">
            Quality &amp; Maintenance Suggestions ({suggestions.length})
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Review potential duplicates, missing details, or differing facts across sources. Confirmed profile entries are never modified automatically.
          </p>
        </div>

        {suggestions.length === 0 ? (
          <div className="p-6 text-xs text-[var(--text-muted)]">
            No duplicates, conflicts, or missing-detail warnings detected in your profile.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {suggestions.map((sug) => {
              const badge = getKindBadge(sug.kind);
              const linkedItems = sug.item_ids
                .map((id) => itemsById[id])
                .filter((x): x is ProfileItem => Boolean(x));

              return (
                <div
                  key={sug.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${badge.badgeClass}`}>
                        {badge.label}
                      </span>
                      <h3 className="text-sm font-semibold text-[var(--text-main)]">
                        {sug.title}
                      </h3>
                    </div>

                    <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-[75ch]">
                      {sug.description}
                    </p>

                    {linkedItems.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {linkedItems.map((linked) => (
                          <button
                            key={linked.id}
                            type="button"
                            onClick={() => onInspectItem(linked)}
                            className="px-2 py-0.5 rounded-md text-[11px] bg-[var(--bg-subtle)] text-[var(--text-main)] hover:text-teal-700 dark:hover:text-teal-300 border border-[var(--border-subtle)] cursor-pointer"
                          >
                            {linked.name} ({formatCategoryLabel(linked.category)}
                            {!linked.is_confirmed ? ' · Pending' : ''})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {sug.id === 'pending-review-queue' ? (
                      <button
                        type="button"
                        onClick={onJumpToPendingReview}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--border-subtle)] text-teal-700 dark:text-teal-300 hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        Review queue
                      </button>
                    ) : linkedItems[0] ? (
                      <button
                        type="button"
                        onClick={() => onEditItem(linkedItems[0])}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        Edit entry
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Activity Timeline */}
      <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-main)]">
              Profile Activity History ({filteredActivities.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Chronological record of document uploads, extractions, confirmations, goal updates, and key profile edits.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All'],
                ['documents', 'Documents'],
                ['confirmations', 'Confirmations'],
                ['items', 'Profile edits'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setActivityFilter(val)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                  activityFilter === val
                    ? 'bg-teal-600 text-white border-teal-600 dark:bg-teal-500 dark:text-slate-950 dark:border-teal-500'
                    : 'bg-[var(--bg-page)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:text-[var(--text-main)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredActivities.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            No activity matches the selected filter yet.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {filteredActivities.map((act, index) => {
              const linked = act.item_id ? itemsById[act.item_id] : undefined;
              return (
                <li
                  key={act.id ? `act-${act.id}` : `synth-${act.event_type}-${index}`}
                  className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                        {formatEventLabel(act.event_type)}
                      </span>
                      <span className="text-xs font-medium text-[var(--text-main)]">
                        {act.description}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {formatRelativeDateLabel(act.created_at)}
                    </p>
                  </div>

                  {linked && (
                    <button
                      type="button"
                      onClick={() => onInspectItem(linked)}
                      className="self-start sm:self-auto text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline shrink-0 cursor-pointer"
                    >
                      Inspect
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
