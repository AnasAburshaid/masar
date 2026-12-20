'use client';

import React, { Suspense, use, useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { LearningModuleWorkspace } from '@/components/journeys/LearningModuleWorkspace';
import { ProjectWorkspace } from '@/components/journeys/ProjectWorkspace';
import { journeyService } from '@/services/api/journeys';

const EditPhaseModal = dynamic(
  () => import('@/components/journeys/EditPhaseModal').then((m) => m.EditPhaseModal),
  { ssr: false }
);
const EditLearningItemModal = dynamic(
  () => import('@/components/journeys/EditLearningItemModal').then((m) => m.EditLearningItemModal),
  { ssr: false }
);
import { sectionService } from '@/services/api/sections';
import { topicService } from '@/services/api/topics';
import { ApiError } from '@/services/api/errors';
import {
  formatPhaseMixLabel,
  getChecklistCompletionPercentage,
  getTopicCompletionPercentage,
} from '@/lib/journeyOverviewHelpers';
import {
  getAdjacentPhases,
  getAdjacentTopics,
  resolveRequestedItemId,
  selectActivePhaseItem,
} from '@/lib/phaseWorkspaceHelpers';
import { computeReorderUpdates } from '@/lib/journeyEditHelpers';
import { FullJourney, FullSection, Topic } from '@/types/journey';
import {
  Badge,
  Button,
  Card,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  IconButton,
  InlineAlert,
  LinkButton,
  PageHeader,
  ProgressBar,
  SkeletonCard,
} from '@/components/ui';

interface PhaseDetailPageProps {
  params: Promise<{ id: string; sectionId: string }>;
}

function PhaseWorkspaceContent({
  journeyId,
  sectionId,
}: {
  journeyId: number;
  sectionId: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedItemId = resolveRequestedItemId(searchParams);

  const [journey, setJourney] = useState<FullJourney | null>(null);
  const [section, setSection] = useState<FullSection | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<number | null>(requestedItemId);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPhaseBrief, setShowPhaseBrief] = useState(false);
  const [isPhaseEditOpen, setIsPhaseEditOpen] = useState(false);
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Topic | null>(null);

  const refreshPhaseData = useCallback(async () => {
    try {
      const fullJourney = await journeyService.getFullJourney(journeyId);
      const derivedSection =
        fullJourney.sections.find((s) => s.id === sectionId) ??
        (await sectionService.getFullSection(sectionId));
      setJourney(fullJourney);
      setSection(derivedSection);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError ? err.userMessage : 'Failed to refresh phase workspace.'
      );
    }
  }, [journeyId, sectionId]);

  useEffect(() => {
    let isCancelled = false;

    async function loadInitial() {
      try {
        const fullJourney = await journeyService.getFullJourney(journeyId);
        const derivedSection =
          fullJourney.sections.find((s) => s.id === sectionId) ??
          (await sectionService.getFullSection(sectionId));
        if (isCancelled) return;
        setJourney(fullJourney);
        setSection(derivedSection);
        const picked = selectActivePhaseItem(derivedSection.items, requestedItemId);
        setSelectedItemId(picked?.id ?? null);
      } catch (err: unknown) {
        if (!isCancelled) {
          setErrorMessage(
            err instanceof ApiError ? err.userMessage : 'Failed to load phase details.'
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    if (journeyId > 0 && sectionId > 0) {
      void loadInitial();
    } else {
      queueMicrotask(() => {
        if (!isCancelled) {
          setErrorMessage('Invalid journey or phase identifier.');
          setIsLoading(false);
        }
      });
    }

    return () => {
      isCancelled = true;
    };
  }, [journeyId, sectionId, requestedItemId]);

  const activeItem = useMemo(
    () => (section ? selectActivePhaseItem(section.items, selectedItemId) : null),
    [section, selectedItemId]
  );

  const adjacent = useMemo(
    () => getAdjacentPhases(journey?.sections ?? [], sectionId),
    [journey, sectionId]
  );

  const adjacentTopics = useMemo(
    () => getAdjacentTopics(section?.items ?? [], activeItem?.id ?? null),
    [section, activeItem]
  );

  const handleMoveCurriculumItem = async (
    itemIdx: number,
    direction: 'up' | 'down'
  ) => {
    if (!section) return;
    const updates = computeReorderUpdates(section.items, itemIdx, direction);
    if (updates.length === 0) return;
    try {
      await Promise.all(
        updates.map((u) => topicService.updateTopic(u.id, { order: u.order }))
      );
      await refreshPhaseData();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError ? err.userMessage : 'Failed to reorder items.'
      );
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto space-y-6" aria-busy="true" aria-label="Loading phase workspace">
        <SkeletonCard />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4">
            <SkeletonCard />
          </div>
          <div className="lg:col-span-8">
            <SkeletonCard />
          </div>
        </div>
      </div>
    );
  }

  if (!section || !journey) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <EmptyState
          icon={<Layers className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
          title="Phase Not Found"
          description={
            errorMessage || 'The requested phase does not exist or could not be loaded.'
          }
          actions={
            <LinkButton href={journeyId > 0 ? `/journeys/${journeyId}` : '/journeys'} variant="primary" size="md">
              Back to Journey Overview
            </LinkButton>
          }
        />
      </div>
    );
  }

  const phasePct = getTopicCompletionPercentage(section.progress);
  const checklistPct = getChecklistCompletionPercentage(section.progress);
  const phaseMixLabel = formatPhaseMixLabel(
    section.modules_count,
    section.projects_count,
    section.items.length
  );
  const hasPhaseContext =
    Boolean(section.why_it_matters?.trim()) ||
    (section.learning_objectives?.length ?? 0) > 0 ||
    (section.recommended_priorities?.length ?? 0) > 0;

  const handleSelectTopic = (itemId: number) => {
    setSelectedItemId(itemId);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-24 sm:pb-12 min-w-0">
      <PageHeader
        breadcrumb={
          <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1">
            <Link href="/journeys" className="hover:text-[var(--text-main)] font-medium transition-colors">
              Learning Journeys
            </Link>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <Link
              href={`/journeys/${journey.id}`}
              className="hover:text-[var(--text-main)] font-medium max-w-[200px] truncate transition-colors"
            >
              {journey.title}
            </Link>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="text-[var(--text-main)] font-medium truncate max-w-[220px]">
              {section.title}
            </span>
          </nav>
        }
        title={section.title}
        actions={
          <>
            {adjacent.previous && (
              <LinkButton
                href={`/journeys/${journey.id}/phases/${adjacent.previous.id}`}
                variant="secondary"
                size="sm"
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Previous Phase</span>
              </LinkButton>
            )}
            {adjacent.next && (
              <LinkButton
                href={`/journeys/${journey.id}/phases/${adjacent.next.id}`}
                variant="secondary"
                size="sm"
              >
                <span>Next Phase</span>
                <ChevronRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </LinkButton>
            )}

            <DropdownMenu
              align="right"
              label={`Phase actions for ${section.title}`}
              trigger={
                <IconButton label={`Phase options for ${section.title}`}>
                  <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </IconButton>
              }
            >
              <DropdownMenuItem
                icon={<Plus className="w-3.5 h-3.5" strokeWidth={2} />}
                onClick={() => {
                  setEditingItem(null);
                  setIsItemModalOpen(true);
                }}
              >
                Add topic or project
              </DropdownMenuItem>
              <DropdownMenuItem
                icon={<Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />}
                onClick={() => setIsPhaseEditOpen(true)}
              >
                Edit phase details
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                icon={<ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />}
                onClick={() => router.push(`/journeys/${journey.id}`)}
              >
                Back to journey overview
              </DropdownMenuItem>
            </DropdownMenu>
          </>
        }
      />

      {/* Compact Phase Progress & Optional Context Toggle */}
      <Card variant="default" padding="sm" className="px-4 py-3 space-y-2.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--text-muted)]">
            {adjacent.currentIndex >= 0 && (
              <Badge variant="brand">
                Phase {adjacent.currentIndex + 1} of {journey.sections.length}
              </Badge>
            )}
            {section.duration && <Badge variant="neutral">{section.duration}</Badge>}
            <span>{phaseMixLabel}</span>
            {hasPhaseContext && (
              <button
                type="button"
                aria-expanded={showPhaseBrief}
                onClick={() => setShowPhaseBrief((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--brand-text)] hover:underline cursor-pointer ml-1"
              >
                <span>{showPhaseBrief ? 'Hide phase notes' : 'Phase overview'}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showPhaseBrief ? 'rotate-180' : ''}`}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 md:w-72 shrink-0">
            <div className="flex-1 min-w-0">
              <ProgressBar
                value={phasePct}
                tone={section.progress.is_complete && section.items.length > 0 ? 'success' : 'brand'}
                size="sm"
                label={`${section.title} topic completion`}
              />
            </div>
            <span className="text-[12px] font-mono text-[var(--text-main)] tabular-nums shrink-0">
              {section.progress.completed_topics}/{section.progress.total_topics} ({phasePct}%)
              {checklistPct !== null && (
                <span className="text-[var(--text-muted)] ml-1.5">· {checklistPct}% checks</span>
              )}
            </span>
          </div>
        </div>

        {showPhaseBrief && hasPhaseContext && (
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3 text-[13px]">
            {section.why_it_matters && (
              <p className="text-[var(--text-muted)] leading-relaxed">
                {section.why_it_matters}
              </p>
            )}
            {(section.learning_objectives?.length ?? 0) > 0 ||
            (section.recommended_priorities?.length ?? 0) > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[12px]">
                {(section.learning_objectives?.length ?? 0) > 0 && (
                  <div className="space-y-1.5">
                    <h2 className="font-semibold text-[var(--text-main)]">
                      Expected learning outcomes
                    </h2>
                    <ul className="space-y-1 text-[var(--text-muted)]">
                      {section.learning_objectives!.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2 leading-relaxed">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--brand-highlight)] shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {(section.recommended_priorities?.length ?? 0) > 0 && (
                  <div className="space-y-1.5">
                    <h2 className="font-semibold text-[var(--text-main)]">
                      Recommended priorities
                    </h2>
                    <ul className="space-y-1 text-[var(--text-muted)]">
                      {section.recommended_priorities!.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2 leading-relaxed">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--status-warning-dot)] shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}
      </Card>

      {/* Error Alert */}
      {errorMessage && (
        <InlineAlert
          variant="error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      )}

      {/* Main Split Curriculum Experience */}
      {section.items.length === 0 ? (
        <EmptyState
          icon={<Layers className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
          title="No learning modules or projects in this phase yet"
          description="Add a learning module or practical project to begin studying this phase."
          actions={
            <>
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  setEditingItem(null);
                  setIsItemModalOpen(true);
                }}
              >
                <Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                <span>Add Learning Item</span>
              </Button>
              <LinkButton href={`/journeys/${journey.id}`} variant="secondary" size="md">
                Back to Journey Overview
              </LinkButton>
            </>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Ordered Curriculum Rail */}
          <aside
            aria-label="Phase curriculum items"
            className="lg:col-span-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 lg:sticky lg:top-20"
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                Curriculum ({section.items.length})
              </h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditingItem(null);
                  setIsItemModalOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Add</span>
              </Button>
            </div>

            <nav className="space-y-1.5" aria-label="Phase topics">
              {section.items.map((item, idx) => {
                const isSelected = activeItem?.id === item.id;
                const isProject = item.item_type === 'project';
                const itemPct = Math.round(item.progress.percentage);
                return (
                  <div
                    key={item.id}
                    className={`rounded-[var(--radius-md)] border transition-colors ${
                      isSelected
                        ? 'border-[var(--brand-border)] bg-[var(--brand-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)]/40 hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-start gap-2 p-2.5">
                      <button
                        type="button"
                        onClick={() => handleSelectTopic(item.id)}
                        aria-current={isSelected ? 'step' : undefined}
                        className="flex-1 min-w-0 text-left space-y-1.5 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-mono shrink-0 ${
                                item.is_completed
                                  ? 'bg-[var(--status-success-dot)] text-white'
                                  : isSelected
                                    ? 'bg-[var(--brand-accent)] text-[var(--brand-on-accent)]'
                                    : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                              }`}
                            >
                              {item.is_completed ? (
                                <Check className="w-2.5 h-2.5" strokeWidth={2.5} aria-hidden="true" />
                              ) : (
                                idx + 1
                              )}
                            </span>
                            <Badge variant={isProject ? 'warning' : 'neutral'}>
                              {isProject ? 'Project' : 'Module'}
                            </Badge>
                          </div>
                          <span
                            className={`tabular-nums font-mono font-medium ${
                              item.is_completed
                                ? 'text-[var(--status-success-text)]'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {itemPct}%
                          </span>
                        </div>

                        <p
                          className={`text-[13px] font-medium leading-snug break-words ${
                            item.is_completed && !isSelected
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-main)]'
                          }`}
                        >
                          {item.title}
                        </p>
                      </button>

                      {section.items.length > 1 && (
                        <DropdownMenu
                          align="right"
                          label={`Item actions for ${item.title}`}
                          trigger={
                            <IconButton label={`Reorder or edit ${item.title}`}>
                              <MoreHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                            </IconButton>
                          }
                        >
                          <DropdownMenuItem
                            disabled={idx === 0}
                            icon={<ArrowUp className="w-3.5 h-3.5" strokeWidth={1.75} />}
                            onClick={() => void handleMoveCurriculumItem(idx, 'up')}
                          >
                            Move up
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={idx === section.items.length - 1}
                            icon={<ArrowDown className="w-3.5 h-3.5" strokeWidth={1.75} />}
                            onClick={() => void handleMoveCurriculumItem(idx, 'down')}
                          >
                            Move down
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            icon={<Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />}
                            onClick={() => {
                              setEditingItem(item);
                              setIsItemModalOpen(true);
                            }}
                          >
                            Edit item
                          </DropdownMenuItem>
                        </DropdownMenu>
                      )}
                    </div>
                  </div>
                );
              })}
            </nav>
          </aside>

          {/* Focused Active Item Workspace */}
          <main className="lg:col-span-8 min-w-0 space-y-4">
            {activeItem &&
              (activeItem.item_type === 'project' ? (
                <ProjectWorkspace
                  journeyId={journey.id}
                  item={activeItem}
                  onRefresh={refreshPhaseData}
                  onError={setErrorMessage}
                  onEditItem={() => {
                    setEditingItem(activeItem);
                    setIsItemModalOpen(true);
                  }}
                />
              ) : (
                <LearningModuleWorkspace
                  journeyId={journey.id}
                  item={activeItem}
                  onRefresh={refreshPhaseData}
                  onError={setErrorMessage}
                  onEditItem={() => {
                    setEditingItem(activeItem);
                    setIsItemModalOpen(true);
                  }}
                />
              ))}

            {/* Previous / Next Topic Footer Navigation */}
            {activeItem && (adjacentTopics.previous || adjacentTopics.next || adjacent.next) && (
              <nav
                aria-label="Topic navigation"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3"
              >
                <div className="min-w-0">
                  {adjacentTopics.previous ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSelectTopic(adjacentTopics.previous!.id)}
                      className="max-w-full"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span className="truncate">
                        Previous: {adjacentTopics.previous.title}
                      </span>
                    </Button>
                  ) : adjacent.previous ? (
                    <LinkButton
                      href={`/journeys/${journey.id}/phases/${adjacent.previous.id}`}
                      variant="ghost"
                      size="sm"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span className="truncate">Previous phase: {adjacent.previous.title}</span>
                    </LinkButton>
                  ) : (
                    <span className="text-[12px] text-[var(--text-muted)]">
                      Item 1 of {section.items.length}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex justify-end">
                  {adjacentTopics.next ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleSelectTopic(adjacentTopics.next!.id)}
                      className="max-w-full"
                    >
                      <span className="truncate">
                        Next: {adjacentTopics.next.title}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                    </Button>
                  ) : adjacent.next ? (
                    <LinkButton
                      href={`/journeys/${journey.id}/phases/${adjacent.next.id}`}
                      variant="primary"
                      size="sm"
                    >
                      <span className="truncate">Next phase: {adjacent.next.title}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                    </LinkButton>
                  ) : (
                    <LinkButton href={`/journeys/${journey.id}`} variant="secondary" size="sm">
                      <span>Finish &amp; return to journey</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                    </LinkButton>
                  )}
                </div>
              </nav>
            )}
          </main>
        </div>
      )}

      {isPhaseEditOpen && (
        <EditPhaseModal
          journeyId={journey.id}
          defaultOrder={section.order ?? 1}
          section={section}
          onClose={() => setIsPhaseEditOpen(false)}
          onSaved={refreshPhaseData}
        />
      )}

      {isItemModalOpen && (
        <EditLearningItemModal
          sectionId={section.id}
          defaultOrder={section.items.length + 1}
          item={editingItem}
          onClose={() => {
            setIsItemModalOpen(false);
            setEditingItem(null);
          }}
          onSaved={refreshPhaseData}
        />
      )}
    </div>
  );
}

function PhaseDetailPageInner({ params }: PhaseDetailPageProps) {
  const unwrapped = use(params);
  const journeyId = parseInt(unwrapped.id, 10);
  const sectionId = parseInt(unwrapped.sectionId, 10);

  return <PhaseWorkspaceContent journeyId={journeyId} sectionId={sectionId} />;
}

export default function PhaseDetailPage({ params }: PhaseDetailPageProps) {
  return (
    <ProtectedRoute>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[var(--bg-page)] flex items-center justify-center">
            <div className="w-8 h-8 rounded-full border-2 border-[var(--brand-highlight)] border-t-transparent animate-spin" />
          </div>
        }
      >
        <PhaseDetailPageInner params={params} />
      </Suspense>
    </ProtectedRoute>
  );
}
