'use client';

import React, { useMemo, useState } from 'react';
import type {
  ProfileActivityItem,
  ProfileItem,
  ProfileMaintenanceSuggestion,
  ProfileTimelineSummary,
} from '@/types/profile';
import { formatCategoryLabel, formatRelativeDateLabel } from '@/lib/profileHubHelpers';
import {
  Badge,
  type BadgeVariant,
  Button,
  Card,
  Tabs,
  type TabItem,
} from '@/components/ui';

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
      return 'bg-[var(--status-danger-dot)]';
    case 'document_uploaded':
    case 'document_extracted':
      return 'bg-[var(--status-info-dot)]';
    case 'item_confirmed':
      return 'bg-[var(--status-success-dot)]';
    default:
      return 'bg-[var(--brand-highlight)]';
  }
}

function getKindBadge(kind: ProfileMaintenanceSuggestion['kind']): {
  label: string;
  variant: BadgeVariant;
} {
  switch (kind) {
    case 'conflict':
      return { label: 'Conflict', variant: 'danger' };
    case 'duplicate':
      return { label: 'Duplicate', variant: 'warning' };
    case 'needs_update':
      return { label: 'Review', variant: 'info' };
    case 'missing_details':
    default:
      return { label: 'Missing detail', variant: 'neutral' };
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

  const filterTabs: TabItem<ActivityFilter>[] = [
    { id: 'all', label: 'All' },
    { id: 'documents', label: 'Docs' },
    { id: 'confirmations', label: 'Approved' },
    { id: 'items', label: 'Edits' },
  ];

  return (
    <div className="space-y-6">
      {/* Compact Inline Timeline Bar */}
      {timeline && (
        <Card
          variant="default"
          padding="none"
          className="px-5 py-4 grid grid-cols-2 sm:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]"
        >
          <div className="pt-1 sm:pt-0">
            <p className="text-[12px] text-[var(--text-muted)]">Current / Active</p>
            <p className="text-[20px] font-semibold font-mono tabular-nums text-[var(--text-main)] mt-0.5">
              {timeline.current_count}
            </p>
          </div>
          <div className="pt-2 sm:pt-0 sm:pl-4">
            <p className="text-[12px] text-[var(--text-muted)]">Historical / Past</p>
            <p className="text-[20px] font-semibold font-mono tabular-nums text-[var(--text-main)] mt-0.5">
              {timeline.historical_count}
            </p>
          </div>
          <div className="pt-2 sm:pt-0 sm:pl-4">
            <p className="text-[12px] text-[var(--text-muted)]">Confirmed</p>
            <p className="text-[20px] font-semibold font-mono tabular-nums text-[var(--brand-text)] mt-0.5">
              {timeline.confirmed_count}
            </p>
          </div>
          <div className="pt-2 sm:pt-0 sm:pl-4">
            <p className="text-[12px] text-[var(--text-muted)]">Pending review</p>
            <p className="text-[20px] font-semibold font-mono tabular-nums text-[var(--status-warning-text)] mt-0.5">
              {timeline.pending_count}
            </p>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Activity Timeline */}
        <Card variant="default" padding="none" className="lg:col-span-7 overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[14px] font-semibold text-[var(--text-main)]">
                Activity Timeline ({filteredActivities.length})
              </h2>
              <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                Document uploads, extractions, confirmations, and updates
              </p>
            </div>

            <Tabs
              variant="segmented"
              ariaLabel="Filter activity events"
              items={filterTabs}
              value={activityFilter}
              onChange={setActivityFilter}
            />
          </div>

          {filteredActivities.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[var(--text-muted)]">
              No events match the selected filter yet.
            </div>
          ) : (
            <div className="p-5">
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
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                            <span className="font-semibold text-[var(--text-main)]">
                              {formatEventLabel(act.event_type)}
                            </span>
                            <span className="font-mono">
                              {formatRelativeDateLabel(act.created_at)}
                            </span>
                          </div>
                          <p className="text-[13px] text-[var(--text-main)] leading-relaxed">
                            {act.description}
                          </p>
                        </div>

                        {linked && (
                          <Button variant="ghost" size="sm" onClick={() => onInspectItem(linked)}>
                            View
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </Card>

        {/* Quality & Maintenance Audit */}
        <Card variant="default" padding="none" className="lg:col-span-5 overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)]">
            <h2 className="text-[14px] font-semibold text-[var(--text-main)]">
              Quality Audit ({suggestions.length})
            </h2>
            <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
              Duplicates, conflicts, and gaps — confirmed data is never auto-overwritten
            </p>
          </div>

          {suggestions.length === 0 ? (
            <div className="p-6 text-[13px] text-[var(--text-muted)]">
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
                      <Badge variant={badge.variant} dot>
                        {badge.label}
                      </Badge>

                      {sug.id === 'pending-review-queue' ? (
                        <Button variant="ghost" size="sm" onClick={onJumpToPendingReview}>
                          Review
                        </Button>
                      ) : linkedItems[0] ? (
                        <Button variant="ghost" size="sm" onClick={() => onEditItem(linkedItems[0])}>
                          Edit
                        </Button>
                      ) : null}
                    </div>

                    <p className="text-[13px] font-semibold text-[var(--text-main)]">{sug.title}</p>
                    <p className="text-[12px] text-[var(--text-muted)] leading-relaxed">
                      {sug.description}
                    </p>

                    {linkedItems.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {linkedItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onInspectItem(item)}
                            className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] hover:border-[var(--brand-border)] cursor-pointer"
                          >
                            <span>{item.name}</span>
                            <span className="text-[var(--text-muted)]">
                              · {formatCategoryLabel(item.category)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
