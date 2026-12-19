'use client';

import React, { Suspense, use, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { LearningModuleWorkspace } from '@/components/journeys/LearningModuleWorkspace';
import { ProjectWorkspace } from '@/components/journeys/ProjectWorkspace';
import { EditPhaseModal } from '@/components/journeys/EditPhaseModal';
import { EditLearningItemModal } from '@/components/journeys/EditLearningItemModal';
import { journeyService } from '@/services/api/journeys';
import { sectionService } from '@/services/api/sections';
import { topicService } from '@/services/api/topics';
import { ApiError } from '@/services/api/errors';
import {
  formatPhaseMixLabel,
  getEffectivePercentage,
} from '@/lib/journeyOverviewHelpers';
import {
  getAdjacentPhases,
  selectActivePhaseItem,
} from '@/lib/phaseWorkspaceHelpers';
import { computeReorderUpdates } from '@/lib/journeyEditHelpers';
import { FullJourney, FullSection, Topic } from '@/types/journey';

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
  const searchParams = useSearchParams();
  const requestedItemIdParam = searchParams.get('itemId');
  const requestedItemId = requestedItemIdParam ? parseInt(requestedItemIdParam, 10) : null;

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
      const [fullJourney, fullSection] = await Promise.all([
        journeyService.getFullJourney(journeyId),
        sectionService.getFullSection(sectionId),
      ]);
      setJourney(fullJourney);
      setSection(fullSection);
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
        const [fullJourney, fullSection] = await Promise.all([
          journeyService.getFullJourney(journeyId),
          sectionService.getFullSection(sectionId),
        ]);
        if (isCancelled) return;
        setJourney(fullJourney);
        setSection(fullSection);
        const picked = selectActivePhaseItem(fullSection.items, requestedItemId);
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

  const handleMoveCurriculumItem = async (
    itemIdx: number,
    direction: 'up' | 'down'
  ) => {
    if (!section) return;
    const updates = computeReorderUpdates(section.items, itemIdx, direction);
    if (updates.length === 0) return;
    try {
      for (const u of updates) {
        await topicService.updateTopic(u.id, { order: u.order });
      }
      await refreshPhaseData();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError ? err.userMessage : 'Failed to reorder items.'
      );
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="h-8 w-72 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse" />
        <div className="h-36 w-full rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 h-72 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse" />
          <div className="lg:col-span-8 h-96 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!section || !journey) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center space-y-4">
        <h2 className="text-xl font-semibold text-[var(--text-main)]">
          Phase Not Found
        </h2>
        <p className="text-sm text-[var(--text-muted)]">
          {errorMessage || 'The requested phase does not exist or could not be loaded.'}
        </p>
        <Link
          href={journeyId > 0 ? `/journeys/${journeyId}` : '/journeys'}
          className="inline-flex items-center px-4 py-2 rounded-xl bg-[var(--brand-accent)] text-[var(--brand-on-accent)] text-xs font-semibold"
        >
          Back to Journey Overview
        </Link>
      </div>
    );
  }

  const phasePct = getEffectivePercentage(section.progress);
  const phaseMixLabel = formatPhaseMixLabel(
    section.modules_count,
    section.projects_count,
    section.items.length
  );
  const hasOutcomesOrPriorities =
    (section.learning_objectives?.length ?? 0) > 0 ||
    (section.recommended_priorities?.length ?? 0) > 0;

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Top Navigation & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center flex-wrap gap-1.5 text-xs text-[var(--text-muted)]"
        >
          <Link href="/journeys" className="hover:text-[var(--text-main)] font-medium">
            Journeys
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href={`/journeys/${journey.id}`}
            className="hover:text-[var(--text-main)] font-medium max-w-[200px] truncate"
          >
            {journey.title}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-[var(--text-main)] font-semibold break-words">
            {section.title}
          </span>
        </nav>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsPhaseEditOpen(true)}
            className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
          >
            Edit Phase
          </button>
          {adjacent.previous && (
            <Link
              href={`/journeys/${journey.id}/phases/${adjacent.previous.id}`}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors"
            >
              Previous Phase
            </Link>
          )}
          {adjacent.next && (
            <Link
              href={`/journeys/${journey.id}/phases/${adjacent.next.id}`}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors"
            >
              Next Phase
            </Link>
          )}
          <Link
            href={`/journeys/${journey.id}`}
            className="px-3 py-1.5 rounded-lg bg-[var(--bg-subtle)] hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium text-[var(--text-main)] transition-colors"
          >
            Journey Overview
          </Link>
        </div>
      </div>

      {/* Phase Header Card */}
      <header className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2 min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {adjacent.currentIndex >= 0 && (
                <span className="font-semibold text-[var(--brand-text)]">
                  Phase {adjacent.currentIndex + 1} of {journey.sections.length}
                </span>
              )}
              {section.duration && (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] font-medium text-[var(--text-muted)]">
                  {section.duration}
                </span>
              )}
              <span className="text-[var(--text-muted)]">{phaseMixLabel}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-[var(--text-main)] break-words">
              {section.title}
            </h1>

            {section.why_it_matters && (
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                {section.why_it_matters}
              </p>
            )}
          </div>

          <div className="lg:w-64 shrink-0 space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="text-[var(--text-muted)]">Topic completion</span>
              <span className="font-semibold text-[var(--brand-text)]">
                {phasePct}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${
                  section.progress.is_complete && section.items.length > 0
                    ? 'bg-[var(--status-success-dot)]'
                    : 'bg-[var(--brand-highlight)]'
                }`}
                style={{ width: `${phasePct}%` }}
              />
            </div>
            <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
              {section.progress.completed_topics}/{section.progress.total_topics} topics completed
              {section.progress.total_subitems
                ? ` · Checklist: ${section.progress.completed_subitems}/${section.progress.total_subitems}`
                : ''}
            </p>
          </div>
        </div>

        {hasOutcomesOrPriorities && (
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
            <button
              type="button"
              onClick={() => setShowPhaseBrief((prev) => !prev)}
              className="text-xs font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
            >
              {showPhaseBrief
                ? 'Hide phase outcomes & priorities'
                : 'View phase learning outcomes & priorities'}
            </button>

            {showPhaseBrief && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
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
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="font-semibold hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Split Curriculum Experience */}
      {section.items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] py-14 px-6 text-center space-y-3">
          <h2 className="text-base font-semibold text-[var(--text-main)]">
            No learning modules or projects in this phase yet
          </h2>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
            Return to the Journey Overview to add modules, study topics, or a practical capstone project to this phase.
          </p>
          <Link
            href={`/journeys/${journey.id}`}
            className="inline-flex items-center px-4 py-2 rounded-xl bg-[var(--brand-accent)] text-[var(--brand-on-accent)] text-xs font-semibold"
          >
            Back to Journey Overview
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Ordered Curriculum Rail */}
          <aside
            aria-label="Phase curriculum items"
            className="lg:col-span-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5 lg:sticky lg:top-20"
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Phase Curriculum ({section.items.length})
              </h2>
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setIsItemModalOpen(true);
                }}
                className="text-xs font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
              >
                + Add
              </button>
            </div>

            <nav className="space-y-1.5">
              {section.items.map((item, idx) => {
                const isSelected = activeItem?.id === item.id;
                const isProject = item.item_type === 'project';
                const itemPct = Math.round(item.progress.percentage);
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border transition-colors ${
                      isSelected
                        ? isProject
                          ? 'border-amber-500/60 bg-amber-500/10'
                          : 'border-[var(--brand-border)] bg-[var(--brand-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)]/50 hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-start gap-2 p-3">
                      <button
                        type="button"
                        onClick={() => setSelectedItemId(item.id)}
                        aria-current={isSelected ? 'step' : undefined}
                        className="flex-1 min-w-0 text-left space-y-1.5 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[var(--text-muted)] font-semibold tabular-nums">
                              {idx + 1}.
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded font-semibold ${
                                isProject
                                  ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                              }`}
                            >
                              {isProject ? 'Project' : item.item_type === 'module' ? 'Module' : 'Topic'}
                            </span>
                          </div>
                          <span
                            className={`tabular-nums font-semibold ${
                              item.is_completed
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {itemPct}%
                          </span>
                        </div>

                        <p
                          className={`text-xs font-medium leading-snug break-words ${
                            item.is_completed && !isSelected
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-main)]'
                          }`}
                        >
                          {item.title}
                        </p>
                      </button>

                      <div className="flex flex-col gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleMoveCurriculumItem(idx, 'up')}
                          aria-label={`Move ${item.title} up`}
                          title="Move up"
                          className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-30 cursor-pointer"
                        >
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          disabled={idx === section.items.length - 1}
                          onClick={() => void handleMoveCurriculumItem(idx, 'down')}
                          aria-label={`Move ${item.title} down`}
                          title="Move down"
                          className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-30 cursor-pointer"
                        >
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </nav>
          </aside>

          {/* Focused Active Item Workspace */}
          <main className="lg:col-span-8 min-w-0">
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

  return (
    <ProtectedRoute>
      <AppLayout>
        <PhaseWorkspaceContent journeyId={journeyId} sectionId={sectionId} />
      </AppLayout>
    </ProtectedRoute>
  );
}

export default function PhaseDetailPage({ params }: PhaseDetailPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg-page)] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--brand-highlight)] border-t-transparent animate-spin" />
        </div>
      }
    >
      <PhaseDetailPageInner params={params} />
    </Suspense>
  );
}
