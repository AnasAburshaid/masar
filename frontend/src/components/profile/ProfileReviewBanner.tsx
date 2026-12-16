'use client';

import React, { useMemo, useState } from 'react';
import type { DocumentItem } from '@/types/document';
import type { ProfileCategory, ProfileItem } from '@/types/profile';
import {
  canonicalProfileKey,
  formatCategoryLabel,
  formatDateRangeLabel,
  formatStatusLabel,
} from '@/lib/profileHubHelpers';
import { ProfileSourceBadge } from '@/components/profile/ProfileSourceBadge';

interface ProfileReviewBannerProps {
  items: ProfileItem[];
  confirmedItems?: ProfileItem[];
  documentsById?: Record<number, DocumentItem>;
  sourceDocFilterId?: number | null;
  actionInProgressId: number | null;
  isBatchConfirming?: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onClearSourceDocFilter?: () => void;
  onInspectDocument?: (doc: DocumentItem) => void;
  onEdit: (item: ProfileItem) => void;
  onDismiss: (item: ProfileItem) => void;
  onConfirm: (item: ProfileItem) => void;
  onConfirmAllVisible?: (itemsToConfirm: ProfileItem[]) => void;
}

export function ProfileReviewBanner({
  items,
  confirmedItems = [],
  documentsById = {},
  sourceDocFilterId = null,
  actionInProgressId,
  isBatchConfirming = false,
  isExpanded,
  onToggleExpand,
  onClearSourceDocFilter,
  onInspectDocument,
  onEdit,
  onDismiss,
  onConfirm,
  onConfirmAllVisible,
}: ProfileReviewBannerProps) {
  const [categoryFilter, setCategoryFilter] = useState<ProfileCategory | 'all'>('all');

  const confirmedKeySet = useMemo(
    () => new Set(confirmedItems.map((c) => canonicalProfileKey(c.name))),
    [confirmedItems]
  );

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<ProfileCategory, number>> = {};
    for (const item of items) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return Object.entries(counts) as [ProfileCategory, number][];
  }, [items]);

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (
        sourceDocFilterId !== null &&
        (item.source_type !== 'document' || item.source_id !== sourceDocFilterId)
      ) {
        return false;
      }
      return true;
    });
  }, [items, categoryFilter, sourceDocFilterId]);

  if (items.length === 0) return null;

  const activeDoc = sourceDocFilterId ? documentsById[sourceDocFilterId] : undefined;

  return (
    <section
      id="profile-pending-review"
      className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/50 p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-amber-950 dark:text-amber-200">
            Extracted Items Awaiting Confirmation ({items.length})
          </h2>
          <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-0.5">
            Review extracted items by category, edit any incomplete fields, and confirm what joins your Knowledge Profile.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {isExpanded && visibleItems.length > 1 && onConfirmAllVisible && (
            <button
              type="button"
              onClick={() => onConfirmAllVisible(visibleItems)}
              disabled={isBatchConfirming}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isBatchConfirming
                ? 'Confirming...'
                : `Confirm visible (${visibleItems.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleExpand}
            className="px-3 py-1.5 rounded-lg text-xs font-medium border border-amber-300/80 dark:border-amber-700/60 bg-[var(--bg-surface)] text-amber-900 dark:text-amber-200 hover:bg-amber-100/60 dark:hover:bg-amber-900/30 transition-colors cursor-pointer"
          >
            {isExpanded ? 'Collapse review queue' : `Review ${items.length} items`}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="space-y-4">
          {/* Category & Source Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-amber-900 text-white border-amber-900 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                  : 'bg-[var(--bg-surface)] text-[var(--text-main)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
              }`}
            >
              All ({items.length})
            </button>

            {categoryCounts.map(([cat, count]) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-amber-900 text-white border-amber-900 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                    : 'bg-[var(--bg-surface)] text-[var(--text-main)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                {formatCategoryLabel(cat)} ({count})
              </button>
            ))}

            {sourceDocFilterId !== null && onClearSourceDocFilter && (
              <button
                type="button"
                onClick={onClearSourceDocFilter}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--bg-surface)] border border-teal-500/40 text-teal-700 dark:text-teal-300 hover:bg-teal-500/10 cursor-pointer"
              >
                Filtered to: {activeDoc?.filename || `Document #${sourceDocFilterId}`} ×
              </button>
            )}
          </div>

          {visibleItems.length === 0 ? (
            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-amber-200/70 dark:border-amber-900/50 text-xs text-[var(--text-muted)]">
              No pending items match the active category/document filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleItems.map((item) => {
                const dateRange = formatDateRangeLabel(item);
                const statusLabel = formatStatusLabel(item.status);
                const hasPossibleMatch = confirmedKeySet.has(canonicalProfileKey(item.name));

                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-[var(--bg-surface)] border border-amber-200/80 dark:border-amber-900/50 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-sm text-[var(--text-main)]">
                          {item.name}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.level && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-300 capitalize">
                              {item.level}
                            </span>
                          )}
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                            {formatCategoryLabel(item.category)}
                          </span>
                        </div>
                      </div>

                      {hasPossibleMatch && (
                        <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2 py-1">
                          Similar entry already exists in your confirmed profile. Edit or dismiss to avoid duplication.
                        </p>
                      )}

                      {(item.organization || item.role || dateRange || statusLabel) && (
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-muted)]">
                          {item.organization && (
                            <span className="font-medium text-[var(--text-main)]">
                              {item.organization}
                            </span>
                          )}
                          {item.role && <span>{item.role}</span>}
                          {dateRange && <span>{dateRange}</span>}
                          {statusLabel && (
                            <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)]">
                              {statusLabel}
                            </span>
                          )}
                        </div>
                      )}

                      {item.description && (
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                          {item.description}
                        </p>
                      )}

                      {item.highlights && item.highlights.length > 0 && (
                        <ul className="list-disc pl-4 space-y-0.5 text-xs text-[var(--text-muted)]">
                          {item.highlights.slice(0, 3).map((hl) => (
                            <li key={hl}>{hl}</li>
                          ))}
                        </ul>
                      )}

                      {item.tools_used && item.tools_used.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {item.tools_used.map((tool) => (
                            <span
                              key={tool}
                              className="px-2 py-0.5 rounded-md text-[11px] bg-[var(--bg-subtle)] text-[var(--text-main)]"
                            >
                              {tool}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="pt-0.5">
                        <ProfileSourceBadge
                          item={item}
                          documentsById={documentsById}
                          onInspectDocument={onInspectDocument}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => onEdit(item)}
                        className="px-2.5 py-1 text-xs font-medium rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDismiss(item)}
                        disabled={actionInProgressId === item.id || isBatchConfirming}
                        className="px-2.5 py-1 text-xs font-medium rounded-lg text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={() => onConfirm(item)}
                        disabled={actionInProgressId === item.id || isBatchConfirming}
                        className="px-3 py-1 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
