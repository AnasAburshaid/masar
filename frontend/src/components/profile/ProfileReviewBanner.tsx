'use client';

import React from 'react';
import type { ProfileItem } from '@/types/profile';

interface ProfileReviewBannerProps {
  items: ProfileItem[];
  actionInProgressId: number | null;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onEdit: (item: ProfileItem) => void;
  onDismiss: (item: ProfileItem) => void;
  onConfirm: (item: ProfileItem) => void;
}

export function ProfileReviewBanner({
  items,
  actionInProgressId,
  isExpanded,
  onToggleExpand,
  onEdit,
  onDismiss,
  onConfirm,
}: ProfileReviewBannerProps) {
  if (items.length === 0) return null;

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
            Approve items to include them permanently in your Knowledge Profile and AI Mentor context.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleExpand}
          className="self-start sm:self-auto px-3 py-1.5 rounded-lg text-xs font-medium border border-amber-300/80 dark:border-amber-700/60 bg-[var(--bg-surface)] text-amber-900 dark:text-amber-200 hover:bg-amber-100/60 dark:hover:bg-amber-900/30 transition-colors cursor-pointer"
        >
          {isExpanded ? 'Collapse review queue' : `Review ${items.length} items`}
        </button>
      </div>

      {isExpanded && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-xl bg-[var(--bg-surface)] border border-amber-200/80 dark:border-amber-900/50 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-sm text-[var(--text-main)]">
                    {item.name}
                  </span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)] capitalize shrink-0">
                    {item.category}
                  </span>
                </div>

                {item.duration && (
                  <p className="text-xs text-[var(--text-muted)]">
                    Duration: {item.duration}
                  </p>
                )}

                {item.description && (
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    {item.description}
                  </p>
                )}

                {item.tools_used && item.tools_used.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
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
                  disabled={actionInProgressId === item.id}
                  className="px-2.5 py-1 text-xs font-medium rounded-lg text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onClick={() => onConfirm(item)}
                  disabled={actionInProgressId === item.id}
                  className="px-3 py-1 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  Confirm
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
