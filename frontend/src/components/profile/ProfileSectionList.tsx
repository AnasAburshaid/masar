'use client';

import React from 'react';
import type { ProfileCategory, ProfileItem } from '@/types/profile';
import {
  formatCategoryLabel,
  formatRelativeDateLabel,
  type ProfileHubSectionDef,
} from '@/lib/profileHubHelpers';

interface ProfileSectionListProps {
  section: ProfileHubSectionDef;
  items: ProfileItem[];
  actionInProgressId: number | null;
  onAddItem: (category: ProfileCategory) => void;
  onEditItem: (item: ProfileItem) => void;
  onDeleteItem: (item: ProfileItem) => void;
}

export function ProfileSectionList({
  section,
  items,
  actionInProgressId,
  onAddItem,
  onEditItem,
  onDeleteItem,
}: ProfileSectionListProps) {
  return (
    <section className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
      <div className="px-6 py-5 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-main)]">
            {section.label} ({items.length})
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {section.description}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onAddItem(section.defaultAddCategory)}
          className="self-start sm:self-auto px-3.5 py-2 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 transition-colors cursor-pointer shrink-0"
        >
          Add to {section.shortLabel}
        </button>
      </div>

      {items.length === 0 ? (
        <div className="p-10 text-center space-y-3">
          <p className="text-sm font-medium text-[var(--text-main)]">
            No items in {section.label} yet.
          </p>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
            Add an entry manually or extract items from a document to build this section.
          </p>
          <button
            type="button"
            onClick={() => onAddItem(section.defaultAddCategory)}
            className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            Add {formatCategoryLabel(section.defaultAddCategory)}
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)]">
          {items.map((item) => (
            <article
              key={item.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-[var(--bg-subtle)]/35 transition-colors"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text-main)]">
                    {item.name}
                  </h3>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                    {formatCategoryLabel(item.category)}
                  </span>
                  {item.level && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-300 capitalize">
                      {item.level}
                    </span>
                  )}
                </div>

                {item.duration && (
                  <p className="text-xs text-[var(--text-muted)]">
                    Duration:{' '}
                    <span className="font-medium text-[var(--text-main)]">
                      {item.duration}
                    </span>
                  </p>
                )}

                {item.description && (
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-[75ch]">
                    {item.description}
                  </p>
                )}

                {item.tools_used && item.tools_used.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {item.tools_used.map((tool) => (
                      <span
                        key={tool}
                        className="px-2 py-0.5 rounded-md text-[11px] bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)]"
                      >
                        {tool}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[var(--text-muted)]">
                  <span>
                    Source: <span className="capitalize">{item.source_type}</span>
                  </span>
                  <span>
                    Updated {formatRelativeDateLabel(item.updated_at || item.created_at)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onEditItem(item)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteItem(item)}
                  disabled={actionInProgressId === item.id}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
