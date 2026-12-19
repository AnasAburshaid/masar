'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  Eye,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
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
import {
  Badge,
  Button,
  Card,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHeadCell,
  TableHeader,
  TableRow,
} from '@/components/ui';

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
  if (!level) {
    return <span className="text-[12px] text-[var(--text-subtle)]">—</span>;
  }
  const activeCount = LEVEL_SEGMENTS[level] || 0;
  return (
    <div className="inline-flex items-center gap-2">
      <div className="inline-flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={`h-1.5 w-3 rounded-[2px] ${
              step <= activeCount
                ? 'bg-[var(--brand-highlight)]'
                : 'bg-[var(--bg-subtle)]'
            }`}
          />
        ))}
      </div>
      <span className="text-[12px] font-medium capitalize text-[var(--text-main)]">
        {level}
      </span>
    </div>
  );
}

function ItemActionsMenu({
  item,
  actionInProgressId,
  onInspectItem,
  onEditItem,
  onDeleteItem,
}: {
  item: ProfileItem;
  actionInProgressId: number | null;
  onInspectItem: (item: ProfileItem) => void;
  onEditItem: (item: ProfileItem) => void;
  onDeleteItem: (item: ProfileItem) => void;
}) {
  return (
    <DropdownMenu
      align="right"
      label={`Actions for ${item.name}`}
      trigger={
        <IconButton label={`Actions for ${item.name}`}>
          <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
      }
    >
      <DropdownMenuItem
        icon={<Eye className="w-3.5 h-3.5" strokeWidth={1.75} />}
        onClick={() => onInspectItem(item)}
      >
        View details
      </DropdownMenuItem>
      <DropdownMenuItem
        icon={<Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />}
        onClick={() => onEditItem(item)}
      >
        Edit record
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        danger
        disabled={actionInProgressId === item.id}
        icon={<Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
        onClick={() => onDeleteItem(item)}
      >
        Delete record
      </DropdownMenuItem>
    </DropdownMenu>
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

  const activeFilterCount =
    (isSkillsSection && categoryFilter !== 'all' ? 1 : 0) +
    (showsLevelFilter && levelFilter !== 'all' ? 1 : 0) +
    (showsCurrentToggle && timelineFilter !== 'all' ? 1 : 0);

  const hasAnyFilter = Boolean(searchQuery.trim()) || activeFilterCount > 0;

  const resetAllFilters = () => {
    setSearchQuery('');
    setLevelFilter('all');
    setCategoryFilter('all');
    setTimelineFilter('all');
  };

  return (
    <div className="space-y-4">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--text-main)]">
            {section.label} ({items.length})
          </h2>
          <p className="text-[13px] text-[var(--text-muted)] mt-0.5">{section.description}</p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => onAddItem(section.defaultAddCategory)}
          className="self-start sm:self-auto shrink-0"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
          <span>Add {formatCategoryLabel(section.defaultAddCategory)}</span>
        </Button>
      </div>

      {/* Prominent Search + Compact Filter & Sort Controls */}
      {items.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${section.label.toLowerCase()}...`}
                aria-label={`Search ${section.label}`}
                className="w-full min-h-[38px] pl-9 pr-8 py-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25 focus:border-[var(--brand-accent)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 inline-flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {(isSkillsSection || showsLevelFilter || showsCurrentToggle) && (
                <DropdownMenu
                  align="right"
                  label={`Filter ${section.label}`}
                  menuClassName="min-w-[220px]"
                  trigger={
                    <Button variant="secondary" size="sm">
                      <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Filters</span>
                      {activeFilterCount > 0 && (
                        <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-[var(--brand-soft)] text-[var(--brand-text)] text-[11px] font-mono tabular-nums">
                          {activeFilterCount}
                        </span>
                      )}
                    </Button>
                  }
                >
                  {isSkillsSection && (
                    <>
                      <p className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                        Record Type
                      </p>
                      {(
                        [
                          ['all', 'All types'],
                          ['skill', 'Skills only'],
                          ['technology', 'Technologies only'],
                        ] as const
                      ).map(([val, label]) => (
                        <DropdownMenuItem
                          key={val}
                          selected={categoryFilter === val}
                          icon={
                            categoryFilter === val ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <span className="w-3.5 h-3.5" />
                            )
                          }
                          onClick={() => setCategoryFilter(val)}
                        >
                          {label}
                        </DropdownMenuItem>
                      ))}
                      <DropdownMenuSeparator />
                    </>
                  )}

                  {showsLevelFilter && (
                    <>
                      <p className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                        Proficiency
                      </p>
                      {(
                        [
                          ['all', 'All levels'],
                          ['expert', 'Expert'],
                          ['advanced', 'Advanced'],
                          ['intermediate', 'Intermediate'],
                          ['beginner', 'Beginner'],
                        ] as const
                      ).map(([val, label]) => (
                        <DropdownMenuItem
                          key={val}
                          selected={levelFilter === val}
                          icon={
                            levelFilter === val ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <span className="w-3.5 h-3.5" />
                            )
                          }
                          onClick={() => setLevelFilter(val)}
                        >
                          {label}
                        </DropdownMenuItem>
                      ))}
                      {showsCurrentToggle && <DropdownMenuSeparator />}
                    </>
                  )}

                  {showsCurrentToggle && (
                    <>
                      <p className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                        Timeline
                      </p>
                      {(
                        [
                          ['all', 'All timelines'],
                          ['current', 'Current / Active'],
                          ['historical', 'Historical / Past'],
                        ] as const
                      ).map(([val, label]) => (
                        <DropdownMenuItem
                          key={val}
                          selected={timelineFilter === val}
                          icon={
                            timelineFilter === val ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <span className="w-3.5 h-3.5" />
                            )
                          }
                          onClick={() => setTimelineFilter(val)}
                        >
                          {label}
                        </DropdownMenuItem>
                      ))}
                    </>
                  )}

                  {activeFilterCount > 0 && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={resetAllFilters}>
                        Reset all filters
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenu>
              )}

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ProfileSortMode)}
                aria-label="Sort records"
                className="min-h-[34px] px-2.5 py-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25"
              >
                <option value="recent">Recently updated</option>
                <option value="name_asc">Name A–Z</option>
                {showsLevelFilter && <option value="proficiency">Highest proficiency</option>}
                {showsCurrentToggle && <option value="current_first">Current / Active first</option>}
              </select>
            </div>
          </div>

          {activeFilterCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
              {isSkillsSection && categoryFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--brand-soft)] text-[var(--brand-text)] border border-[var(--brand-border)] cursor-pointer"
                >
                  <span>Type: {formatCategoryLabel(categoryFilter)}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {showsLevelFilter && levelFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setLevelFilter('all')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--brand-soft)] text-[var(--brand-text)] border border-[var(--brand-border)] cursor-pointer capitalize"
                >
                  <span>Level: {levelFilter}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {showsCurrentToggle && timelineFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setTimelineFilter('all')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--brand-soft)] text-[var(--brand-text)] border border-[var(--brand-border)] cursor-pointer"
                >
                  <span>
                    Timeline: {timelineFilter === 'current' ? 'Current / Active' : 'Historical'}
                  </span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-[var(--text-muted)] hover:text-[var(--text-main)] hover:underline ml-1 cursor-pointer"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      )}

      {/* Empty States */}
      {items.length === 0 ? (
        <EmptyState
          title={`No ${section.label.toLowerCase()} added yet`}
          description="Add a confirmed entry manually or extract structured records from a resume or document."
          actions={
            <Button
              variant="primary"
              size="sm"
              onClick={() => onAddItem(section.defaultAddCategory)}
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Add {formatCategoryLabel(section.defaultAddCategory)}</span>
            </Button>
          }
        />
      ) : visibleItems.length === 0 ? (
        <Card variant="subtle" padding="md" className="text-center space-y-2.5">
          <p className="text-[13px] text-[var(--text-muted)]">
            No {section.label.toLowerCase()} match your search or active filters.
          </p>
          {hasAnyFilter && (
            <Button variant="secondary" size="sm" onClick={resetAllFilters}>
              Reset filters
            </Button>
          )}
        </Card>
      ) : isSkillsSection ? (
        /* ==================== SKILLS & TECHNOLOGIES DATA TABLE ==================== */
        <>
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <tr>
                  <TableHeadCell>Skill / Technology</TableHeadCell>
                  <TableHeadCell>Type</TableHeadCell>
                  <TableHeadCell>Proficiency</TableHeadCell>
                  <TableHeadCell>Status</TableHeadCell>
                  <TableHeadCell>Source</TableHeadCell>
                  <TableHeadCell>Updated</TableHeadCell>
                  <TableHeadCell className="text-right">Actions</TableHeadCell>
                </tr>
              </TableHeader>
              <TableBody>
                {visibleItems.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="max-w-[280px]">
                      <button
                        type="button"
                        onClick={() => onInspectItem(item)}
                        className="font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] text-left cursor-pointer block"
                      >
                        {item.name}
                      </button>
                      {item.description && (
                        <p className="text-[12px] text-[var(--text-muted)] truncate mt-0.5">
                          {item.description}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="neutral">{formatCategoryLabel(item.category)}</Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <SkillLevelMeter level={item.level} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={item.is_confirmed ? 'success' : 'warning'} dot>
                        {item.is_confirmed ? 'Confirmed' : 'Pending'}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <ProfileSourceBadge
                        item={item}
                        documentsById={documentsById}
                        onInspectDocument={onInspectDocument}
                      />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-[12px] text-[var(--text-muted)] font-mono">
                      {formatRelativeDateLabel(item.updated_at || item.created_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <ItemActionsMenu
                        item={item}
                        actionInProgressId={actionInProgressId}
                        onInspectItem={onInspectItem}
                        onEditItem={onEditItem}
                        onDeleteItem={onDeleteItem}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Stacked Rows */}
          <Card variant="default" padding="none" className="md:hidden divide-y divide-[var(--border-subtle)] overflow-hidden">
            {visibleItems.map((item) => (
              <div key={item.id} className="p-4 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectItem(item)}
                      className="text-[14px] font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] text-left cursor-pointer"
                    >
                      {item.name}
                    </button>
                    <Badge variant="neutral">{formatCategoryLabel(item.category)}</Badge>
                    <Badge variant={item.is_confirmed ? 'success' : 'warning'} dot>
                      {item.is_confirmed ? 'Confirmed' : 'Pending'}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[12px]">
                    <SkillLevelMeter level={item.level} />
                    <ProfileSourceBadge
                      item={item}
                      documentsById={documentsById}
                      onInspectDocument={onInspectDocument}
                    />
                  </div>
                </div>

                <ItemActionsMenu
                  item={item}
                  actionInProgressId={actionInProgressId}
                  onInspectItem={onInspectItem}
                  onEditItem={onEditItem}
                  onDeleteItem={onDeleteItem}
                />
              </div>
            ))}
          </Card>
        </>
      ) : section.id === 'experience' || section.id === 'education' ? (
        /* ==================== CHRONOLOGICAL EXPERIENCE / EDUCATION ==================== */
        <Card variant="default" padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
          {visibleItems.map((item) => {
            const dateRange = formatDateRangeLabel(item);
            const isHistorical = !item.is_current && !isProfileItemCurrent(item);
            return (
              <article
                key={item.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-[var(--bg-subtle)]/25 transition-colors"
              >
                {/* Chronological Left Rail */}
                <div className="sm:w-40 shrink-0 space-y-1.5">
                  <p className="text-[12px] font-mono text-[var(--text-muted)]">
                    {dateRange || 'Dates not specified'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {item.is_current ? (
                      <Badge variant="success" dot>
                        Current
                      </Badge>
                    ) : isHistorical ? (
                      <Badge variant="neutral">Historical</Badge>
                    ) : null}
                  </div>
                </div>

                {/* Main Chronological Content */}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => onInspectItem(item)}
                        className="text-[15px] font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] text-left cursor-pointer"
                      >
                        {item.name}
                      </button>
                      {(item.organization || item.role) && (
                        <p className="text-[13px] text-[var(--text-muted)]">
                          {[item.organization, item.role].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>

                    <ItemActionsMenu
                      item={item}
                      actionInProgressId={actionInProgressId}
                      onInspectItem={onInspectItem}
                      onEditItem={onEditItem}
                      onDeleteItem={onDeleteItem}
                    />
                  </div>

                  {item.description && (
                    <p className="text-[13px] text-[var(--text-muted)] leading-relaxed max-w-[72ch]">
                      {item.description}
                    </p>
                  )}

                  {item.highlights && item.highlights.length > 0 && (
                    <ul className="space-y-1 list-disc pl-4 text-[13px] text-[var(--text-muted)] max-w-[72ch]">
                      {item.highlights.slice(0, 3).map((hl) => (
                        <li key={hl}>{hl}</li>
                      ))}
                    </ul>
                  )}

                  {item.tools_used && item.tools_used.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {item.tools_used.map((tool) => (
                        <Badge key={tool} variant="neutral">
                          {tool}
                        </Badge>
                      ))}
                    </div>
                  )}

                  <div className="pt-1 flex flex-wrap items-center gap-3 text-[12px] text-[var(--text-muted)]">
                    <Badge variant={item.is_confirmed ? 'success' : 'warning'} dot>
                      {item.is_confirmed ? 'Confirmed' : 'Pending'}
                    </Badge>
                    <ProfileSourceBadge
                      item={item}
                      documentsById={documentsById}
                      onInspectDocument={onInspectDocument}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </Card>
      ) : section.id === 'projects' ? (
        /* ==================== STRUCTURED PROJECT CARDS ==================== */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleItems.map((item) => {
            const statusLabel = formatStatusLabel(item.status);
            const dateRange = formatDateRangeLabel(item);
            return (
              <Card
                key={item.id}
                variant="default"
                padding="md"
                className="flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={item.is_confirmed ? 'success' : 'warning'} dot>
                        {item.is_confirmed ? 'Confirmed' : 'Pending'}
                      </Badge>
                      {statusLabel && <Badge variant="brand">{statusLabel}</Badge>}
                      {item.is_current && !statusLabel && <Badge variant="success">Active</Badge>}
                    </div>

                    <ItemActionsMenu
                      item={item}
                      actionInProgressId={actionInProgressId}
                      onInspectItem={onInspectItem}
                      onEditItem={onEditItem}
                      onDeleteItem={onDeleteItem}
                    />
                  </div>

                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => onInspectItem(item)}
                      className="text-[15px] font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] text-left cursor-pointer"
                    >
                      {item.name}
                    </button>
                    {dateRange && (
                      <p className="text-[12px] font-mono text-[var(--text-muted)]">{dateRange}</p>
                    )}
                    {item.description && (
                      <p className="text-[13px] text-[var(--text-muted)] leading-relaxed line-clamp-3">
                        {item.description}
                      </p>
                    )}
                  </div>

                  {item.tools_used && item.tools_used.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {item.tools_used.map((tool) => (
                        <Badge key={tool} variant="neutral">
                          {tool}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]">
                  <ProfileSourceBadge
                    item={item}
                    documentsById={documentsById}
                    onInspectDocument={onInspectDocument}
                  />
                  <Button variant="ghost" size="sm" onClick={() => onInspectItem(item)}>
                    Details
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      ) : section.id === 'languages' ? (
        /* ==================== COMPACT LANGUAGES ROWS ==================== */
        <Card variant="default" padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
          {visibleItems.map((item) => (
            <div
              key={item.id}
              className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--bg-subtle)]/25 transition-colors"
            >
              <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                <button
                  type="button"
                  onClick={() => onInspectItem(item)}
                  className="text-[14px] font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] text-left cursor-pointer"
                >
                  {item.name}
                </button>
                <SkillLevelMeter level={item.level} />
                <ProfileSourceBadge
                  item={item}
                  documentsById={documentsById}
                  onInspectDocument={onInspectDocument}
                />
              </div>

              <ItemActionsMenu
                item={item}
                actionInProgressId={actionInProgressId}
                onInspectItem={onInspectItem}
                onEditItem={onEditItem}
                onDeleteItem={onDeleteItem}
              />
            </div>
          ))}
        </Card>
      ) : (
        /* ==================== GOALS & KNOWLEDGE COMPACT LIST ==================== */
        <Card variant="default" padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
          {visibleItems.map((item) => {
            const statusLabel = formatStatusLabel(item.status);
            const dateRange = formatDateRangeLabel(item);
            return (
              <article
                key={item.id}
                className="p-4 sm:p-5 flex items-start justify-between gap-4 hover:bg-[var(--bg-subtle)]/25 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectItem(item)}
                      className="text-[14px] font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] text-left cursor-pointer"
                    >
                      {item.name}
                    </button>
                    <Badge variant={item.is_confirmed ? 'success' : 'warning'} dot>
                      {item.is_confirmed ? 'Confirmed' : 'Pending'}
                    </Badge>
                    {statusLabel && <Badge variant="brand">{statusLabel}</Badge>}
                    {dateRange && (
                      <span className="text-[12px] font-mono text-[var(--text-muted)]">
                        {dateRange}
                      </span>
                    )}
                  </div>

                  {item.description && (
                    <p className="text-[13px] text-[var(--text-muted)] leading-relaxed max-w-[75ch]">
                      {item.description}
                    </p>
                  )}

                  {item.highlights && item.highlights.length > 0 && (
                    <ul className="space-y-1 list-disc pl-4 text-[12px] text-[var(--text-muted)]">
                      {item.highlights.slice(0, 3).map((hl) => (
                        <li key={hl}>{hl}</li>
                      ))}
                    </ul>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-[12px] text-[var(--text-muted)]">
                    <ProfileSourceBadge
                      item={item}
                      documentsById={documentsById}
                      onInspectDocument={onInspectDocument}
                    />
                    <span>Updated {formatRelativeDateLabel(item.updated_at || item.created_at)}</span>
                  </div>
                </div>

                <ItemActionsMenu
                  item={item}
                  actionInProgressId={actionInProgressId}
                  onInspectItem={onInspectItem}
                  onEditItem={onEditItem}
                  onDeleteItem={onDeleteItem}
                />
              </article>
            );
          })}
        </Card>
      )}
    </div>
  );
}
