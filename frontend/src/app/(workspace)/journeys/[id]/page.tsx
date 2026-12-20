'use client';

import React, { Suspense, use, useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ChevronRight,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  IconButton,
  InlineAlert,
  LinkButton,
  PageHeader,
  SkeletonCard,
  Tabs,
  type TabItem,
} from '@/components/ui';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import {
  JourneyOverviewTab,
  JourneyProjectsTab,
  JourneySummaryCard,
} from '@/components/journeys/JourneyOverviewHero';
import { JourneyPhaseCard } from '@/components/journeys/JourneyPhaseCard';

const EditJourneyModal = dynamic(
  () => import('@/components/journeys/EditJourneyModal').then((m) => m.EditJourneyModal),
  { ssr: false }
);
const EditPhaseModal = dynamic(
  () => import('@/components/journeys/EditPhaseModal').then((m) => m.EditPhaseModal),
  { ssr: false }
);
const EditLearningItemModal = dynamic(
  () => import('@/components/journeys/EditLearningItemModal').then((m) => m.EditLearningItemModal),
  { ssr: false }
);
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
type JourneyDetailTab = 'path' | 'overview' | 'projects';

interface ConfirmDeleteState {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

function JourneyDetailContent({ journeyId }: { journeyId: number }) {
  const router = useRouter();

  const [fullJourney, setFullJourney] = useState<FullJourney | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<JourneyDetailTab>('path');
  const [confirmTarget, setConfirmTarget] = useState<ConfirmDeleteState | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState<boolean>(false);

  const [expandedPhases, setExpandedPhases] = useState<Record<number, boolean>>({});
  const [hasInitializedExpansion, setHasInitializedExpansion] = useState(false);
  const [expandedTopics, setExpandedTopics] = useState<Record<number, boolean>>({});
  const [expandedNotes, setExpandedNotes] = useState<Record<number, boolean>>({});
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
    setExpandedNotes((prev) => ({ ...prev, [topic.id]: !prev[topic.id] }));
  };

  const executeConfirmedDelete = async () => {
    if (!confirmTarget) return;
    setIsConfirmingDelete(true);
    try {
      await confirmTarget.onConfirm();
      setConfirmTarget(null);
    } finally {
      setIsConfirmingDelete(false);
    }
  };

  const handleDeleteJourney = () => {
    if (!fullJourney) return;
    const msg = getDestructiveConfirmMessage(
      'learning journey',
      fullJourney.title,
      fullJourney.progress.completed_topics,
      'completed modules/projects'
    );
    setConfirmTarget({
      title: 'Delete learning journey',
      description: msg,
      confirmLabel: 'Delete journey',
      onConfirm: async () => {
        try {
          await journeyService.deleteJourney(fullJourney.id);
          router.push('/journeys');
        } catch (err: unknown) {
          setErrorBanner(
            err instanceof ApiError ? err.userMessage : 'Failed to delete journey.'
          );
        }
      },
    });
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

  const handleDeleteSection = (section: FullSection) => {
    const msg = getDestructiveConfirmMessage(
      'phase',
      section.title,
      section.progress.completed_topics,
      'completed learning items'
    );
    setConfirmTarget({
      title: 'Delete phase',
      description: msg,
      confirmLabel: 'Delete phase',
      onConfirm: async () => {
        try {
          await sectionService.deleteSection(section.id);
          await refreshJourneyData();
        } catch (err: unknown) {
          setErrorBanner(
            err instanceof ApiError ? err.userMessage : 'Failed to delete phase.'
          );
        }
      },
    });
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

  const handleDeleteTopic = (item: FullTopicItem) => {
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
    setConfirmTarget({
      title: `Delete ${item.item_type === 'project' ? 'project' : 'learning module'}`,
      description: msg,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await topicService.deleteTopic(item.id);
          await refreshJourneyData();
        } catch (err: unknown) {
          setErrorBanner(
            err instanceof ApiError ? err.userMessage : 'Failed to delete learning item.'
          );
        }
      },
    });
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
      <div className="max-w-5xl mx-auto space-y-5" aria-busy="true" aria-label="Loading journey">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (!fullJourney) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <EmptyState
          icon={<Layers className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
          title="Learning Journey Not Found"
          description={
            errorBanner || 'The requested learning journey does not exist or you do not have access.'
          }
          actions={
            <LinkButton href="/journeys" variant="primary" size="md">
              Back to Journeys
            </LinkButton>
          }
        />
      </div>
    );
  }

  const nextPendingSection = sections.find((sec) => sec.items.some((item) => !item.is_completed));
  const nextPendingItem = nextPendingSection?.items.find((item) => !item.is_completed);
  const continueHref =
    nextPendingSection && nextPendingItem
      ? `/journeys/${journeyId}/phases/${nextPendingSection.id}?itemId=${nextPendingItem.id}`
      : sections[0]?.items[0]
        ? `/journeys/${journeyId}/phases/${sections[0].id}?itemId=${sections[0].items[0].id}`
        : null;

  const allPhasesExpanded =
    sections.length > 0 && sections.every((sec) => Boolean(expandedPhases[sec.id]));

  const detailTabs: TabItem<JourneyDetailTab>[] = [
    { id: 'path', label: 'Learning Path', count: sections.length },
    { id: 'overview', label: 'Overview' },
    { id: 'projects', label: 'Projects', count: projectHighlights.length },
  ];

  const itemFilterTabs: TabItem<TopicFilter>[] = [
    { id: 'all', label: 'All', count: allItems.length },
    {
      id: 'pending',
      label: 'Remaining',
      count: allItems.filter((t) => !t.is_completed).length,
    },
    {
      id: 'completed',
      label: 'Completed',
      count: allItems.filter((t) => t.is_completed).length,
    },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-24 sm:pb-12 min-w-0">
      <PageHeader
        breadcrumb={
          <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1">
            <Link
              href="/journeys"
              className="hover:text-[var(--text-main)] font-medium transition-colors"
            >
              Learning Journeys
            </Link>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="text-[var(--text-main)] font-medium truncate max-w-[260px] sm:max-w-md">
              {fullJourney.title}
            </span>
          </nav>
        }
        title={fullJourney.title}
        description={fullJourney.description || undefined}
        actions={
          <>
            {continueHref && (
              <LinkButton href={continueHref} variant="primary" size="md">
                <span>{nextPendingItem ? 'Continue' : 'Open workspace'}</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              </LinkButton>
            )}
            <Button
              variant={continueHref ? 'secondary' : 'primary'}
              size="md"
              onClick={() => {
                setEditingPhase(null);
                setIsPhaseModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              <span>Add Phase</span>
            </Button>

            <DropdownMenu
              align="right"
              label={`Options for ${fullJourney.title}`}
              trigger={
                <IconButton label={`Journey options for ${fullJourney.title}`}>
                  <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </IconButton>
              }
            >
              <DropdownMenuItem
                icon={<Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />}
                onClick={() => setIsJourneyEditOpen(true)}
              >
                Edit journey details
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                danger
                icon={<Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
                onClick={handleDeleteJourney}
              >
                Delete journey
              </DropdownMenuItem>
            </DropdownMenu>
          </>
        }
      />

      {errorBanner && (
        <InlineAlert
          variant="error"
          message={errorBanner}
          onDismiss={() => setErrorBanner(null)}
        />
      )}

      <JourneySummaryCard journey={fullJourney} />

      <Tabs
        variant="underline"
        ariaLabel="Journey sections"
        items={detailTabs}
        value={activeTab}
        onChange={setActiveTab}
      />

      {activeTab === 'path' ? (
        <div className="space-y-4">
          {sections.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Tabs
                variant="segmented"
                ariaLabel="Filter learning items"
                items={itemFilterTabs}
                value={topicFilter}
                onChange={setTopicFilter}
              />

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setAllPhasesExpanded(!allPhasesExpanded)}
              >
                {allPhasesExpanded ? 'Collapse all phases' : 'Expand all phases'}
              </Button>
            </div>
          )}

          {sections.length === 0 ? (
            <EmptyState
              icon={<Layers className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
              title="No learning phases yet"
              description="Organize this roadmap into ordered phases with study modules, checklists, and practical projects."
              actions={
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setEditingPhase(null);
                    setIsPhaseModalOpen(true);
                  }}
                >
                  <Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                  <span>Create First Phase</span>
                </Button>
              }
            />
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
                  loadingNotesTopicIds={{}}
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
                  onDeleteSection={handleDeleteSection}
                  onMovePhase={(pIdx, dir) => void handleMovePhase(pIdx, dir)}
                  onMoveItem={(sec, iIdx, dir) => void handleMoveItem(sec, iIdx, dir)}
                  onToggleTopicCompletion={(topic) => void handleToggleTopicCompletion(topic)}
                  onToggleTopicPanel={toggleTopicPanel}
                  onToggleNotesCollapse={toggleNotesCollapse}
                  onOpenRenameTopic={(topic) => {
                    setEditingTopic(topic);
                    setTargetSectionIdForTopic(topic.section_id);
                  }}
                  onDeleteTopic={handleDeleteTopic}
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
        </div>
      ) : activeTab === 'overview' ? (
        <JourneyOverviewTab
          journey={fullJourney}
          onEditJourney={() => setIsJourneyEditOpen(true)}
        />
      ) : (
        <JourneyProjectsTab
          journeyId={journeyId}
          projectHighlights={projectHighlights}
          onAddPhaseOrSwitchToPath={() => setActiveTab('path')}
        />
      )}

      <ConfirmDialog
        open={confirmTarget !== null}
        onClose={() => setConfirmTarget(null)}
        onConfirm={executeConfirmedDelete}
        title={confirmTarget?.title ?? 'Confirm delete'}
        description={confirmTarget?.description ?? ''}
        confirmLabel={confirmTarget?.confirmLabel ?? 'Delete'}
        variant="danger"
        isLoading={isConfirmingDelete}
      />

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

  return <JourneyDetailContent journeyId={journeyId} />;
}

export default function JourneyDetailPage({ params }: JourneyDetailPageProps) {
  return (
    <ProtectedRoute>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[var(--bg-page)] flex items-center justify-center">
            <div className="w-8 h-8 rounded-full border-2 border-[var(--brand-highlight)] border-t-transparent animate-spin" />
          </div>
        }
      >
        <JourneyDetailPageInner params={params} />
      </Suspense>
    </ProtectedRoute>
  );
}
