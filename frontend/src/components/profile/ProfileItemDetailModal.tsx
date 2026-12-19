'use client';

import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { DocumentItem } from '@/types/document';
import type { ProfileItem } from '@/types/profile';
import {
  formatCategoryLabel,
  formatDateRangeLabel,
  formatRelativeDateLabel,
  formatStatusLabel,
} from '@/lib/profileHubHelpers';
import { ProfileSourceBadge } from '@/components/profile/ProfileSourceBadge';
import { Badge, Button, Drawer } from '@/components/ui';

interface ProfileItemDetailModalProps {
  item: ProfileItem | null;
  documentsById?: Record<number, DocumentItem>;
  onClose: () => void;
  onEdit: (item: ProfileItem) => void;
  onRequestDelete: (item: ProfileItem) => void;
  onInspectDocument?: (doc: DocumentItem) => void;
}

export function ProfileItemDetailModal({
  item,
  documentsById = {},
  onClose,
  onEdit,
  onRequestDelete,
  onInspectDocument,
}: ProfileItemDetailModalProps) {
  const dateRange = item ? formatDateRangeLabel(item) : '';
  const statusLabel = item ? formatStatusLabel(item.status) : '';

  return (
    <Drawer
      open={item !== null}
      onClose={onClose}
      side="right"
      widthClass="w-full max-w-[460px]"
      title={item?.name ?? 'Record details'}
      subtitle={item ? formatCategoryLabel(item.category) : undefined}
    >
      {item && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-5 text-[13px]">
            {/* Status & Attribute Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={item.is_confirmed ? 'success' : 'warning'} dot>
                {item.is_confirmed ? 'Confirmed' : 'Pending review (unconfirmed)'}
              </Badge>
              <Badge variant="neutral">{formatCategoryLabel(item.category)}</Badge>
              {item.is_current && <Badge variant="success">Current</Badge>}
              {statusLabel && <Badge variant="brand">{statusLabel}</Badge>}
              {item.level && (
                <Badge variant="brand" className="capitalize">
                  {item.level}
                </Badge>
              )}
            </div>

            {!item.is_confirmed && (
              <div className="rounded-[var(--radius-md)] border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3.5 py-2.5 text-[12px] text-[var(--status-warning-text)] leading-relaxed">
                This entry is awaiting your confirmation and is not treated as verified profile knowledge until approved.
              </div>
            )}

            {/* Structured Attributes */}
            {(item.role || item.organization || dateRange) && (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3.5 rounded-[var(--radius-md)] bg-[var(--bg-page)] border border-[var(--border-subtle)]">
                {item.organization && (
                  <div>
                    <dt className="text-[11px] text-[var(--text-muted)]">
                      {item.category === 'education' ? 'Institution / Issuer' : 'Organization'}
                    </dt>
                    <dd className="font-medium text-[var(--text-main)] mt-0.5">
                      {item.organization}
                    </dd>
                  </div>
                )}
                {item.role && (
                  <div>
                    <dt className="text-[11px] text-[var(--text-muted)]">
                      {item.category === 'education'
                        ? 'Qualification / Field'
                        : item.category === 'skill' || item.category === 'technology'
                          ? 'Related Focus / Context'
                          : 'Role'}
                    </dt>
                    <dd className="font-medium text-[var(--text-main)] mt-0.5">{item.role}</dd>
                  </div>
                )}
                {dateRange && (
                  <div className="sm:col-span-2">
                    <dt className="text-[11px] text-[var(--text-muted)]">
                      {item.category === 'goal' ? 'Target Timeframe' : 'Timeline & Duration'}
                    </dt>
                    <dd className="font-medium text-[var(--text-main)] mt-0.5">{dateRange}</dd>
                  </div>
                )}
              </dl>
            )}

            {/* Description */}
            {item.description && (
              <div className="space-y-1.5">
                <h3 className="text-[12px] font-semibold text-[var(--text-main)]">
                  Summary &amp; Context
                </h3>
                <p className="text-[13px] text-[var(--text-muted)] leading-relaxed whitespace-pre-wrap">
                  {item.description}
                </p>
              </div>
            )}

            {/* Highlights */}
            {item.highlights && item.highlights.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-[12px] font-semibold text-[var(--text-main)]">
                  {item.category === 'experience'
                    ? 'Responsibilities & Achievements'
                    : item.category === 'project'
                      ? 'Key Contributions'
                      : item.category === 'goal'
                        ? 'Milestones'
                        : 'Highlights & Contexts'}
                </h3>
                <ul className="space-y-1.5 list-disc pl-4 text-[13px] text-[var(--text-muted)]">
                  {item.highlights.map((entry) => (
                    <li key={entry} className="leading-relaxed text-[var(--text-main)]">
                      {entry}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Tools & Stack */}
            {item.tools_used && item.tools_used.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-[12px] font-semibold text-[var(--text-main)]">
                  Technologies &amp; Tools
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {item.tools_used.map((tool) => (
                    <Badge key={tool} variant="neutral">
                      {tool}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Source Provenance */}
            <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]">
              <ProfileSourceBadge
                item={item}
                documentsById={documentsById}
                onInspectDocument={onInspectDocument}
              />
              <span>Last updated {formatRelativeDateLabel(item.updated_at || item.created_at)}</span>
            </div>
          </div>

          {/* Sticky Drawer Footer */}
          <div className="shrink-0 px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 flex items-center justify-between gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onRequestDelete(item)}
              className="text-[var(--status-danger-text)]"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Delete</span>
            </Button>

            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={onClose}>
                Close
              </Button>
              <Button variant="primary" size="sm" onClick={() => onEdit(item)}>
                <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Edit entry</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
}
