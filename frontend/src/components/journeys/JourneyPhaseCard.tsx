'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Eye,
  FileText,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { FullSection, FullTopicItem, Note, Topic } from '@/types/journey';
import {
  formatPhaseMixLabel,
  getChecklistCompletionPercentage,
  getPhaseSummaryText,
  getTopicCompletionPercentage,
  type PhaseStatus,
} from '@/lib/journeyOverviewHelpers';
import {
  Badge,
  type BadgeVariant,
  Button,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  IconButton,
  LinkButton,
  ProgressBar,
} from '@/components/ui';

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

const STATUS_META: Record<
  PhaseStatus,
  {
    label: string;
    badgeVariant: BadgeVariant;
    progressTone: 'brand' | 'success' | 'neutral';
    cardBorderClass: string;
    railNodeClass: string;
  }
> = {
  completed: {
    label: 'Completed',
    badgeVariant: 'success',
    progressTone: 'success',
    cardBorderClass: 'border-[var(--border-subtle)] bg-[var(--bg-surface)]',
    railNodeClass:
      'bg-[var(--status-success-bg)] border-[var(--status-success-border)] text-[var(--status-success-text)]',
  },
  current: {
    label: 'Current phase',
    badgeVariant: 'brand',
    progressTone: 'brand',
    cardBorderClass:
      'border-[var(--brand-border)] bg-[var(--bg-surface)]',
    railNodeClass:
      'bg-[var(--brand-accent)] border-[var(--brand-accent)] text-[var(--brand-on-accent)]',
  },
  upcoming: {
    label: 'Upcoming',
    badgeVariant: 'neutral',
    progressTone: 'neutral',
    cardBorderClass: 'border-[var(--border-subtle)] bg-[var(--bg-surface)]',
    railNodeClass:
      'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-muted)]',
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
  const router = useRouter();
  const statusMeta = STATUS_META[status];

  const totalTopics = section.progress.total_topics ?? section.items.length;
  const completedTopics =
    section.progress.completed_topics ?? section.items.filter((i) => i.is_completed).length;
  const topicPct = getTopicCompletionPercentage(section.progress);
  const checklistPct = getChecklistCompletionPercentage(section.progress);
  const mixLabel = formatPhaseMixLabel(
    section.modules_count,
    section.projects_count,
    section.items.length
  );
  const summaryText = getPhaseSummaryText(section);

  const visibleItems = section.items.filter((item) => {
    if (topicFilter === 'pending') return !item.is_completed;
    if (topicFilter === 'completed') return item.is_completed;
    return true;
  });

  const studyStartHref =
    section.items.length > 0
      ? `/journeys/${journeyId}/phases/${section.id}?itemId=${
          (section.items.find((i) => !i.is_completed) ?? section.items[0]).id
        }`
      : `/journeys/${journeyId}/phases/${section.id}`;

  return (
    <div className="relative flex gap-3 sm:gap-4">
      {/* Vertical Timeline Rail */}
      <div className="hidden sm:flex flex-col items-center shrink-0 pt-4">
        <div
          aria-hidden="true"
          className={`w-7 h-7 rounded-full border flex items-center justify-center text-[11px] font-mono font-semibold transition-colors ${statusMeta.railNodeClass}`}
        >
          {status === 'completed' ? (
            <Check className="w-3.5 h-3.5" strokeWidth={2.4} />
          ) : (
            phaseIndex + 1
          )}
        </div>
        {!isLast && (
          <div
            aria-hidden="true"
            className="w-px flex-1 bg-[var(--border-subtle)] my-2 min-h-[20px]"
          />
        )}
      </div>

      {/* Phase Card */}
      <section
        aria-label={`Phase ${phaseIndex + 1}: ${section.title}`}
        className={`flex-1 min-w-0 rounded-[var(--radius-lg)] border transition-colors ${statusMeta.cardBorderClass}`}
      >
        {/* Phase Header */}
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                aria-expanded={isExpanded}
                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} phase ${section.title}`}
                onClick={() => onToggleSectionExpand(section.id)}
                className="mt-0.5 p-1 -ml-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer shrink-0"
              >
                {isExpanded ? (
                  <ChevronDown className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <ChevronRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                )}
              </button>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    Phase {phaseIndex + 1}
                  </span>
                  <Badge variant={statusMeta.badgeVariant} dot>
                    {statusMeta.label}
                  </Badge>
                  {section.duration && (
                    <span className="inline-flex items-center gap-1 text-[12px] text-[var(--text-muted)]">
                      <Clock className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                      <span>{section.duration}</span>
                    </span>
                  )}
                  <span className="text-[12px] text-[var(--text-muted)]">{mixLabel}</span>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleSectionExpand(section.id)}
                  className="text-left block w-full group cursor-pointer"
                >
                  <h2 className="text-[16px] sm:text-[17px] font-semibold tracking-[-0.015em] text-[var(--text-main)] group-hover:text-[var(--brand-text)] leading-snug transition-colors">
                    {section.title}
                  </h2>
                </button>

                {summaryText && isExpanded && (
                  <p className="text-[13px] text-[var(--text-muted)] leading-relaxed line-clamp-2">
                    {summaryText}
                  </p>
                )}
              </div>
            </div>

            {/* Phase Actions */}
            <div className="flex items-center gap-2 shrink-0 self-start pl-6 md:pl-0">
              <LinkButton
                href={studyStartHref}
                variant={status === 'current' ? 'primary' : 'secondary'}
                size="sm"
              >
                Open Phase
              </LinkButton>

              <DropdownMenu
                align="right"
                label={`Phase options for ${section.title}`}
                trigger={
                  <IconButton label={`Phase options for ${section.title}`}>
                    <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </IconButton>
                }
              >
                <DropdownMenuItem
                  icon={<Plus className="w-3.5 h-3.5" strokeWidth={2} />}
                  onClick={() => onAddTopic(section.id)}
                >
                  Add topic or project
                </DropdownMenuItem>
                {onMovePhase && (
                  <>
                    <DropdownMenuItem
                      disabled={!canMoveUp}
                      icon={<ArrowUp className="w-3.5 h-3.5" strokeWidth={1.75} />}
                      onClick={() => onMovePhase(phaseIndex, 'up')}
                    >
                      Move phase up
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={!canMoveDown}
                      icon={<ArrowDown className="w-3.5 h-3.5" strokeWidth={1.75} />}
                      onClick={() => onMovePhase(phaseIndex, 'down')}
                    >
                      Move phase down
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  icon={<Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  onClick={() => onRenameSection(section)}
                >
                  Edit phase details
                </DropdownMenuItem>
                <DropdownMenuItem
                  danger
                  icon={<Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  onClick={() => onDeleteSection(section)}
                >
                  Delete phase
                </DropdownMenuItem>
              </DropdownMenu>
            </div>
          </div>

          {/* Phase Progress Strip */}
          <div className="pl-6 sm:pl-7 space-y-1">
            <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--text-muted)] tabular-nums">
              <span>
                {completedTopics}/{totalTopics}{' '}
                {totalTopics === 1 ? 'topic' : 'topics'} completed
                {checklistPct !== null && (
                  <span className="ml-2">· {checklistPct}% checklist</span>
                )}
              </span>
              <span className="font-mono font-medium text-[var(--text-main)]">{topicPct}%</span>
            </div>
            <ProgressBar
              value={topicPct}
              tone={statusMeta.progressTone}
              size="sm"
              label={`${section.title} topic completion`}
            />
          </div>
        </div>

        {/* Expanded Topics & Projects List */}
        {isExpanded && (
          <div className="border-t border-[var(--border-subtle)] px-4 sm:px-5 py-3.5 bg-[var(--bg-page)]/40 rounded-b-[var(--radius-lg)] space-y-2.5">
            {section.items.length === 0 ? (
              <div className="py-4 text-center space-y-2.5">
                <p className="text-[13px] text-[var(--text-muted)]">
                  No learning modules or projects added to this phase yet.
                </p>
                <Button variant="secondary" size="sm" onClick={() => onAddTopic(section.id)}>
                  <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>Add first learning item</span>
                </Button>
              </div>
            ) : visibleItems.length === 0 ? (
              <p className="text-[13px] text-[var(--text-muted)] py-2">
                No {topicFilter === 'completed' ? 'completed' : 'remaining'} topics in this phase.
              </p>
            ) : (
              <div className="space-y-2">
                {visibleItems.map((item) => {
                  const isProject = item.item_type === 'project';
                  const isTopicOpen = Boolean(expandedTopics[item.id]);
                  const isNotesOpen = Boolean(expandedNotes[item.id]);
                  const isLoadingTopicNotes = Boolean(loadingNotesTopicIds[item.id]);
                  const topicNotes = item.notes || [];
                  const noteDraft = noteDraftByTopic[item.id] ?? '';
                  const subItems = isProject ? item.requirements : item.objectives;
                  const subCount = subItems.length;
                  const subDone = subItems.filter((s) => s.is_completed).length;
                  const rawItemIndex = section.items.indexOf(item);
                  const studyHref = `/journeys/${journeyId}/phases/${section.id}?itemId=${item.id}`;

                  return (
                    <div
                      key={item.id}
                      className={`rounded-[var(--radius-md)] border transition-colors ${
                        item.is_completed
                          ? 'bg-[var(--bg-surface)]/75 border-[var(--border-subtle)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="px-3.5 py-3 flex items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          {/* Completion Toggle */}
                          <button
                            type="button"
                            onClick={() => onToggleTopicCompletion(item)}
                            aria-label={
                              item.is_completed
                                ? `Mark "${item.title}" as pending`
                                : `Mark "${item.title}" as completed`
                            }
                            aria-pressed={item.is_completed}
                            className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                              item.is_completed
                                ? 'bg-[var(--status-success-dot)] border-[var(--status-success-dot)] text-white'
                                : 'bg-[var(--bg-surface)] border-[var(--border-strong)] hover:border-[var(--brand-accent)]'
                            }`}
                          >
                            {item.is_completed && (
                              <Check className="w-3 h-3" strokeWidth={2.5} aria-hidden="true" />
                            )}
                          </button>

                          {/* Item Title & Minimal Metadata */}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={studyHref}
                                className={`text-[14px] font-medium leading-snug hover:text-[var(--brand-text)] transition-colors break-words ${
                                  item.is_completed
                                    ? 'line-through text-[var(--text-muted)]'
                                    : 'text-[var(--text-main)]'
                                }`}
                              >
                                {item.title}
                              </Link>
                              <Badge variant={isProject ? 'warning' : 'neutral'}>
                                {isProject ? 'Project' : 'Module'}
                              </Badge>
                            </div>

                            {(subCount > 0 || topicNotes.length > 0 || item.description) && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-[var(--text-muted)] tabular-nums">
                                {subCount > 0 && (
                                  <span>
                                    {subDone}/{subCount}{' '}
                                    {isProject ? 'requirements' : 'objectives'}
                                  </span>
                                )}
                                {topicNotes.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => onToggleNotesCollapse(item)}
                                    className="inline-flex items-center gap-1 hover:text-[var(--text-main)] cursor-pointer"
                                  >
                                    <FileText className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                                    <span>
                                      {topicNotes.length}{' '}
                                      {topicNotes.length === 1 ? 'note' : 'notes'}
                                    </span>
                                  </button>
                                )}
                                {subCount === 0 && topicNotes.length === 0 && item.description && (
                                  <span className="line-clamp-1">{item.description}</span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Clean Row Actions */}
                        <div className="flex items-center gap-1 shrink-0">
                          <LinkButton href={studyHref} variant="ghost" size="sm">
                            Open
                          </LinkButton>

                          <DropdownMenu
                            align="right"
                            label={`Actions for ${item.title}`}
                            trigger={
                              <IconButton label={`More options for ${item.title}`}>
                                <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                              </IconButton>
                            }
                          >
                            <DropdownMenuItem
                              icon={<Eye className="w-3.5 h-3.5" strokeWidth={1.75} />}
                              onClick={() => onToggleTopicPanel(item)}
                            >
                              {isTopicOpen ? 'Hide details' : 'View details'}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              icon={<FileText className="w-3.5 h-3.5" strokeWidth={1.75} />}
                              onClick={() => onToggleNotesCollapse(item)}
                            >
                              {isNotesOpen
                                ? 'Hide notes'
                                : `Study notes (${topicNotes.length})`}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              icon={<ClipboardCheck className="w-3.5 h-3.5" strokeWidth={1.75} />}
                              onClick={() =>
                                router.push(`/topics/${item.id}/assessment?journeyId=${journeyId}`)
                              }
                            >
                              Assess knowledge
                            </DropdownMenuItem>

                            {onMoveItem && topicFilter === 'all' && section.items.length > 1 && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  disabled={rawItemIndex === 0}
                                  icon={<ArrowUp className="w-3.5 h-3.5" strokeWidth={1.75} />}
                                  onClick={() => onMoveItem(section, rawItemIndex, 'up')}
                                >
                                  Move up
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  disabled={rawItemIndex === section.items.length - 1}
                                  icon={<ArrowDown className="w-3.5 h-3.5" strokeWidth={1.75} />}
                                  onClick={() => onMoveItem(section, rawItemIndex, 'down')}
                                >
                                  Move down
                                </DropdownMenuItem>
                              </>
                            )}

                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              icon={<Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />}
                              onClick={() => onOpenRenameTopic(item)}
                            >
                              Edit item
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              danger
                              icon={<Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
                              onClick={() => onDeleteTopic(item)}
                            >
                              Delete item
                            </DropdownMenuItem>
                          </DropdownMenu>
                        </div>
                      </div>

                      {/* Topic Details Drawer */}
                      {isTopicOpen && (
                        <div className="px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 text-[12px] space-y-2">
                          {item.description && (
                            <p className="text-[var(--text-muted)] leading-relaxed">
                              {item.description}
                            </p>
                          )}
                          {subCount > 0 && (
                            <div className="space-y-1">
                              <span className="font-semibold text-[var(--text-main)] block">
                                {isProject
                                  ? 'Project requirements & deliverables'
                                  : 'Learning objectives'}
                              </span>
                              <ul className="space-y-1 text-[var(--text-muted)]">
                                {subItems.map((sub) => (
                                  <li key={sub.id} className="flex items-start gap-2">
                                    <span
                                      aria-hidden="true"
                                      className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                                        sub.is_completed
                                          ? 'bg-[var(--status-success-dot)]'
                                          : 'bg-[var(--border-strong)]'
                                      }`}
                                    />
                                    <span
                                      className={
                                        sub.is_completed ? 'line-through' : 'text-[var(--text-main)]'
                                      }
                                    >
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
                        <div className="px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/25 space-y-2.5 text-[12px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--text-main)]">
                              Notes ({topicNotes.length})
                            </span>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => onSetOpenAddNote(item.id, (prev) => !prev)}
                            >
                              {openAddNoteByTopic[item.id] ? 'Cancel add' : 'Add note'}
                            </Button>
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
                                  className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                                >
                                  {editingNoteId === note.id ? (
                                    <div className="space-y-2">
                                      <textarea
                                        rows={2}
                                        value={editingNoteContent}
                                        onChange={(e) => onChangeEditingNoteContent(e.target.value)}
                                        className="w-full p-2 rounded-[var(--radius-sm)] bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[12px] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25"
                                      />
                                      <div className="flex items-center justify-between gap-2">
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => onDeleteNote(item.id, note.id)}
                                          className="text-[var(--status-danger-text)]"
                                        >
                                          Delete
                                        </Button>
                                        <div className="flex gap-2">
                                          <Button
                                            variant="secondary"
                                            size="sm"
                                            onClick={onCancelEditNote}
                                          >
                                            Cancel
                                          </Button>
                                          <Button
                                            variant="primary"
                                            size="sm"
                                            disabled={
                                              savingNoteTopicId === item.id ||
                                              !editingNoteContent.trim()
                                            }
                                            onClick={() => onUpdateNote(item.id, note.id)}
                                          >
                                            Save
                                          </Button>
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
                                className="flex-1 px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[12px] text-[var(--text-main)] resize-none focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25"
                              />
                              <Button
                                type="submit"
                                variant="primary"
                                size="sm"
                                disabled={savingNoteTopicId === item.id || !noteDraft.trim()}
                                className="shrink-0 self-end sm:self-auto"
                              >
                                {savingNoteTopicId === item.id ? 'Saving...' : 'Save'}
                              </Button>
                            </form>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {section.items.length > 0 && (
              <div className="pt-1 flex justify-start">
                <Button variant="ghost" size="sm" onClick={() => onAddTopic(section.id)}>
                  <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>Add topic or project</span>
                </Button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
