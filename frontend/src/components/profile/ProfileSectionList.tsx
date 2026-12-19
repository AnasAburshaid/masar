'use client';

import React, { useMemo, useState } from 'react';
import type { DocumentItem } from '@/types/document';
import type { ProfileCategory, ProfileItem, SkillLevel } from '@/types/profile';
import {
  filterAndSortProfileItems,
  formatCategoryLabel,
  formatDateRangeLabel,
  formatRelativeDateLabel,
  formatStatusLabel,
  isProfileItemCurrent,
  type ProfileHubSectionDef,
  type ProfileSortMode,
  type ProfileTimelineFilter,
} from '@/lib/profileHubHelpers';
import { ProfileSourceBadge } from '@/components/profile/ProfileSourceBadge';

interface ProfileSectionListProps {
  section: ProfileHubSectionDef;
  items: ProfileItem[];
  documentsById?: Record<number, DocumentItem>;
  actionInProgressId: number | null;
  onAddItem: (category: ProfileCategory) => void;
  onInspectItem: (item: ProfileItem) => void;
  onInspectDocument?: (doc: DocumentItem) => void;
  onEditItem: (item: ProfileItem) => void;
  onDeleteItem: (item: ProfileItem) => void;
}

const LEVEL_SEGMENTS: Record<SkillLevel, number> = {
  beginner: 1,
  intermediate: 2,
  advanced: 3,
  expert: 4,
};

function SkillLevelMeter({ level }: { level?: SkillLevel | null }) {
  if (!level) return null;
  const activeCount = LEVEL_SEGMENTS[level] || 0;
  return (
    <div className="inline-flex items-center gap-2">
      <div className="inline-flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={`h-1.5 w-3 rounded-xs ${
              step <= activeCount
                ? 'bg-[var(--brand-highlight)]'
                : 'bg-[var(--bg-subtle)]'
            }`}
          />
        ))}
      </div>
      <span className="text-[11px] font-medium capitalize text-[var(--brand-text)]">
        {level}
      </span>
    </div>
  );
}

export function ProfileSectionList({
  section,
  items,
  documentsById = {},
  actionInProgressId,
  onAddItem,
  onInspectItem,
  onInspectDocument,
  onEditItem,
  onDeleteItem,
}: ProfileSectionListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<SkillLevel | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<ProfileCategory | 'all'>('all');
  const [timelineFilter, setTimelineFilter] = useState<ProfileTimelineFilter>('all');
  const [sortBy, setSortBy] = useState<ProfileSortMode>('recent');

  const isSkillsSection = section.id === 'skills';
  const showsLevelFilter = section.id === 'skills' || section.id === 'languages';
  const showsCurrentToggle = [
    'skills',
    'experience',
    'projects',
    'education',
    'goals',
  ].includes(section.id);

  const visibleItems = useMemo(
    () =>
      filterAndSortProfileItems(items, {
        query: searchQuery,
        level: showsLevelFilter ? levelFilter : 'all',
        categoryFilter: isSkillsSection ? categoryFilter : 'all',
        timeline: showsCurrentToggle ? timelineFilter : 'all',
        sortBy,
      }),
    [
      items,
      searchQuery,
      showsLevelFilter,
      levelFilter,
      isSkillsSection,
      categoryFilter,
      showsCurrentToggle,
      timelineFilter,
      sortBy,
    ]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    levelFilter !== 'all' ||
    categoryFilter !== 'all' ||
    timelineFilter !== 'all';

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
          className="self-start sm:self-auto px-3.5 py-2 text-xs font-semibold rounded-xl bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] transition-colors cursor-pointer shrink-0"
        >
          Add {formatCategoryLabel(section.defaultAddCategory)}
        </button>
      </div>

      {/* Discovery Bar: Search, Filters & Sorting */}
      {items.length > 0 && (
        <div className="px-6 py-3.5 bg-[var(--bg-page)] border-b border-[var(--border-subtle)] flex flex-wrap items-center gap-2.5">
          <div className="flex-1 min-w-[200px] relative">
            <svg
              className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${section.shortLabel.toLowerCase()}...`}
              aria-label={`Search ${section.label}`}
              className="w-full text-xs pl-8 pr-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[var(--brand-accent)]"
            />
          </div>

          {isSkillsSection && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as ProfileCategory | 'all')}
              aria-label="Filter skill type"
              className="text-xs px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[var(--brand-accent)]"
            >
              <option value="all">All types</option>
              <option value="skill">Skills only</option>
              <option value="technology">Technologies only</option>
            </select>
          )}

          {showsLevelFilter && (
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value as SkillLevel | 'all')}
              aria-label="Filter proficiency level"
              className="text-xs px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[var(--brand-accent)]"
            >
              <option value="all">All levels</option>
              <option value="expert">Expert</option>
              <option value="advanced">Advanced</option>
              <option value="intermediate">Intermediate</option>
              <option value="beginner">Beginner</option>
            </select>
          )}

          {showsCurrentToggle && (
            <select
              value={timelineFilter}
              onChange={(e) => setTimelineFilter(e.target.value as ProfileTimelineFilter)}
              aria-label="Filter timeline status"
              className="text-xs px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[var(--brand-accent)]"
            >
              <option value="all">All timelines</option>
              <option value="current">Current / Active</option>
              <option value="historical">Historical / Past</option>
            </select>
          )}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ProfileSortMode)}
            aria-label="Sort items"
            className="text-xs px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[var(--brand-accent)]"
          >
            <option value="recent">Recently updated</option>
            <option value="name_asc">Name A-Z</option>
            {showsLevelFilter && <option value="proficiency">Highest proficiency</option>}
            {showsCurrentToggle && <option value="current_first">Current / Active first</option>}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setLevelFilter('all');
                setCategoryFilter('all');
                setTimelineFilter('all');
              }}
              className="text-xs font-medium text-[var(--brand-text)] hover:underline px-1 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      )}

      {items.length === 0 ? (
        <div className="p-10 text-center space-y-3">
          <p className="text-sm font-medium text-[var(--text-main)]">
            No items in {section.label} yet.
          </p>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
            Add an entry manually or extract structured items from a document.
          </p>
          <button
            type="button"
            onClick={() => onAddItem(section.defaultAddCategory)}
            className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            Add {formatCategoryLabel(section.defaultAddCategory)}
          </button>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="p-10 text-center space-y-2.5">
          <p className="text-sm font-medium text-[var(--text-main)]">
            No matching entries found.
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Try adjusting your search query or filters.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)]">
          {visibleItems.map((item) => {
            const dateRange = formatDateRangeLabel(item);
            const statusLabel = formatStatusLabel(item.status);
            return (
              <article
                key={item.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-[var(--bg-subtle)]/35 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  {/* Category-tailored primary header row */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectItem(item)}
                      className="text-sm font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] text-left cursor-pointer"
                    >
                      {item.name}
                    </button>

                    {isSkillsSection && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                        {formatCategoryLabel(item.category)}
                      </span>
                    )}

                    {item.is_current && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        Current
                      </span>
                    )}

                    {!item.is_current &&
                      !isProfileItemCurrent(item) &&
                      ['experience', 'project', 'education', 'goal'].includes(item.category) && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                          Historical
                        </span>
                      )}

                    {statusLabel && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--brand-soft)] text-[var(--brand-text)]">
                        {statusLabel}
                      </span>
                    )}

                    <SkillLevelMeter level={item.level} />
                  </div>

                  {/* Secondary contextual subtitle per category */}
                  {(item.organization || item.role || dateRange) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                      {item.organization && (
                        <span className="font-medium text-[var(--text-main)]">
                          {item.organization}
                        </span>
                      )}
                      {item.role && <span>{item.role}</span>}
                      {dateRange && <span>{dateRange}</span>}
                    </div>
                  )}

                  {item.description && (
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-[75ch]">
                      {item.description}
                    </p>
                  )}

                  {item.highlights && item.highlights.length > 0 && (
                    <ul className="space-y-1 list-disc pl-4 text-xs text-[var(--text-muted)] max-w-[75ch]">
                      {item.highlights.slice(0, 3).map((highlight) => (
                        <li key={highlight}>{highlight}</li>
                      ))}
                      {item.highlights.length > 3 && (
                        <li className="list-none -ml-4 text-[11px] text-[var(--brand-text)]">
                          +{item.highlights.length - 3} more in details
                        </li>
                      )}
                    </ul>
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
                    <ProfileSourceBadge
                      item={item}
                      documentsById={documentsById}
                      onInspectDocument={onInspectDocument}
                    />
                    <span>Updated {formatRelativeDateLabel(item.updated_at || item.created_at)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onInspectItem(item)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                  >
                    Details
                  </button>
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
            );
          })}
        </div>
      )}
    </section>
  );
}
