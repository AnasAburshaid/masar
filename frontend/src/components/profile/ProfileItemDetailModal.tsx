'use client';

import React from 'react';
import type { DocumentItem } from '@/types/document';
import type { ProfileItem } from '@/types/profile';
import {
  formatCategoryLabel,
  formatDateRangeLabel,
  formatRelativeDateLabel,
  formatStatusLabel,
} from '@/lib/profileHubHelpers';
import { ProfileSourceBadge } from '@/components/profile/ProfileSourceBadge';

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
  if (!item) return null;

  const dateRange = formatDateRangeLabel(item);
  const statusLabel = formatStatusLabel(item.status);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg max-h-[86dvh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden">
        <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                {formatCategoryLabel(item.category)}
              </span>
              {item.is_current && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  Current
                </span>
              )}
              {statusLabel && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-300">
                  {statusLabel}
                </span>
              )}
              {item.level && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-300 capitalize">
                  {item.level}
                </span>
              )}
            </div>
            <h3 className="text-base font-semibold text-[var(--text-main)] break-words">
              {item.name}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            title="Close"
            aria-label="Close detail dialog"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[var(--text-main)] transition-colors cursor-pointer shrink-0"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-4 text-xs">
          {(item.role || item.organization || dateRange) && (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)]">
              {item.organization && (
                <div>
                  <dt className="text-[11px] text-[var(--text-muted)]">
                    {item.category === 'education' ? 'Institution / Issuer' : 'Organization'}
                  </dt>
                  <dd className="font-medium text-[var(--text-main)] mt-0.5">{item.organization}</dd>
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

          {item.description && (
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold text-[var(--text-main)]">Summary &amp; Context</h4>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed whitespace-pre-wrap">
                {item.description}
              </p>
            </div>
          )}

          {item.highlights && item.highlights.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[var(--text-main)]">
                {item.category === 'experience'
                  ? 'Responsibilities & Achievements'
                  : item.category === 'project'
                    ? 'Key Contributions'
                    : item.category === 'goal'
                      ? 'Milestones'
                      : 'Highlights & Contexts'}
              </h4>
              <ul className="space-y-1.5 list-disc pl-4 text-[var(--text-muted)]">
                {item.highlights.map((entry) => (
                  <li key={entry} className="leading-relaxed">
                    {entry}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {item.tools_used && item.tools_used.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[var(--text-main)]">
                Technologies &amp; Tools
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {item.tools_used.map((tool) => (
                  <span
                    key={tool}
                    className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-main)] border border-[var(--border-subtle)]"
                  >
                    {tool}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
            <ProfileSourceBadge
              item={item}
              documentsById={documentsById}
              onInspectDocument={onInspectDocument}
            />
            <span>Last updated {formatRelativeDateLabel(item.updated_at || item.created_at)}</span>
          </div>
        </div>

        <div className="shrink-0 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onRequestDelete(item)}
            className="px-3 py-2 text-xs font-medium rounded-xl text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
          >
            Delete
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => onEdit(item)}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 cursor-pointer"
            >
              Edit entry
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
