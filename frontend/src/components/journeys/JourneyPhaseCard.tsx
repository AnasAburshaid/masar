'use client';

import React from 'react';
import Link from 'next/link';
import { FullSection, FullTopicItem, Note, Topic } from '@/types/journey';
import {
  formatPhaseMixLabel,
  getEffectivePercentage,
  getPhaseSummaryText,
  PhaseStatus,
} from '@/lib/journeyOverviewHelpers';

interface JourneyPhaseCardProps {
  journeyId: number;
  section: FullSection;
  phaseIndex: number;
  status: PhaseStatus;
  isExpanded: boolean;
  isLast: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  topicFilter: 'all' | 'pending' | 'completed';
  expandedTopics: Record<number, boolean>;
  expandedNotes: Record<number, boolean>;
  loadingNotesTopicIds: Record<number, boolean>;
  openAddNoteByTopic: Record<number, boolean>;
  noteDraftByTopic: Record<number, string>;
  savingNoteTopicId: number | null;
  editingNoteId: number | null;
  editingNoteContent: string;
  onToggleSectionExpand: (sectionId: number) => void;
  onAddTopic: (sectionId: number) => void;
  onRenameSection: (section: FullSection) => void;
  onDeleteSection: (section: FullSection) => void;
  onMovePhase?: (phaseIndex: number, direction: 'up' | 'down') => void;
  onMoveItem?: (section: FullSection, itemIndex: number, direction: 'up' | 'down') => void;
  onToggleTopicCompletion: (topic: Topic) => void;
  onToggleTopicPanel: (topic: FullTopicItem) => void;
  onToggleNotesCollapse: (topic: FullTopicItem) => void;
  onOpenRenameTopic: (topic: Topic) => void;
  onDeleteTopic: (topic: FullTopicItem) => void;
  onSetOpenAddNote: (topicId: number, updater: (prev: boolean) => boolean) => void;
  onStartEditNote: (note: Note) => void;
  onCancelEditNote: () => void;
  onChangeEditingNoteContent: (val: string) => void;
  onUpdateNote: (topicId: number, noteId: number) => void;
  onDeleteNote: (topicId: number, noteId: number) => void;
  onChangeNoteDraft: (topicId: number, val: string) => void;
  onCreateNote: (topicId: number, e?: React.FormEvent) => void;
}

const STATUS_STYLES: Record<PhaseStatus, { label: string; dotClass: string; badgeClass: string; borderClass: string }> = {
  completed: {
    label: 'Completed',
    dotClass: 'bg-emerald-500 ring-4 ring-emerald-500/15',
    badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    borderClass: 'border-emerald-500/25',
  },
  current: {
    label: 'Current phase',
    dotClass: 'bg-[var(--brand-highlight)] ring-4 ring-[var(--brand-soft)]',
    badgeClass: 'bg-[var(--brand-highlight)]/15 text-[var(--brand-text)]',
    borderClass: 'border-[var(--brand-highlight)]/45 shadow-xs',
  },
  upcoming: {
    label: 'Upcoming',
    dotClass: 'bg-[var(--border-strong)]',
    badgeClass: 'bg-[var(--bg-subtle)] text-[var(--text-muted)]',
    borderClass: 'border-[var(--border-subtle)]',
  },
};

export function JourneyPhaseCard({
  journeyId,
  section,
  phaseIndex,
  status,
  isExpanded,
  isLast,
  canMoveUp = false,
  canMoveDown = false,
  topicFilter,
  expandedTopics,
  expandedNotes,
  loadingNotesTopicIds,
  openAddNoteByTopic,
  noteDraftByTopic,
  savingNoteTopicId,
  editingNoteId,
  editingNoteContent,
  onToggleSectionExpand,
  onAddTopic,
  onRenameSection,
  onDeleteSection,
  onMovePhase,
  onMoveItem,
  onToggleTopicCompletion,
  onToggleTopicPanel,
  onToggleNotesCollapse,
  onOpenRenameTopic,
  onDeleteTopic,
  onSetOpenAddNote,
  onStartEditNote,
  onCancelEditNote,
  onChangeEditingNoteContent,
  onUpdateNote,
  onDeleteNote,
  onChangeNoteDraft,
  onCreateNote,
}: JourneyPhaseCardProps) {
  const style = STATUS_STYLES[status];
  const pct = getEffectivePercentage(section.progress);
  const summaryText = getPhaseSummaryText(section);
  const phaseMixLabel = formatPhaseMixLabel(
    section.modules_count,
    section.projects_count,
    section.items.length
  );

  const visibleItems = section.items.filter((item) => {
    if (topicFilter === 'completed') return item.is_completed;
    if (topicFilter === 'pending') return !item.is_completed;
    return true;
  });

  const phaseProjects = section.items.filter((it) => it.item_type === 'project');

  return (
    <div id={`phase-${section.id}`} className="relative flex gap-4 sm:gap-5 scroll-mt-24">
      {/* Learning Path Timeline Spine */}
      <div className="hidden sm:flex flex-col items-center pt-6 shrink-0" aria-hidden="true">
        <div className={`w-3 h-3 rounded-full transition-colors ${style.dotClass}`} />
        {!isLast && <div className="w-px flex-1 bg-[var(--border-subtle)] mt-2" />}
      </div>

      {/* Phase Card */}
      <section
        className={`flex-1 min-w-0 rounded-2xl bg-[var(--bg-surface)] border transition-colors ${style.borderClass} overflow-hidden`}
      >
        <div className="p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <button
              type="button"
              onClick={() => onToggleSectionExpand(section.id)}
              aria-expanded={isExpanded}
              className="flex-1 min-w-0 text-left space-y-2 cursor-pointer group"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[var(--text-muted)] tabular-nums">
                  Phase {phaseIndex + 1}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${style.badgeClass}`}>
                  {style.label}
                </span>
                {section.duration && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                    {section.duration}
                  </span>
                )}
              </div>

              <h3 className="text-base sm:text-lg font-semibold text-[var(--text-main)] group-hover:text-[var(--brand-text)] transition-colors break-words">
                {section.title}
              </h3>

              {summaryText && (
                <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed max-w-2xl line-clamp-2">
                  {summaryText}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-[var(--text-muted)] tabular-nums">
                <span>{phaseMixLabel}</span>
                <span>{pct}% complete</span>
                {phaseProjects.length > 0 && (
                  <span className="font-medium text-[var(--brand-text)]">
                    Includes {phaseProjects[0].title}
                  </span>
                )}
              </div>
            </button>

            {/* Right Controls */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="w-24 h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden hidden md:block">
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ${
                    status === 'completed'
                      ? 'bg-emerald-500'
                      : 'bg-[var(--brand-highlight)]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <Link
                href={`/journeys/${journeyId}/phases/${section.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] text-xs font-semibold transition-colors"
              >
                <span>Open phase</span>
              </Link>

              <button
                type="button"
                onClick={() => onToggleSectionExpand(section.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
              >
                <span>{isExpanded ? 'Collapse' : 'Preview'}</span>
                <svg
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${isExpanded ? 'rotate-180' : ''}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => onAddTopic(section.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
              >
                <span>+ Add Topic</span>
              </button>

              {onMovePhase && (
                <div className="flex items-center border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-page)]">
                  <button
                    type="button"
                    disabled={!canMoveUp}
                    onClick={() => onMovePhase(phaseIndex, 'up')}
                    title="Move phase up"
                    aria-label={`Move ${section.title} up`}
                    className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-30 cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    disabled={!canMoveDown}
                    onClick={() => onMovePhase(phaseIndex, 'down')}
                    title="Move phase down"
                    aria-label={`Move ${section.title} down`}
                    className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-30 cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => onRenameSection(section)}
                title="Edit phase"
                aria-label={`Edit phase ${section.title}`}
                className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => onDeleteSection(section)}
                title="Delete phase"
                aria-label={`Delete phase ${section.title}`}
                className="p-1.5 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Expanded Phase Items View */}
        {isExpanded && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/45 p-4 sm:p-5 space-y-2.5">
            {section.items.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                No topics or modules in this phase yet. Use &ldquo;+ Add Topic&rdquo; above to add one.
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="py-5 text-center text-xs text-[var(--text-muted)]">
                No {topicFilter} items in this phase.
              </div>
            ) : (
              visibleItems.map((item) => {
                const isTopicOpen = Boolean(expandedTopics[item.id]);
                const isNotesOpen = Boolean(expandedNotes[item.id]);
                const topicNotes = item.notes || [];
                const isLoadingTopicNotes = Boolean(loadingNotesTopicIds[item.id]);
                const noteDraft = noteDraftByTopic[item.id] ?? '';
                const isProject = item.item_type === 'project';
                const subCount = isProject ? item.requirements.length : item.objectives.length;
                const subCompleted = isProject
                  ? item.requirements.filter((r) => r.is_completed).length
                  : item.objectives.filter((o) => o.is_completed).length;

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border transition-[border-color,background-color] duration-150 ${
                      item.is_completed
                        ? 'bg-emerald-500/6 border-emerald-500/25'
                        : isTopicOpen || isNotesOpen
                          ? 'bg-[var(--bg-surface)] border-[var(--border-strong)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start gap-3 p-3.5 sm:p-4">
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={item.is_completed}
                          onChange={() => onToggleTopicCompletion(item)}
                          aria-label={`Mark "${item.title}" as ${item.is_completed ? 'pending' : 'completed'}`}
                          className="mt-1 w-4 h-4 rounded accent-[var(--brand-accent)] text-[var(--brand-accent)] bg-[var(--bg-surface)] border-[var(--border-strong)] focus:ring-[var(--brand-soft)] cursor-pointer shrink-0"
                        />

                        <button
                          type="button"
                          aria-expanded={isTopicOpen}
                          onClick={() => onToggleTopicPanel(item)}
                          className="flex-1 min-w-0 text-left space-y-1 cursor-pointer group"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                                isProject
                                  ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                              }`}
                            >
                              {isProject ? 'Project' : item.item_type === 'module' ? 'Module' : 'Topic'}
                            </span>
                            <p
                              className={`text-xs sm:text-sm font-medium leading-relaxed break-words ${
                                item.is_completed
                                  ? 'line-through text-[var(--text-muted)]'
                                  : 'text-[var(--text-main)] group-hover:text-[var(--brand-text)]'
                              }`}
                            >
                              {item.title}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                            {subCount > 0 && (
                              <span className="tabular-nums font-medium text-[var(--brand-text)]">
                                {subCompleted}/{subCount} {isProject ? 'requirements' : 'objectives'}
                              </span>
                            )}
                            <span>{topicNotes.length} {topicNotes.length === 1 ? 'note' : 'notes'}</span>
                            <span>{isTopicOpen ? 'Hide details' : 'View details'}</span>
                          </div>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1 shrink-0 pl-7 sm:pl-0">
                        <Link
                          href={`/journeys/${journeyId}/phases/${section.id}?itemId=${item.id}`}
                          className="inline-flex items-center px-2.5 py-1.5 rounded-lg border border-[var(--brand-border)] bg-[var(--brand-soft)] hover:opacity-90 text-[11px] font-semibold text-[var(--brand-text)] transition-colors"
                        >
                          {isProject ? 'Open project' : 'Open'}
                        </Link>
                        {item.is_completed && (
                          <Link
                            href={`/revision?targetType=topic&targetId=${item.id}`}
                            className="inline-flex items-center px-2.5 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-[11px] font-medium text-emerald-800 dark:text-emerald-300 transition-colors"
                          >
                            Revise
                          </Link>
                        )}
                        <Link
                          href={`/topics/${item.id}/assessment?journeyId=${journeyId}`}
                          className="inline-flex items-center px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-emerald-600/40 text-[11px] font-medium text-[var(--text-main)] transition-colors"
                        >
                          Assess
                        </Link>
                        <button
                          type="button"
                          aria-expanded={isNotesOpen}
                          onClick={() => onToggleNotesCollapse(item)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                            isNotesOpen
                              ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
                          }`}
                        >
                          <span>Notes ({topicNotes.length})</span>
                        </button>
                        {onMoveItem && topicFilter === 'all' && (
                          <>
                            <button
                              type="button"
                              disabled={section.items.indexOf(item) === 0}
                              onClick={() => onMoveItem(section, section.items.indexOf(item), 'up')}
                              title="Move item up"
                              aria-label={`Move ${item.title} up`}
                              className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-30 cursor-pointer"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                              </svg>
                            </button>
                            <button
                              type="button"
                              disabled={section.items.indexOf(item) === section.items.length - 1}
                              onClick={() => onMoveItem(section, section.items.indexOf(item), 'down')}
                              title="Move item down"
                              aria-label={`Move ${item.title} down`}
                              className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-30 cursor-pointer"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenRenameTopic(item)}
                          title="Edit learning item"
                          aria-label={`Edit item ${item.title}`}
                          className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors cursor-pointer"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTopic(item)}
                          title="Delete item"
                          aria-label={`Delete item ${item.title}`}
                          className="p-1.5 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>

                    {/* Topic Details Drawer */}
                    {isTopicOpen && (
                      <div className="px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/60 text-xs space-y-2">
                        {item.description && (
                          <p className="text-[var(--text-muted)] leading-relaxed">{item.description}</p>
                        )}
                        {subCount > 0 && (
                          <div className="space-y-1">
                            <span className="font-semibold text-[var(--text-main)] block">
                              {isProject ? 'Project requirements & deliverables' : 'Learning objectives'}
                            </span>
                            <ul className="space-y-1 text-[var(--text-muted)]">
                              {(isProject ? item.requirements : item.objectives).map((sub) => (
                                <li key={sub.id} className="flex items-start gap-2">
                                  <span
                                    className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                                      sub.is_completed ? 'bg-emerald-500' : 'bg-[var(--border-strong)]'
                                    }`}
                                  />
                                  <span className={sub.is_completed ? 'line-through' : 'text-[var(--text-main)]'}>
                                    {sub.description}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Inline Notes Drawer */}
                    {isNotesOpen && (
                      <div className="px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/40 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--text-main)]">
                            Notes ({topicNotes.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => onSetOpenAddNote(item.id, (prev) => !prev)}
                            className="text-[var(--brand-text)] font-semibold hover:underline cursor-pointer"
                          >
                            {openAddNoteByTopic[item.id] ? 'Cancel add' : '+ Add note'}
                          </button>
                        </div>

                        {isLoadingTopicNotes ? (
                          <p className="text-[var(--text-muted)]">Loading notes...</p>
                        ) : topicNotes.length > 0 ? (
                          <div className="space-y-2">
                            {topicNotes.map((note) => (
                              <div
                                key={note.id}
                                onDoubleClick={() => onStartEditNote(note)}
                                title="Double-click to edit"
                                className="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                              >
                                {editingNoteId === note.id ? (
                                  <div className="space-y-2">
                                    <textarea
                                      rows={2}
                                      value={editingNoteContent}
                                      onChange={(e) => onChangeEditingNoteContent(e.target.value)}
                                      className="w-full p-2 rounded-lg bg-[var(--bg-page)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
                                    />
                                    <div className="flex items-center justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={() => onDeleteNote(item.id, note.id)}
                                        className="text-rose-600 dark:text-rose-400 hover:underline font-medium cursor-pointer"
                                      >
                                        Delete
                                      </button>
                                      <div className="flex gap-2">
                                        <button
                                          type="button"
                                          onClick={onCancelEditNote}
                                          className="px-2 py-1 rounded border border-[var(--border-subtle)] text-[var(--text-muted)] cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          type="button"
                                          disabled={savingNoteTopicId === item.id || !editingNoteContent.trim()}
                                          onClick={() => onUpdateNote(item.id, note.id)}
                                          className="px-2.5 py-1 rounded bg-[var(--brand-accent)] text-[var(--brand-on-accent)] font-semibold cursor-pointer disabled:opacity-50"
                                        >
                                          Save
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                ) : (
                                  <p className="text-[var(--text-main)] whitespace-pre-wrap leading-relaxed break-words">
                                    {note.content}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[var(--text-muted)]">No notes attached yet.</p>
                        )}

                        {openAddNoteByTopic[item.id] && (
                          <form
                            onSubmit={(e) => onCreateNote(item.id, e)}
                            className="flex flex-col sm:flex-row gap-2 pt-1"
                          >
                            <textarea
                              rows={2}
                              value={noteDraft}
                              onChange={(e) => onChangeNoteDraft(item.id, e.target.value)}
                              placeholder="Write a note, command, or practice insight..."
                              className="flex-1 px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] resize-none"
                            />
                            <button
                              type="submit"
                              disabled={savingNoteTopicId === item.id || !noteDraft.trim()}
                              className="px-3.5 py-2 rounded-lg bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                            >
                              {savingNoteTopicId === item.id ? 'Saving...' : 'Save'}
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>
    </div>
  );
}
