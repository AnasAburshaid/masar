'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type { DocumentItem } from '@/types/document';
import type { ProfileCategory, ProfileItem } from '@/types/profile';
import {
  canonicalProfileKey,
  formatCategoryLabel,
  formatDateRangeLabel,
  formatStatusLabel,
} from '@/lib/profileHubHelpers';
import { ProfileSourceBadge } from '@/components/profile/ProfileSourceBadge';
import { Badge, Button, Card } from '@/components/ui';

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
      aria-label="Pending extracted profile items"
      className="rounded-[var(--radius-lg)] bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] px-5 py-4 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <AlertTriangle
            className="w-4 h-4 text-[var(--status-warning-text)] mt-0.5 sm:mt-0 shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[14px] font-semibold text-[var(--text-main)]">
                {items.length} unconfirmed {items.length === 1 ? 'suggestion' : 'suggestions'} awaiting review
              </h2>
              <Badge variant="warning">Not yet verified</Badge>
            </div>
            {isExpanded && (
              <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                Confirm accurate records to include them in AI Mentor grounding, or edit/dismiss duplicates.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          {isExpanded && visibleItems.length > 1 && onConfirmAllVisible && (
            <Button
              variant="primary"
              size="sm"
              disabled={isBatchConfirming}
              onClick={() => onConfirmAllVisible(visibleItems)}
            >
              <Check className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              <span>
                {isBatchConfirming
                  ? 'Confirming...'
                  : `Confirm visible (${visibleItems.length})`}
              </span>
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={onToggleExpand}>
            <span>{isExpanded ? 'Hide queue' : 'Review queue'}</span>
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      {isExpanded && (
        <div className="space-y-4 pt-1">
          {/* Category & Source Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-2.5 py-1 rounded-[var(--radius-sm)] text-[12px] font-medium transition-colors cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-[var(--brand-accent)] text-[var(--brand-on-accent)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-main)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
              }`}
            >
              All ({items.length})
            </button>

            {categoryCounts.map(([cat, count]) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-[var(--radius-sm)] text-[12px] font-medium transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[var(--brand-accent)] text-[var(--brand-on-accent)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-main)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                {formatCategoryLabel(cat)} ({count})
              </button>
            ))}

            {sourceDocFilterId !== null && onClearSourceDocFilter && (
              <button
                type="button"
                onClick={onClearSourceDocFilter}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-sm)] text-[12px] font-medium bg-[var(--bg-surface)] border border-[var(--brand-border)] text-[var(--brand-text)] hover:bg-[var(--brand-soft)] cursor-pointer"
              >
                <span>Source: {activeDoc?.filename || `Doc #${sourceDocFilterId}`}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>

          {visibleItems.length === 0 ? (
            <Card variant="default" padding="sm" className="text-[13px] text-[var(--text-muted)]">
              No pending suggestions match the active category or document filter.
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleItems.map((item) => {
                const dateRange = formatDateRangeLabel(item);
                const statusLabel = formatStatusLabel(item.status);
                const hasPossibleMatch = confirmedKeySet.has(canonicalProfileKey(item.name));

                return (
                  <Card
                    key={item.id}
                    variant="default"
                    padding="md"
                    className="flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-[14px] text-[var(--text-main)]">
                          {item.name}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {item.level && (
                            <Badge variant="brand" className="capitalize">
                              {item.level}
                            </Badge>
                          )}
                          <Badge variant="neutral">{formatCategoryLabel(item.category)}</Badge>
                        </div>
                      </div>

                      {hasPossibleMatch && (
                        <p className="text-[12px] font-medium text-[var(--status-warning-text)] bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] rounded-[var(--radius-sm)] px-2.5 py-1.5">
                          Similar entry already exists in your confirmed profile.
                        </p>
                      )}

                      {(item.organization || item.role || dateRange || statusLabel) && (
                        <p className="text-[12px] text-[var(--text-muted)]">
                          {[item.organization, item.role, dateRange, statusLabel]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}

                      {item.description && (
                        <p className="text-[13px] text-[var(--text-muted)] leading-relaxed line-clamp-3">
                          {item.description}
                        </p>
                      )}

                      {item.tools_used && item.tools_used.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.tools_used.slice(0, 6).map((tool) => (
                            <Badge key={tool} variant="neutral">
                              {tool}
                            </Badge>
                          ))}
                        </div>
                      )}

                      <ProfileSourceBadge
                        item={item}
                        documentsById={documentsById}
                        onInspectDocument={onInspectDocument}
                      />
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-2.5 border-t border-[var(--border-subtle)]">
                      <Button variant="ghost" size="sm" onClick={() => onEdit(item)}>
                        <Pencil className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={actionInProgressId === item.id || isBatchConfirming}
                        onClick={() => onDismiss(item)}
                        className="text-[var(--status-danger-text)]"
                      >
                        <Trash2 className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                        <span>Dismiss</span>
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={actionInProgressId === item.id || isBatchConfirming}
                        onClick={() => onConfirm(item)}
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                        <span>Confirm</span>
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
