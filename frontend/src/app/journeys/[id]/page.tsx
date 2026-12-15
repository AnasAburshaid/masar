'use client';

import React, { Suspense, use, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { JourneyOverviewHero } from '@/components/journeys/JourneyOverviewHero';
import { JourneyPhaseCard } from '@/components/journeys/JourneyPhaseCard';
import { EditJourneyModal } from '@/components/journeys/EditJourneyModal';
import { EditPhaseModal } from '@/components/journeys/EditPhaseModal';
import { EditLearningItemModal } from '@/components/journeys/EditLearningItemModal';
import { journeyService } from '@/services/api/journeys';
import { sectionService } from '@/services/api/sections';
import { topicService } from '@/services/api/topics';
import { noteService } from '@/services/api/notes';
import { ApiError } from '@/services/api/errors';
import {
  classifyPhaseStatuses,
  extractProjectHighlights,
} from '@/lib/journeyOverviewHelpers';
import {
  computeReorderUpdates,
  getDestructiveConfirmMessage,
} from '@/lib/journeyEditHelpers';
import {
  FullJourney,
  FullSection,
  FullTopicItem,
  Note,
  Topic,
} from '@/types/journey';

interface JourneyDetailPageProps {
  params: Promise<{ id: string }>;
}

type TopicFilter = 'all' | 'pending' | 'completed';

function JourneyDetailContent({ journeyId }: { journeyId: number }) {
  const router = useRouter();

  const [fullJourney, setFullJourney] = useState<FullJourney | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [expandedPhases, setExpandedPhases] = useState<Record<number, boolean>>({});
  const [hasInitializedExpansion, setHasInitializedExpansion] = useState(false);
  const [expandedTopics, setExpandedTopics] = useState<Record<number, boolean>>({});
  const [expandedNotes, setExpandedNotes] = useState<Record<number, boolean>>({});
  const [loadingNotesTopicIds, setLoadingNotesTopicIds] = useState<Record<number, boolean>>({});
  const [topicFilter, setTopicFilter] = useState<TopicFilter>('all');

  // Inline note creation & editing
  const [noteDraftByTopic, setNoteDraftByTopic] = useState<Record<number, string>>({});
  const [openAddNoteByTopic, setOpenAddNoteByTopic] = useState<Record<number, boolean>>({});
  const [savingNoteTopicId, setSavingNoteTopicId] = useState<number | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  // Modal states
  const [isJourneyEditOpen, setIsJourneyEditOpen] = useState(false);
  const [isPhaseModalOpen, setIsPhaseModalOpen] = useState(false);
  const [editingPhase, setEditingPhase] = useState<FullSection | null>(null);
  const [targetSectionIdForTopic, setTargetSectionIdForTopic] = useState<number | null>(null);
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);

  const applyDefaultPhaseExpansion = useCallback(
    (data: FullJourney) => {
      if (hasInitializedExpansion) return;
      const statuses = classifyPhaseStatuses(data.sections);
      const next: Record<number, boolean> = {};
      for (const sec of data.sections) {
        next[sec.id] = statuses[sec.id] === 'current';
      }
      if (data.sections.length > 0 && !Object.values(next).some(Boolean)) {
        next[data.sections[0].id] = true;
      }
      setExpandedPhases(next);
      setHasInitializedExpansion(true);
    },
    [hasInitializedExpansion]
  );

  const refreshJourneyData = useCallback(async () => {
    try {
      const data = await journeyService.getFullJourney(journeyId);
      setFullJourney(data);
      applyDefaultPhaseExpansion(data);
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to refresh journey overview.'
      );
    }
  }, [journeyId, applyDefaultPhaseExpansion]);

  useEffect(() => {
    let isCancelled = false;

    async function fetchData() {
      try {
        const data = await journeyService.getFullJourney(journeyId);
        if (isCancelled) return;
        setFullJourney(data);
        const statuses = classifyPhaseStatuses(data.sections);
        const initial: Record<number, boolean> = {};
        for (const sec of data.sections) {
          initial[sec.id] = statuses[sec.id] === 'current';
        }
        if (data.sections.length > 0 && !Object.values(initial).some(Boolean)) {
          initial[data.sections[0].id] = true;
        }
        setExpandedPhases(initial);
        setHasInitializedExpansion(true);
      } catch (err: unknown) {
        if (!isCancelled) {
          setErrorBanner(
            err instanceof ApiError ? err.userMessage : 'Failed to load journey overview.'
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    if (!Number.isNaN(journeyId) && journeyId > 0) {
      void fetchData();
    } else {
      queueMicrotask(() => {
        if (!isCancelled) {
          setErrorBanner('Invalid journey ID specified.');
          setIsLoading(false);
        }
      });
    }

    return () => {
      isCancelled = true;
    };
  }, [journeyId]);

  const sections = useMemo(() => fullJourney?.sections ?? [], [fullJourney]);
  const phaseStatuses = useMemo(() => classifyPhaseStatuses(sections), [sections]);
  const projectHighlights = useMemo(() => extractProjectHighlights(sections), [sections]);
  const allItems = useMemo(() => sections.flatMap((sec) => sec.items), [sections]);

  const togglePhaseExpand = (sectionId: number) => {
    setExpandedPhases((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  };

  const handleJumpToPhase = (sectionId: number) => {
    setExpandedPhases((prev) => ({ ...prev, [sectionId]: true }));
    requestAnimationFrame(() => {
      const target = document.getElementById(`phase-${sectionId}`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  };

  const setAllPhasesExpanded = (expand: boolean) => {
    const next: Record<number, boolean> = {};
    for (const sec of sections) {
      next[sec.id] = expand;
    }
    setExpandedPhases(next);
  };

  const toggleTopicPanel = (topic: FullTopicItem) => {
    setExpandedTopics((prev) => ({ ...prev, [topic.id]: !prev[topic.id] }));
  };

  const toggleNotesCollapse = (topic: FullTopicItem) => {
    const willOpen = !expandedNotes[topic.id];
    setExpandedNotes((prev) => ({ ...prev, [topic.id]: willOpen }));
    if (willOpen && topic.notes.length === 0) {
      setLoadingNotesTopicIds((prev) => ({ ...prev, [topic.id]: true }));
      void noteService
        .listNotes(topic.id)
        .then(() => refreshJourneyData())
        .finally(() =>
          setLoadingNotesTopicIds((prev) => ({ ...prev, [topic.id]: false }))
        );
    }
  };

  const handleDeleteJourney = async () => {
    if (!fullJourney) return;
    const msg = getDestructiveConfirmMessage(
      'learning journey',
      fullJourney.title,
      fullJourney.progress.completed_topics,
      'completed modules/projects'
    );
    if (!confirm(msg)) return;
    try {
      await journeyService.deleteJourney(fullJourney.id);
      router.push('/journeys');
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to delete journey.'
      );
    }
  };

  const handleMovePhase = async (phaseIdx: number, direction: 'up' | 'down') => {
    const updates = computeReorderUpdates(sections, phaseIdx, direction);
    if (updates.length === 0) return;
    try {
      await Promise.all(
        updates.map((u) => sectionService.updateSection(u.id, { order: u.order }))
      );
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to reorder phases.'
      );
    }
  };

  const handleDeleteSection = async (section: FullSection) => {
    const msg = getDestructiveConfirmMessage(
      'phase',
      section.title,
      section.progress.completed_topics,
      'completed learning items'
    );
    if (!confirm(msg)) return;
    try {
      await sectionService.deleteSection(section.id);
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to delete phase.'
      );
    }
  };

  const handleMoveItem = async (
    section: FullSection,
    itemIdx: number,
    direction: 'up' | 'down'
  ) => {
    const updates = computeReorderUpdates(section.items, itemIdx, direction);
    if (updates.length === 0) return;
    try {
      await Promise.all(
        updates.map((u) => topicService.updateTopic(u.id, { order: u.order }))
      );
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to reorder learning items.'
      );
    }
  };

  const handleToggleTopicCompletion = async (topic: Topic) => {
    try {
      if (topic.is_completed) {
        await topicService.markPending(topic.id);
      } else {
        await topicService.markCompleted(topic.id);
      }
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to toggle completion status.'
      );
    }
  };

  const handleDeleteTopic = async (item: FullTopicItem) => {
    const completedSub =
      item.item_type === 'project'
        ? item.requirements.filter((r) => r.is_completed).length
        : item.objectives.filter((o) => o.is_completed).length;
    const affected = completedSub > 0 ? completedSub : item.is_completed ? 1 : 0;
    const msg = getDestructiveConfirmMessage(
      item.item_type === 'project' ? 'project' : 'learning module',
      item.title,
      affected,
      completedSub > 0 ? 'completed checkpoints' : 'completed item'
    );
    if (!confirm(msg)) return;
    try {
      await topicService.deleteTopic(item.id);
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to delete learning item.'
      );
    }
  };

  // ==================== NOTE ACTIONS ====================

  const handleCreateNote = async (topicId: number, e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const draft = (noteDraftByTopic[topicId] ?? '').trim();
    if (!draft) return;

    setSavingNoteTopicId(topicId);
    try {
      await noteService.createNote({ topic_id: topicId, content: draft });
      setNoteDraftByTopic((prev) => ({ ...prev, [topicId]: '' }));
      setOpenAddNoteByTopic((prev) => ({ ...prev, [topicId]: false }));
      setExpandedNotes((prev) => ({ ...prev, [topicId]: true }));
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Failed to save note.');
    } finally {
      setSavingNoteTopicId(null);
    }
  };

  const handleUpdateNote = async (topicId: number, noteId: number) => {
    if (!editingNoteContent.trim()) return;
    setSavingNoteTopicId(topicId);
    try {
      await noteService.updateNote(noteId, { content: editingNoteContent.trim() });
      setEditingNoteId(null);
      setEditingNoteContent('');
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Failed to update note.');
    } finally {
      setSavingNoteTopicId(null);
    }
  };

  const handleDeleteNote = async (topicId: number, noteId: number) => {
    try {
      await noteService.deleteNote(noteId);
      if (editingNoteId === noteId) {
        setEditingNoteId(null);
        setEditingNoteContent('');
      }
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Failed to delete note.');
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="h-10 w-64 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl animate-pulse" />
        <div className="h-44 w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl animate-pulse" />
        <div className="h-52 w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!fullJourney) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-[var(--text-main)]">
          Learning Journey Not Found
        </h2>
        <p className="text-sm text-[var(--text-muted)]">
          {errorBanner || 'The requested learning journey does not exist or you do not have access.'}
        </p>
        <Link
          href="/journeys"
          className="inline-flex items-center px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold"
        >
          Back to Journeys
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-7 pb-12">
      <header className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div className="space-y-2 min-w-0 max-w-3xl">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center flex-wrap gap-1.5 text-xs text-[var(--text-muted)]"
          >
            <Link href="/journeys" className="hover:text-[var(--text-main)] font-medium transition-colors">
              Journeys
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-[var(--text-main)] font-medium break-words">
              {fullJourney.title}
            </span>
          </nav>

          <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[var(--text-main)] break-words">
            {fullJourney.title}
          </h1>

          {fullJourney.description && (
            <p className="text-sm text-[var(--text-muted)] leading-relaxed break-words">
              {fullJourney.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsJourneyEditOpen(true)}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
          >
            Edit Journey
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingPhase(null);
              setIsPhaseModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M12 4v16m8-8H4" />
            </svg>
            <span>Add Phase</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteJourney()}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:border-rose-200 dark:hover:border-rose-900/60 text-xs font-medium text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
          >
            Delete
          </button>
        </div>
      </header>

      {errorBanner && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="font-semibold hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <JourneyOverviewHero
        journey={fullJourney}
        projectHighlights={projectHighlights}
        onJumpToPhase={handleJumpToPhase}
      />

      {sections.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-[var(--text-main)] mr-2">
              Learning path
            </h2>
            <div className="flex items-center gap-1.5" role="group" aria-label="Filter items">
              {(
                [
                  { value: 'all', label: `All (${allItems.length})` },
                  {
                    value: 'pending',
                    label: `Remaining (${allItems.filter((t) => !t.is_completed).length})`,
                  },
                  {
                    value: 'completed',
                    label: `Completed (${allItems.filter((t) => t.is_completed).length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setTopicFilter(tab.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    topicFilter === tab.value
                      ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                      : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAllPhasesExpanded(true)}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
            >
              Expand all
            </button>
            <button
              type="button"
              onClick={() => setAllPhasesExpanded(false)}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
            >
              Collapse all
            </button>
          </div>
        </div>
      )}

      {sections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] py-14 px-6 text-center space-y-3">
          <h3 className="text-base font-semibold text-[var(--text-main)]">
            No learning phases yet
          </h3>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
            Organize this roadmap into ordered phases with study modules, checklists, and practical projects.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingPhase(null);
              setIsPhaseModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
          >
            Create First Phase
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((section, idx) => (
            <JourneyPhaseCard
              key={section.id}
              journeyId={journeyId}
              section={section}
              phaseIndex={idx}
              status={phaseStatuses[section.id] ?? 'upcoming'}
              isExpanded={Boolean(expandedPhases[section.id])}
              isLast={idx === sections.length - 1}
              canMoveUp={idx > 0}
              canMoveDown={idx < sections.length - 1}
              topicFilter={topicFilter}
              expandedTopics={expandedTopics}
              expandedNotes={expandedNotes}
              loadingNotesTopicIds={loadingNotesTopicIds}
              openAddNoteByTopic={openAddNoteByTopic}
              noteDraftByTopic={noteDraftByTopic}
              savingNoteTopicId={savingNoteTopicId}
              editingNoteId={editingNoteId}
              editingNoteContent={editingNoteContent}
              onToggleSectionExpand={togglePhaseExpand}
              onAddTopic={(secId) => {
                setTargetSectionIdForTopic(secId);
                setEditingTopic(null);
              }}
              onRenameSection={(sec) => {
                setEditingPhase(sec);
                setIsPhaseModalOpen(true);
              }}
              onDeleteSection={(sec) => void handleDeleteSection(sec)}
              onMovePhase={(pIdx, dir) => void handleMovePhase(pIdx, dir)}
              onMoveItem={(sec, iIdx, dir) => void handleMoveItem(sec, iIdx, dir)}
              onToggleTopicCompletion={(topic) => void handleToggleTopicCompletion(topic)}
              onToggleTopicPanel={toggleTopicPanel}
              onToggleNotesCollapse={toggleNotesCollapse}
              onOpenRenameTopic={(topic) => {
                setEditingTopic(topic);
                setTargetSectionIdForTopic(topic.section_id);
              }}
              onDeleteTopic={(item) => void handleDeleteTopic(item)}
              onSetOpenAddNote={(topicId, updater) =>
                setOpenAddNoteByTopic((prev) => ({
                  ...prev,
                  [topicId]: updater(Boolean(prev[topicId])),
                }))
              }
              onStartEditNote={(note: Note) => {
                setEditingNoteId(note.id);
                setEditingNoteContent(note.content);
              }}
              onCancelEditNote={() => {
                setEditingNoteId(null);
                setEditingNoteContent('');
              }}
              onChangeEditingNoteContent={setEditingNoteContent}
              onUpdateNote={(topicId, noteId) => void handleUpdateNote(topicId, noteId)}
              onDeleteNote={(topicId, noteId) => void handleDeleteNote(topicId, noteId)}
              onChangeNoteDraft={(topicId, val) =>
                setNoteDraftByTopic((prev) => ({ ...prev, [topicId]: val }))
              }
              onCreateNote={(topicId, e) => void handleCreateNote(topicId, e)}
            />
          ))}
        </div>
      )}

      {isJourneyEditOpen && (
        <EditJourneyModal
          journey={fullJourney}
          onClose={() => setIsJourneyEditOpen(false)}
          onSaved={refreshJourneyData}
        />
      )}

      {isPhaseModalOpen && (
        <EditPhaseModal
          journeyId={journeyId}
          defaultOrder={sections.length + 1}
          section={editingPhase}
          onClose={() => {
            setIsPhaseModalOpen(false);
            setEditingPhase(null);
          }}
          onSaved={async (createdSectionId) => {
            if (createdSectionId) {
              setExpandedPhases((prev) => ({ ...prev, [createdSectionId]: true }));
            }
            await refreshJourneyData();
          }}
        />
      )}

      {(targetSectionIdForTopic !== null || editingTopic !== null) && (
        <EditLearningItemModal
          sectionId={targetSectionIdForTopic ?? editingTopic?.section_id ?? 1}
          defaultOrder={
            (sections.find((s) => s.id === (targetSectionIdForTopic ?? editingTopic?.section_id))?.items.length ?? 0) + 1
          }
          item={editingTopic}
          onClose={() => {
            setTargetSectionIdForTopic(null);
            setEditingTopic(null);
          }}
          onSaved={async () => {
            if (targetSectionIdForTopic) {
              setExpandedPhases((prev) => ({ ...prev, [targetSectionIdForTopic]: true }));
            }
            await refreshJourneyData();
          }}
        />
      )}
    </div>
  );
}

function JourneyDetailPageInner({ params }: JourneyDetailPageProps) {
  const unwrappedParams = use(params);
  const journeyId = parseInt(unwrappedParams.id, 10);

  return (
    <ProtectedRoute>
      <AppLayout>
        <JourneyDetailContent journeyId={journeyId} />
      </AppLayout>
    </ProtectedRoute>
  );
}

export default function JourneyDetailPage({ params }: JourneyDetailPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg-page)] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
        </div>
      }
    >
      <JourneyDetailPageInner params={params} />
    </Suspense>
  );
}
