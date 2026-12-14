'use client';

import React, { Suspense, use, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { journeyService } from '@/services/api/journeys';
import { sectionService } from '@/services/api/sections';
import { topicService } from '@/services/api/topics';
import { noteService } from '@/services/api/notes';
import { progressService } from '@/services/api/progress';
import { Journey, Note, Section, Topic } from '@/types/journey';
import { JourneyProgress } from '@/types/progress';
import { ApiError } from '@/services/api/errors';

interface JourneyDetailPageProps {
  params: Promise<{ id: string }>;
}

type TopicFilter = 'all' | 'pending' | 'completed';

function JourneyDetailContent({ journeyId }: { journeyId: number }) {
  const router = useRouter();

  // Core data states
  const [journey, setJourney] = useState<Journey | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [topicsBySection, setTopicsBySection] = useState<Record<number, Topic[]>>({});
  const [notesByTopic, setNotesByTopic] = useState<Record<number, Note[]>>({});
  const [progress, setProgress] = useState<JourneyProgress | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Collapsible section, topic details, and inline notes states
  const [collapsedSections, setCollapsedSections] = useState<Record<number, boolean>>({});
  const [expandedTopics, setExpandedTopics] = useState<Record<number, boolean>>({});
  const [expandedNotes, setExpandedNotes] = useState<Record<number, boolean>>({});
  const [loadingNotesTopicIds, setLoadingNotesTopicIds] = useState<Record<number, boolean>>({});
  const [topicFilter, setTopicFilter] = useState<TopicFilter>('all');

  // Inline note creation & editing keyed per topic/note
  const [noteDraftByTopic, setNoteDraftByTopic] = useState<Record<number, string>>({});
  const [openAddNoteByTopic, setOpenAddNoteByTopic] = useState<Record<number, boolean>>({});
  const [savingNoteTopicId, setSavingNoteTopicId] = useState<number | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  // Journey Edit Modal state
  const [isJourneyEditOpen, setIsJourneyEditOpen] = useState(false);
  const [journeyTitleInput, setJourneyTitleInput] = useState('');
  const [journeyDescInput, setJourneyDescInput] = useState('');

  // Section Modal & Form states
  const [isSectionModalOpen, setIsSectionModalOpen] = useState(false);
  const [editingSection, setEditingSection] = useState<Section | null>(null);
  const [sectionTitleInput, setSectionTitleInput] = useState('');

  // Topic Modal & Form states
  const [targetSectionIdForTopic, setTargetSectionIdForTopic] = useState<number | null>(null);
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);
  const [topicTitleInput, setTopicTitleInput] = useState('');

  const [isActionLoading, setIsActionLoading] = useState(false);

  const loadNotesForTopic = useCallback(async (topicId: number) => {
    setLoadingNotesTopicIds((prev) => ({ ...prev, [topicId]: true }));
    try {
      const data = await noteService.listNotes(topicId);
      setNotesByTopic((prev) => ({ ...prev, [topicId]: data }));
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Failed to load topic notes.');
    } finally {
      setLoadingNotesTopicIds((prev) => ({ ...prev, [topicId]: false }));
    }
  }, []);

  const refreshJourneyData = useCallback(async () => {
    try {
      const [j, s, p] = await Promise.all([
        journeyService.getJourney(journeyId),
        sectionService.listSections(journeyId),
        progressService.getJourneyProgress(journeyId).catch(() => null),
      ]);
      setJourney(j);
      setSections(s);
      setProgress(p);

      const topicsEntries = await Promise.all(
        s.map(async (sec) => {
          const tList = await topicService.listTopics(sec.id);
          return [sec.id, tList] as const;
        })
      );
      const topicsMap: Record<number, Topic[]> = {};
      const allTopics: Topic[] = [];
      for (const [secId, tList] of topicsEntries) {
        topicsMap[secId] = tList;
        allTopics.push(...tList);
      }
      setTopicsBySection(topicsMap);

      const notesEntries = await Promise.all(
        allTopics.map(async (t) => {
          const nList = await noteService.listNotes(t.id).catch(() => null);
          return [t.id, nList] as const;
        })
      );
      setNotesByTopic((prev) => {
        const next = { ...prev };
        for (const [tId, nList] of notesEntries) {
          if (nList !== null) next[tId] = nList;
        }
        return next;
      });
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Failed to refresh journey details.');
    }
  }, [journeyId]);

  useEffect(() => {
    let isCancelled = false;

    async function fetchData() {
      try {
        const [j, s, p] = await Promise.all([
          journeyService.getJourney(journeyId),
          sectionService.listSections(journeyId),
          progressService.getJourneyProgress(journeyId).catch(() => null),
        ]);
        if (isCancelled) return;
        setJourney(j);
        setSections(s);
        setProgress(p);

        const topicsEntries = await Promise.all(
          s.map(async (sec) => {
            const tList = await topicService.listTopics(sec.id);
            return [sec.id, tList] as const;
          })
        );
        if (isCancelled) return;

        const topicsMap: Record<number, Topic[]> = {};
        const allTopics: Topic[] = [];
        for (const [secId, tList] of topicsEntries) {
          topicsMap[secId] = tList;
          allTopics.push(...tList);
        }
        setTopicsBySection(topicsMap);

        const notesEntries = await Promise.all(
          allTopics.map(async (t) => {
            const nList = await noteService.listNotes(t.id).catch(() => []);
            return [t.id, nList] as const;
          })
        );
        if (isCancelled) return;

        const notesMap: Record<number, Note[]> = {};
        for (const [tId, nList] of notesEntries) {
          notesMap[tId] = nList;
        }
        setNotesByTopic(notesMap);
      } catch (err: unknown) {
        if (!isCancelled) {
          setErrorBanner(
            err instanceof ApiError ? err.userMessage : 'Failed to load journey details.'
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    fetchData();
    return () => {
      isCancelled = true;
    };
  }, [journeyId]);

  // All topics flat list for bulk controls
  const allTopicsList = useMemo(
    () => sections.flatMap((sec) => topicsBySection[sec.id] || []),
    [sections, topicsBySection]
  );

  const anySectionExpanded = sections.some((sec) => !collapsedSections[sec.id]);
  const anyNotesExpanded = allTopicsList.some((t) => expandedNotes[t.id]);

  const toggleSectionCollapse = (sectionId: number) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  };

  const toggleAllSections = (expand: boolean) => {
    const next: Record<number, boolean> = {};
    for (const sec of sections) {
      next[sec.id] = !expand;
    }
    setCollapsedSections(next);
  };

  const toggleTopicPanel = (topic: Topic) => {
    const isCurrentlyOpen = Boolean(expandedTopics[topic.id] || expandedNotes[topic.id]);
    const willOpen = !isCurrentlyOpen;
    setExpandedTopics((prev) => ({ ...prev, [topic.id]: willOpen }));
    setExpandedNotes((prev) => ({ ...prev, [topic.id]: willOpen }));
    if (willOpen && !(topic.id in notesByTopic)) {
      void loadNotesForTopic(topic.id);
    }
  };

  const toggleNotesCollapse = (topic: Topic) => {
    const isCurrentlyOpen = Boolean(expandedNotes[topic.id]);
    const willOpen = !isCurrentlyOpen;
    setExpandedNotes((prev) => ({ ...prev, [topic.id]: willOpen }));
    if (!willOpen) {
      setExpandedTopics((prev) => ({ ...prev, [topic.id]: false }));
      setOpenAddNoteByTopic((prev) => ({ ...prev, [topic.id]: false }));
    }
    if (willOpen && !(topic.id in notesByTopic)) {
      void loadNotesForTopic(topic.id);
    }
  };

  const toggleAllNotes = (open: boolean) => {
    const nextNotes: Record<number, boolean> = {};
    const nextSections: Record<number, boolean> = { ...collapsedSections };

    if (open) {
      for (const sec of sections) {
        nextSections[sec.id] = false;
      }
      for (const t of allTopicsList) {
        nextNotes[t.id] = true;
      }
      setCollapsedSections(nextSections);
    } else {
      setExpandedTopics({});
      setOpenAddNoteByTopic({});
    }
    setExpandedNotes(nextNotes);
  };

  // Journey handlers
  const handleSaveJourneyEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!journeyTitleInput.trim()) return;
    setIsActionLoading(true);
    try {
      await journeyService.updateJourney(journeyId, {
        title: journeyTitleInput.trim(),
        description: journeyDescInput.trim(),
      });
      setIsJourneyEditOpen(false);
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Failed to update journey.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDeleteJourney = async () => {
    if (!confirm('Are you sure you want to delete this entire journey? This cannot be undone.')) return;
    try {
      await journeyService.deleteJourney(journeyId);
      router.push('/journeys');
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Failed to delete journey.');
    }
  };

  // Section handlers
  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sectionTitleInput.trim()) return;
    setIsActionLoading(true);
    try {
      if (editingSection) {
        await sectionService.updateSection(editingSection.id, {
          title: sectionTitleInput.trim(),
        });
      } else {
        await sectionService.createSection({
          journey_id: journeyId,
          title: sectionTitleInput.trim(),
        });
      }
      setIsSectionModalOpen(false);
      setEditingSection(null);
      setSectionTitleInput('');
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Section operation failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDeleteSection = async (sectionId: number) => {
    if (!confirm('Delete this section and all its topics and notes?')) return;
    try {
      await sectionService.deleteSection(sectionId);
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Failed to delete section.');
    }
  };

  // Topic handlers
  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicTitleInput.trim()) return;
    setIsActionLoading(true);
    try {
      if (editingTopic) {
        await topicService.updateTopic(editingTopic.id, { title: topicTitleInput.trim() });
      } else if (targetSectionIdForTopic) {
        await topicService.createTopic({
          section_id: targetSectionIdForTopic,
          title: topicTitleInput.trim(),
        });
        // Ensure parent section is open when adding a topic
        setCollapsedSections((prev) => ({ ...prev, [targetSectionIdForTopic]: false }));
      }
      setTargetSectionIdForTopic(null);
      setEditingTopic(null);
      setTopicTitleInput('');
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Topic operation failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleToggleTopicCompletion = async (topic: Topic) => {
    const nextCompleted = !topic.is_completed;
    // Optimistic update in topic list
    setTopicsBySection((prev) => ({
      ...prev,
      [topic.section_id]: (prev[topic.section_id] || []).map((t) =>
        t.id === topic.id ? { ...t, is_completed: nextCompleted } : t
      ),
    }));

    try {
      if (topic.is_completed) {
        await topicService.markPending(topic.id);
      } else {
        await topicService.markCompleted(topic.id);
      }
      const p = await progressService.getJourneyProgress(journeyId).catch(() => null);
      if (p) setProgress(p);
    } catch (err: unknown) {
      // Revert optimistic update on failure
      setTopicsBySection((prev) => ({
        ...prev,
        [topic.section_id]: (prev[topic.section_id] || []).map((t) =>
          t.id === topic.id ? { ...t, is_completed: topic.is_completed } : t
        ),
      }));
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Failed to update topic status.');
    }
  };

  const handleDeleteTopic = async (topicId: number) => {
    if (!confirm('Delete this topic and all its notes?')) return;
    try {
      await topicService.deleteTopic(topicId);
      await refreshJourneyData();
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Failed to delete topic.');
    }
  };

  // Inline note handlers
  const handleCreateNote = async (topicId: number, e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const draft = (noteDraftByTopic[topicId] ?? '').trim();
    if (!draft) return;

    setSavingNoteTopicId(topicId);
    try {
      await noteService.createNote({
        topic_id: topicId,
        content: draft,
      });
      setNoteDraftByTopic((prev) => ({ ...prev, [topicId]: '' }));
      setOpenAddNoteByTopic((prev) => ({ ...prev, [topicId]: false }));
      setExpandedNotes((prev) => ({ ...prev, [topicId]: true }));
      await loadNotesForTopic(topicId);
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Failed to add note.');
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
      await loadNotesForTopic(topicId);
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Failed to update note.');
    } finally {
      setSavingNoteTopicId(null);
    }
  };

  const handleDeleteNote = async (topicId: number, noteId: number) => {
    if (!confirm('Delete this note?')) return;
    try {
      await noteService.deleteNote(noteId);
      await loadNotesForTopic(topicId);
    } catch (err: unknown) {
      setErrorBanner(err instanceof ApiError ? err.userMessage : 'Failed to delete note.');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse" aria-label="Loading roadmap">
        <div className="space-y-3 pb-6 border-b border-[var(--border-subtle)]">
          <div className="h-4 w-36 rounded bg-[var(--bg-subtle)]" />
          <div className="h-8 w-2/3 rounded-lg bg-[var(--bg-subtle)]" />
          <div className="h-4 w-1/2 rounded bg-[var(--bg-subtle)]" />
        </div>
        <div className="h-20 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
        <div className="space-y-4">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="h-48 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!journey) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-center py-14 px-6 space-y-4">
        <h2 className="text-base font-semibold text-rose-600 dark:text-rose-400">
          Journey not found
        </h2>
        <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
          This learning journey does not exist or you do not have permission to view it.
        </p>
        <Link
          href="/journeys"
          className="inline-flex items-center px-4 py-2 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--border-subtle)] text-xs font-semibold text-[var(--text-main)] transition-colors"
        >
          Back to Journeys
        </Link>
      </div>
    );
  }

  const totalTopicsCount = progress?.total_topics ?? allTopicsList.length;
  const completedTopicsCount =
    progress?.completed_topics ?? allTopicsList.filter((t) => t.is_completed).length;
  const progressPercentage =
    progress !== null
      ? Math.round(progress.percentage)
      : totalTopicsCount > 0
        ? Math.round((completedTopicsCount / totalTopicsCount) * 100)
        : 0;

  return (
    <div className="space-y-6">
      {/* Header & Breadcrumb */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 pb-6 border-b border-[var(--border-subtle)]">
        <div className="space-y-2 min-w-0">
          <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-xs text-[var(--text-muted)]">
            <Link href="/journeys" className="hover:text-[var(--text-main)] font-medium transition-colors">
              Journeys
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-[var(--text-main)] font-medium break-words">
              {journey.title}
            </span>
          </nav>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[var(--text-main)] break-words">
            {journey.title}
          </h1>

          {journey.description && (
            <p className="text-sm text-[var(--text-muted)] max-w-3xl leading-relaxed break-words">
              {journey.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setJourneyTitleInput(journey.title);
              setJourneyDescInput(journey.description || '');
              setIsJourneyEditOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
          >
            Edit Journey
          </button>
          <button
            type="button"
            onClick={() => {
              setSectionTitleInput('');
              setEditingSection(null);
              setIsSectionModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs font-semibold transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M12 4v16m8-8H4" />
            </svg>
            <span>Add Section</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteJourney}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:border-rose-200 dark:hover:border-rose-900/60 text-xs font-medium text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer"
          >
            Delete
          </button>
        </div>
      </div>

      {/* Journey Progress Card */}
      <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-[var(--text-muted)] tabular-nums">
            <span>
              <strong className="font-semibold text-[var(--text-main)]">{sections.length}</strong>{' '}
              {sections.length === 1 ? 'section' : 'sections'}
            </span>
            <span aria-hidden="true" className="text-[var(--border-strong)]">|</span>
            <span>
              <strong className="font-semibold text-[var(--text-main)]">{completedTopicsCount}</strong> of{' '}
              <strong className="font-semibold text-[var(--text-main)]">{totalTopicsCount}</strong> topics completed
            </span>
          </div>

          <span
            className={`text-xs font-semibold tabular-nums px-2.5 py-0.5 rounded-full ${
              progressPercentage === 100 && totalTopicsCount > 0
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'bg-[var(--bg-subtle)] text-[var(--text-main)]'
            }`}
          >
            {progressPercentage}% complete
          </span>
        </div>

        <div className="w-full h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-[width] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
            style={{ width: `${progressPercentage}%` }}
          />
        </div>
      </div>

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

      {/* Workspace Controls Bar: Topic Filters + Bulk Collapse/Expand */}
      {sections.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" role="group" aria-label="Filter topics">
            {(
              [
                { value: 'all', label: `All (${allTopicsList.length})` },
                {
                  value: 'pending',
                  label: `Remaining (${allTopicsList.filter((t) => !t.is_completed).length})`,
                },
                {
                  value: 'completed',
                  label: `Completed (${completedTopicsCount})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setTopicFilter(tab.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  topicFilter === tab.value
                    ? 'bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950'
                    : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => toggleAllSections(!anySectionExpanded)}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
            >
              {anySectionExpanded ? 'Collapse all sections' : 'Expand all sections'}
            </button>
            {allTopicsList.length > 0 && (
              <button
                type="button"
                onClick={() => toggleAllNotes(!anyNotesExpanded)}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
              >
                {anyNotesExpanded ? 'Close all notes' : 'Open all notes'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sections Accordion & Topic Hierarchy */}
      {sections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-12 text-center space-y-3">
          <h3 className="text-base font-semibold text-[var(--text-main)]">
            No sections in this journey yet
          </h3>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
            Organize this journey into milestone sections (such as &ldquo;Foundations&rdquo;, &ldquo;Core Systems&rdquo;, and &ldquo;Capstone Project&rdquo;).
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                setSectionTitleInput('');
                setEditingSection(null);
                setIsSectionModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
            >
              + Create First Section
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((sec, secIdx) => {
            const secTopics = topicsBySection[sec.id] || [];
            const visibleTopics =
              topicFilter === 'all'
                ? secTopics
                : topicFilter === 'pending'
                  ? secTopics.filter((t) => !t.is_completed)
                  : secTopics.filter((t) => t.is_completed);

            const secCompletedCount = secTopics.filter((t) => t.is_completed).length;
            const secPct =
              secTopics.length > 0 ? Math.round((secCompletedCount / secTopics.length) * 100) : 0;
            const isCollapsed = Boolean(collapsedSections[sec.id]);

            return (
              <section
                key={sec.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
              >
                {/* Section Header (Clickable Accordion Toggle + Inline Actions) */}
                <div className="px-4 sm:px-5 py-4 bg-[var(--bg-page)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleSectionCollapse(sec.id)}
                    className="flex items-start gap-3 text-left min-w-0 flex-1 group cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 w-6 h-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] group-hover:bg-[var(--bg-subtle)] inline-flex items-center justify-center shrink-0 text-[var(--text-muted)] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                        isCollapsed ? '' : 'rotate-90'
                      }`}
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M9 5l7 7-7 7" />
                      </svg>
                    </span>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm sm:text-base font-semibold text-[var(--text-main)] leading-snug break-words">
                          {sec.title}
                        </h2>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                        <span>
                          Section {secIdx + 1} · {secCompletedCount} of {secTopics.length}{' '}
                          {secTopics.length === 1 ? 'topic' : 'topics'} done
                        </span>
                        {secTopics.length > 0 && (
                          <div className="w-20 h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-[width] duration-300"
                              style={{ width: `${secPct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setTargetSectionIdForTopic(sec.id);
                        setEditingTopic(null);
                        setTopicTitleInput('');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
                    >
                      + Add Topic
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingSection(sec);
                        setSectionTitleInput(sec.title);
                        setIsSectionModalOpen(true);
                      }}
                      title="Rename section"
                      aria-label={`Rename section ${sec.title}`}
                      className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors cursor-pointer"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteSection(sec.id);
                      }}
                      title="Delete section"
                      aria-label={`Delete section ${sec.title}`}
                      className="p-1.5 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>

                {/* Collapsible Section Topics Area */}
                {!isCollapsed && (
                  <div className="border-t border-[var(--border-subtle)] p-4 sm:p-5 space-y-2.5">
                    {secTopics.length === 0 ? (
                      <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                        No topics in this section yet. Use &ldquo;+ Add Topic&rdquo; above to add one.
                      </div>
                    ) : visibleTopics.length === 0 ? (
                      <div className="py-5 text-center text-xs text-[var(--text-muted)]">
                        No {topicFilter} topics in this section.
                      </div>
                    ) : (
                      visibleTopics.map((topic) => {
                        const isTopicOpen = Boolean(expandedTopics[topic.id]);
                        const isNotesOpen = Boolean(expandedNotes[topic.id]);
                        const topicNotes = notesByTopic[topic.id] || [];
                        const isLoadingTopicNotes = Boolean(loadingNotesTopicIds[topic.id]);
                        const noteDraft = noteDraftByTopic[topic.id] ?? '';

                        return (
                          <div
                            key={topic.id}
                            className={`rounded-xl border transition-[border-color,background-color] duration-150 ${
                              topic.is_completed
                                ? 'bg-emerald-500/6 border-emerald-500/25'
                                : isTopicOpen || isNotesOpen
                                  ? 'bg-[var(--bg-page)] border-[var(--border-strong)]'
                                  : 'bg-[var(--bg-page)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            {/* Primary Topic Row (Click title/area to open topic info & notes) */}
                            <div className="flex items-start gap-3 p-3.5 sm:p-4">
                              <input
                                type="checkbox"
                                checked={topic.is_completed}
                                onChange={() => void handleToggleTopicCompletion(topic)}
                                aria-label={`Mark "${topic.title}" as ${topic.is_completed ? 'pending' : 'completed'}`}
                                className="mt-0.5 w-4 h-4 rounded text-emerald-600 bg-[var(--bg-surface)] border-[var(--border-strong)] focus:ring-emerald-500 cursor-pointer shrink-0"
                              />

                              {/* Pressable Topic Title & Inline Meta */}
                              <button
                                type="button"
                                aria-expanded={isTopicOpen}
                                onClick={() => toggleTopicPanel(topic)}
                                className="flex-1 min-w-0 text-left space-y-1.5 cursor-pointer group"
                              >
                                <p
                                  className={`text-xs sm:text-sm font-medium leading-relaxed break-words ${
                                    topic.is_completed
                                      ? 'line-through text-[var(--text-muted)]'
                                      : 'text-[var(--text-main)] group-hover:text-emerald-700 dark:group-hover:text-emerald-300'
                                  }`}
                                >
                                  {topic.title}
                                </p>

                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                                  <span>{isTopicOpen ? 'Hide details' : 'Tap to view details'}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                                    {topicNotes.length}{' '}
                                    {topicNotes.length === 1 ? 'note' : 'notes'}
                                  </span>
                                </div>
                              </button>

                              {/* Quick Assess + Revise + Notes Toggle + Topic Edit/Delete Controls */}
                              <div className="flex items-center gap-1 shrink-0">
                                {topic.is_completed && (
                                  <Link
                                    href={`/revision?targetType=topic&targetId=${topic.id}`}
                                    title={`Revise topic ${topic.title}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-[11px] font-medium text-emerald-800 dark:text-emerald-300 transition-colors"
                                  >
                                    <span>Revise</span>
                                  </Link>
                                )}
                                <Link
                                  href={`/topics/${topic.id}/assessment?journeyId=${journey.id}`}
                                  title={`Assess topic ${topic.title}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-emerald-600/40 hover:bg-emerald-500/8 text-[11px] font-medium text-[var(--text-main)] hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                                  </svg>
                                  <span>Assess</span>
                                </Link>

                                <button
                                  type="button"
                                  aria-expanded={isNotesOpen}
                                  onClick={() => toggleNotesCollapse(topic)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer ${
                                    isNotesOpen
                                      ? 'border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
                                  }`}
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                  </svg>
                                  <span>Notes ({topicNotes.length})</span>
                                  <svg
                                    className={`w-3 h-3 transition-transform duration-150 ${isNotesOpen ? 'rotate-180' : ''}`}
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    aria-hidden="true"
                                  >
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M19 9l-7 7-7-7" />
                                  </svg>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTopic(topic);
                                    setTopicTitleInput(topic.title);
                                  }}
                                  title="Rename topic"
                                  aria-label={`Rename topic ${topic.title}`}
                                  className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors cursor-pointer"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                  </svg>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => void handleDeleteTopic(topic.id)}
                                  title="Delete topic"
                                  aria-label={`Delete topic ${topic.title}`}
                                  className="p-1.5 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                  </svg>
                                </button>
                              </div>
                            </div>

                            {/* Expanded Topic Details Panel (Full Topic Info + Quick Actions) */}
                            {isTopicOpen && (
                              <div className="px-4 pb-3 pt-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3">
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${
                                        topic.is_completed
                                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                          : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                                      }`}
                                    >
                                      {topic.is_completed ? 'Completed' : 'In progress'}
                                    </span>
                                    <span className="text-[11px] text-[var(--text-muted)]">
                                      In {sec.title}
                                    </span>
                                  </div>
                                  <p className="text-sm font-medium text-[var(--text-main)] leading-relaxed break-words">
                                    {topic.title}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleTopicCompletion(topic)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] cursor-pointer ${
                                      topic.is_completed
                                        ? 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                    }`}
                                  >
                                    {topic.is_completed ? 'Mark as Pending' : 'Mark Complete'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleNotesCollapse(topic)}
                                    className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
                                  >
                                    {isNotesOpen ? 'Hide Notes' : 'Open Notes'}
                                  </button>
                                  <Link
                                    href={`/topics/${topic.id}/assessment?journeyId=${journey.id}`}
                                    className="px-3 py-1.5 rounded-lg border border-emerald-600/40 bg-emerald-500/10 hover:bg-emerald-500/15 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition-colors"
                                  >
                                    Take Assessment
                                  </Link>
                                </div>
                              </div>
                            )}

                            {/* Collapsible Inline Notes Panel Directly Under the Topic */}
                            {isNotesOpen && (
                              <div className="px-4 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <h4 className="text-xs font-semibold text-[var(--text-main)]">
                                      Study Notes ({topicNotes.length})
                                    </h4>
                                    {topicNotes.length > 0 && editingNoteId === null && (
                                      <span className="text-[11px] text-[var(--text-muted)]">
                                        Double-click a note to edit
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setOpenAddNoteByTopic((prev) => ({
                                          ...prev,
                                          [topic.id]: !prev[topic.id],
                                        }))
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-main)] transition-colors cursor-pointer"
                                    >
                                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
                                      </svg>
                                      <span>{openAddNoteByTopic[topic.id] ? 'Cancel add' : 'Add new note'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setExpandedNotes((prev) => ({ ...prev, [topic.id]: false }));
                                        setExpandedTopics((prev) => ({ ...prev, [topic.id]: false }));
                                        setOpenAddNoteByTopic((prev) => ({ ...prev, [topic.id]: false }));
                                      }}
                                      className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] px-1.5 py-1 cursor-pointer"
                                    >
                                      Close
                                    </button>
                                  </div>
                                </div>

                                {isLoadingTopicNotes ? (
                                  <div className="space-y-2 animate-pulse">
                                    <div className="h-12 rounded-xl bg-[var(--bg-surface)]" />
                                  </div>
                                ) : topicNotes.length === 0 && !openAddNoteByTopic[topic.id] ? (
                                  <p className="text-xs text-[var(--text-muted)] py-1">
                                    No notes yet. Click &ldquo;Add new note&rdquo; above to write one.
                                  </p>
                                ) : (
                                  <div className="space-y-2">
                                    {topicNotes.map((note) => (
                                      <div
                                        key={note.id}
                                        onDoubleClick={() => {
                                          setEditingNoteId(note.id);
                                          setEditingNoteContent(note.content);
                                        }}
                                        title={editingNoteId === note.id ? undefined : 'Double-click to edit or delete note'}
                                        className={`p-3.5 rounded-xl bg-[var(--bg-surface)] border text-xs transition-colors ${
                                          editingNoteId === note.id
                                            ? 'border-emerald-600/50 space-y-2.5'
                                            : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] cursor-text'
                                        }`}
                                      >
                                        {editingNoteId === note.id ? (
                                          <div className="space-y-2.5">
                                            <textarea
                                              rows={3}
                                              autoFocus
                                              value={editingNoteContent}
                                              onChange={(e) => setEditingNoteContent(e.target.value)}
                                              className="w-full p-2.5 rounded-lg bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                                            />
                                            <div className="flex items-center justify-between gap-2">
                                              <button
                                                type="button"
                                                onClick={() => void handleDeleteNote(topic.id, note.id)}
                                                className="text-rose-600 dark:text-rose-400 hover:underline text-[11px] font-medium cursor-pointer"
                                              >
                                                Delete note
                                              </button>
                                              <div className="flex items-center gap-2">
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setEditingNoteId(null);
                                                    setEditingNoteContent('');
                                                  }}
                                                  className="px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                                                >
                                                  Cancel
                                                </button>
                                                <button
                                                  type="button"
                                                  disabled={savingNoteTopicId === topic.id || !editingNoteContent.trim()}
                                                  onClick={() => void handleUpdateNote(topic.id, note.id)}
                                                  className="px-3 py-1 rounded-lg bg-zinc-950 dark:bg-zinc-50 text-white dark:text-zinc-950 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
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
                                )}

                                {/* Inline Add Note Composer (shown only when "+ Add new note" is clicked) */}
                                {openAddNoteByTopic[topic.id] && (
                                  <form
                                    onSubmit={(e) => void handleCreateNote(topic.id, e)}
                                    className="flex flex-col sm:flex-row gap-2 pt-1"
                                  >
                                    <textarea
                                      rows={2}
                                      autoFocus
                                      value={noteDraft}
                                      onChange={(e) =>
                                        setNoteDraftByTopic((prev) => ({
                                          ...prev,
                                          [topic.id]: e.target.value,
                                        }))
                                      }
                                      onKeyDown={(e) => {
                                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                                          e.preventDefault();
                                          void handleCreateNote(topic.id);
                                        }
                                      }}
                                      placeholder="Write a note, command, or practice exercise..."
                                      className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 resize-none"
                                    />
                                    <button
                                      type="submit"
                                      disabled={
                                        savingNoteTopicId === topic.id || !noteDraft.trim()
                                      }
                                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-[background-color,transform] duration-150 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0 self-end sm:self-stretch"
                                    >
                                      {savingNoteTopicId === topic.id ? 'Saving...' : 'Save Note'}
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
            );
          })}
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
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[var(--text-main)] transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleSaveJourneyEdit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[var(--text-main)]">
                      Journey Title *
                    </label>
                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {journeyTitleInput.length}/100
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={journeyTitleInput}
                    onChange={(e) => setJourneyTitleInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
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
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 resize-none"
                  />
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
                  className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isActionLoading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Section Modal */}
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
                {editingSection ? 'Rename Section' : 'Create Section'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsSectionModalOpen(false);
                  setEditingSection(null);
                }}
                aria-label="Close modal"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[var(--text-main)] transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleSaveSection} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[var(--text-main)]">
                      Section Title *
                    </label>
                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {sectionTitleInput.length}/100
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={sectionTitleInput}
                    onChange={(e) => setSectionTitleInput(e.target.value)}
                    placeholder="e.g. Asynchronous Programming with asyncio"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                  />
                </div>
              </div>
              <div className="shrink-0 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex items-center justify-end gap-2">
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
                  className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isActionLoading ? 'Saving...' : editingSection ? 'Save Title' : 'Add Section'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Topic Modal */}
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
                {editingTopic ? 'Rename Topic' : 'Add Topic'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setTargetSectionIdForTopic(null);
                  setEditingTopic(null);
                }}
                aria-label="Close modal"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[var(--text-main)] transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleSaveTopic} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[var(--text-main)]">
                      Topic Title *
                    </label>
                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {topicTitleInput.length}/100
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    required
                    maxLength={100}
                    value={topicTitleInput}
                    onChange={(e) => setTopicTitleInput(e.target.value)}
                    placeholder="e.g. Coroutines, Tasks, and Event Loops"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 resize-none"
                  />
                </div>
              </div>
              <div className="shrink-0 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex items-center justify-end gap-2">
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
                  className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isActionLoading ? 'Saving...' : editingTopic ? 'Update Topic' : 'Add Topic'}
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
