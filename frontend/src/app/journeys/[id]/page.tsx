'use client';

import React, { Suspense, use, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { JourneyOverviewHero } from '@/components/journeys/JourneyOverviewHero';
import { JourneyPhaseCard } from '@/components/journeys/JourneyPhaseCard';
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
  FullJourney,
  FullSection,
  FullTopicItem,
  LearningItemType,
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

  // Expanded phase & item drawer states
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

  // Journey Edit Modal state
  const [isJourneyEditOpen, setIsJourneyEditOpen] = useState(false);
  const [journeyTitleInput, setJourneyTitleInput] = useState('');
  const [journeyDescInput, setJourneyDescInput] = useState('');
  const [journeyDurationInput, setJourneyDurationInput] = useState('');
  const [journeyScheduleInput, setJourneyScheduleInput] = useState('');

  // Phase / Section Modal & Form states
  const [isSectionModalOpen, setIsSectionModalOpen] = useState(false);
  const [editingSection, setEditingSection] = useState<FullSection | null>(null);
  const [sectionTitleInput, setSectionTitleInput] = useState('');
  const [sectionDurationInput, setSectionDurationInput] = useState('');
  const [sectionWhyInput, setSectionWhyInput] = useState('');

  // Learning Item / Topic Modal & Form states
  const [targetSectionIdForTopic, setTargetSectionIdForTopic] = useState<number | null>(null);
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);
  const [topicTitleInput, setTopicTitleInput] = useState('');
  const [topicTypeInput, setTopicTypeInput] = useState<LearningItemType>('module');

  const [isActionLoading, setIsActionLoading] = useState(false);

  const applyDefaultPhaseExpansion = useCallback(
    (data: FullJourney, forceReset = false) => {
      if (hasInitializedExpansion && !forceReset) return;
      const statuses = classifyPhaseStatuses(data.sections);
      const next: Record<number, boolean> = {};
      for (const sec of data.sections) {
        next[sec.id] = statuses[sec.id] === 'current';
      }
      // If all phases completed or no current exists, expand the first phase so content isn't hidden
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

  const allItems = useMemo(
    () => sections.flatMap((sec) => sec.items),
    [sections]
  );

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
    setExpandedTopics((prev) => ({
      ...prev,
      [topic.id]: !prev[topic.id],
    }));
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

  // ==================== JOURNEY ACTIONS ====================

  const handleSaveJourneyEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullJourney || !journeyTitleInput.trim()) return;
    setIsActionLoading(true);
    try {
      await journeyService.updateJourney(fullJourney.id, {
        title: journeyTitleInput.trim(),
        description: journeyDescInput.trim(),
        estimated_duration: journeyDurationInput.trim(),
        weekly_study_schedule: journeyScheduleInput.trim(),
      });
      setIsJourneyEditOpen(false);
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to update journey.'
      );
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDeleteJourney = async () => {
    if (!fullJourney) return;
    if (!confirm(`Delete "${fullJourney.title}" and all its phases, modules, and notes?`)) return;
    setIsActionLoading(true);
    try {
      await journeyService.deleteJourney(fullJourney.id);
      router.push('/journeys');
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to delete journey.'
      );
      setIsActionLoading(false);
    }
  };

  // ==================== PHASE / SECTION ACTIONS ====================

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sectionTitleInput.trim()) return;
    setIsActionLoading(true);
    try {
      if (editingSection) {
        await sectionService.updateSection(editingSection.id, {
          title: sectionTitleInput.trim(),
          duration: sectionDurationInput.trim(),
          why_it_matters: sectionWhyInput.trim(),
        });
      } else {
        const created = await sectionService.createSection({
          journey_id: journeyId,
          title: sectionTitleInput.trim(),
          order: sections.length + 1,
          duration: sectionDurationInput.trim(),
          why_it_matters: sectionWhyInput.trim(),
        });
        setExpandedPhases((prev) => ({ ...prev, [created.id]: true }));
      }
      setIsSectionModalOpen(false);
      setEditingSection(null);
      setSectionTitleInput('');
      setSectionDurationInput('');
      setSectionWhyInput('');
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to save phase.'
      );
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDeleteSection = async (sectionId: number) => {
    if (!confirm('Delete this phase and all items inside it?')) return;
    try {
      await sectionService.deleteSection(sectionId);
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to delete phase.'
      );
    }
  };

  // ==================== TOPIC / MODULE / PROJECT ACTIONS ====================

  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicTitleInput.trim()) return;
    setIsActionLoading(true);
    try {
      if (editingTopic) {
        await topicService.updateTopic(editingTopic.id, {
          title: topicTitleInput.trim(),
          item_type: topicTypeInput,
        });
      } else if (targetSectionIdForTopic) {
        const targetSec = sections.find((s) => s.id === targetSectionIdForTopic);
        const nextOrder = (targetSec?.items.length ?? 0) + 1;
        await topicService.createTopic({
          section_id: targetSectionIdForTopic,
          title: topicTitleInput.trim(),
          item_type: topicTypeInput,
          order: nextOrder,
        });
        setExpandedPhases((prev) => ({ ...prev, [targetSectionIdForTopic]: true }));
      }
      setTargetSectionIdForTopic(null);
      setEditingTopic(null);
      setTopicTitleInput('');
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to save learning item.'
      );
    } finally {
      setIsActionLoading(false);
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

  const handleDeleteTopic = async (topicId: number) => {
    if (!confirm('Delete this learning item and its notes?')) return;
    try {
      await topicService.deleteTopic(topicId);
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
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to save note.'
      );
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
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to update note.'
      );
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
      setErrorBanner(
        err instanceof ApiError ? err.userMessage : 'Failed to delete note.'
      );
    }
  };

  // ==================== RENDER ====================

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
      {/* Top Breadcrumb & Title Header */}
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
            onClick={() => {
              setJourneyTitleInput(fullJourney.title);
              setJourneyDescInput(fullJourney.description || '');
              setJourneyDurationInput(fullJourney.estimated_duration || '');
              setJourneyScheduleInput(fullJourney.weekly_study_schedule || '');
              setIsJourneyEditOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
          >
            Edit Journey
          </button>
          <button
            type="button"
            onClick={() => {
              setSectionTitleInput('');
              setSectionDurationInput('');
              setSectionWhyInput('');
              setEditingSection(null);
              setIsSectionModalOpen(true);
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

      {/* Error Banner */}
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

      {/* Journey Overview Hero Dashboard */}
      <JourneyOverviewHero
        journey={fullJourney}
        projectHighlights={projectHighlights}
        onJumpToPhase={handleJumpToPhase}
      />

      {/* Ordered Phase Controls & Filter */}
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

      {/* Ordered Phase Timeline */}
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
              setSectionTitleInput('');
              setSectionDurationInput('');
              setSectionWhyInput('');
              setEditingSection(null);
              setIsSectionModalOpen(true);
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
                setTopicTitleInput('');
                setTopicTypeInput('module');
              }}
              onRenameSection={(sec) => {
                setEditingSection(sec);
                setSectionTitleInput(sec.title);
                setSectionDurationInput(sec.duration || '');
                setSectionWhyInput(sec.why_it_matters || '');
                setIsSectionModalOpen(true);
              }}
              onDeleteSection={(secId) => void handleDeleteSection(secId)}
              onToggleTopicCompletion={(topic) => void handleToggleTopicCompletion(topic)}
              onToggleTopicPanel={toggleTopicPanel}
              onToggleNotesCollapse={toggleNotesCollapse}
              onOpenRenameTopic={(topic) => {
                setEditingTopic(topic);
                setTopicTitleInput(topic.title);
                setTopicTypeInput(topic.item_type || 'module');
              }}
              onDeleteTopic={(topicId) => void handleDeleteTopic(topicId)}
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

      {/* Edit Journey Modal */}
      {isJourneyEditOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsJourneyEditOpen(false);
          }}
        >
          <div className="w-full max-w-md max-h-[85dvh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden">
            <div className="shrink-0 px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-[var(--text-main)]">Edit Journey</h3>
              <button
                type="button"
                onClick={() => setIsJourneyEditOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[var(--text-main)] cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleSaveJourneyEdit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Journey Title *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={journeyTitleInput}
                    onChange={(e) => setJourneyTitleInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={journeyDescInput}
                    onChange={(e) => setJourneyDescInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-sm resize-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                      Estimated Duration
                    </label>
                    <input
                      type="text"
                      maxLength={150}
                      placeholder="e.g. 8 weeks"
                      value={journeyDurationInput}
                      onChange={(e) => setJourneyDurationInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                      Weekly Schedule
                    </label>
                    <input
                      type="text"
                      maxLength={500}
                      placeholder="e.g. 6 hrs/week"
                      value={journeyScheduleInput}
                      onChange={(e) => setJourneyScheduleInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs"
                    />
                  </div>
                </div>
              </div>
              <div className="shrink-0 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsJourneyEditOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isActionLoading || !journeyTitleInput.trim()}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isActionLoading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Phase Modal */}
      {isSectionModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsSectionModalOpen(false);
              setEditingSection(null);
            }
          }}
        >
          <div className="w-full max-w-md max-h-[85dvh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden">
            <div className="shrink-0 px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-[var(--text-main)]">
                {editingSection ? 'Edit Phase' : 'Create Phase'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsSectionModalOpen(false);
                  setEditingSection(null);
                }}
                aria-label="Close modal"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-main)] cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleSaveSection} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Phase Title *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={sectionTitleInput}
                    onChange={(e) => setSectionTitleInput(e.target.value)}
                    placeholder="e.g. Phase 1: Core Foundations"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Duration or Week Range
                  </label>
                  <input
                    type="text"
                    maxLength={150}
                    value={sectionDurationInput}
                    onChange={(e) => setSectionDurationInput(e.target.value)}
                    placeholder="e.g. Weeks 1-3"
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Why It Matters / Focus
                  </label>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={sectionWhyInput}
                    onChange={(e) => setSectionWhyInput(e.target.value)}
                    placeholder="Short explanation of what this phase unlocks..."
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs resize-none"
                  />
                </div>
              </div>
              <div className="shrink-0 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsSectionModalOpen(false);
                    setEditingSection(null);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isActionLoading || !sectionTitleInput.trim()}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isActionLoading ? 'Saving...' : editingSection ? 'Save Phase' : 'Add Phase'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Topic / Module / Project Modal */}
      {(targetSectionIdForTopic || editingTopic) && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setTargetSectionIdForTopic(null);
              setEditingTopic(null);
            }
          }}
        >
          <div className="w-full max-w-md max-h-[85dvh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden">
            <div className="shrink-0 px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-[var(--text-main)]">
                {editingTopic ? 'Edit Learning Item' : 'Add Learning Item'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setTargetSectionIdForTopic(null);
                  setEditingTopic(null);
                }}
                aria-label="Close modal"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-main)] cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleSaveTopic} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Item Type
                  </label>
                  <select
                    value={topicTypeInput}
                    onChange={(e) => setTopicTypeInput(e.target.value as LearningItemType)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs"
                  >
                    <option value="module">Learning Module</option>
                    <option value="project">Practical Project</option>
                    <option value="topic">Topic</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Title *
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={100}
                    value={topicTitleInput}
                    onChange={(e) => setTopicTitleInput(e.target.value)}
                    placeholder="e.g. Coroutines, Tasks, and Event Loops"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-sm resize-none"
                  />
                </div>
              </div>
              <div className="shrink-0 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTargetSectionIdForTopic(null);
                    setEditingTopic(null);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isActionLoading || !topicTitleInput.trim()}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isActionLoading ? 'Saving...' : editingTopic ? 'Save Item' : 'Add Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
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
