'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BookOpen, RefreshCw } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  InlineAlert,
  LinkButton,
  ListRow,
  PageHeader,
  Select,
  SkeletonCard,
  SkeletonRow,
} from '@/components/ui';
import { ApiError } from '@/services/api/errors';
import { journeyService } from '@/services/api/journeys';
import { notificationService } from '@/services/api/notifications';
import { revisionService } from '@/services/api/revision';
import { sectionService } from '@/services/api/sections';
import { topicService } from '@/services/api/topics';
import type { Journey } from '@/types/journey';
import type { InAppNotification } from '@/types/notification';
import type {
  RevisionDueItem,
  RevisionSessionCompletion,
  RevisionTargetType,
} from '@/types/revision';
import {
  RevisionSessionWorkspace,
  type ActiveRevisionTarget,
} from './RevisionSessionWorkspace';

interface CompletedTargetOption extends ActiveRevisionTarget {
  isDue: boolean;
}

export function RevisionCenterView() {
  const searchParams = useSearchParams();
  const paramType = searchParams.get('targetType');
  const paramId = Number(searchParams.get('targetId'));

  const [dueItems, setDueItems] = useState<RevisionDueItem[]>([]);
  const [unreadNotices, setUnreadNotices] = useState<InAppNotification[]>([]);
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [completedOptions, setCompletedOptions] = useState<CompletedTargetOption[]>([]);
  const [selectedJourneyFilter, setSelectedJourneyFilter] = useState<number | 'all'>('all');
  const [activeTarget, setActiveTarget] = useState<ActiveRevisionTarget | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingLibrary, setIsLoadingLibrary] = useState(false);
  const [showLibraryPicker, setShowLibraryPicker] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [hasUncompletedWork, setHasUncompletedWork] = useState(false);
  const [pendingTarget, setPendingTarget] = useState<ActiveRevisionTarget | null>(null);

  const loadCompletedTargetsLibrary = useCallback(
    async (journeyList: Journey[], dueList: RevisionDueItem[]) => {
      setIsLoadingLibrary(true);
      try {
        const dueMap = new Map(
          dueList.map((d) => [`${d.target_type}:${d.target_id}`, d] as const)
        );
        const gathered: CompletedTargetOption[] = [];

        const fullJourneys = await Promise.all(
          journeyList.map((j) => journeyService.getFullJourney(j.id).catch(() => null))
        );

        for (const full of fullJourneys) {
          if (!full) continue;
          for (const sec of full.sections) {
            const completedTopics = sec.items.filter((t) => t.is_completed);
            for (const t of completedTopics) {
              const dueMatch = dueMap.get(`topic:${t.id}`);
              gathered.push({
                targetType: 'topic',
                targetId: t.id,
                title: t.title,
                journeyId: full.id,
                journeyTitle: full.title,
                sectionTitle: sec.title,
                hasFlashcards: dueMatch?.has_flashcards,
                hasQuiz: dueMatch?.has_quiz,
                isDue: Boolean(dueMatch),
              });
            }
            if (sec.items.length > 0 && completedTopics.length === sec.items.length) {
              const dueMatch = dueMap.get(`section:${sec.id}`);
              gathered.push({
                targetType: 'section',
                targetId: sec.id,
                title: sec.title,
                journeyId: full.id,
                journeyTitle: full.title,
                sectionTitle: null,
                hasFlashcards: dueMatch?.has_flashcards,
                hasQuiz: dueMatch?.has_quiz,
                isDue: Boolean(dueMatch),
              });
            }
          }
        }

        setCompletedOptions(gathered);
        return gathered;
      } finally {
        setIsLoadingLibrary(false);
      }
    },
    []
  );

  const loadRevisionCenter = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [dueList, journeyList, noticeList] = await Promise.all([
        revisionService.listDue(),
        journeyService.listJourneys(),
        notificationService.listNotifications(true).catch(() => []),
      ]);
      setDueItems(dueList);
      setJourneys(journeyList);
      setUnreadNotices(noticeList);

      if (
        (paramType === 'topic' || paramType === 'section') &&
        Number.isInteger(paramId) &&
        paramId > 0
      ) {
        const matchingDue = dueList.find(
          (item) => item.target_type === paramType && item.target_id === paramId
        );
        if (matchingDue) {
          setActiveTarget({
            targetType: matchingDue.target_type,
            targetId: matchingDue.target_id,
            title: matchingDue.target_title,
            journeyId: matchingDue.journey_id,
            journeyTitle: matchingDue.journey_title,
            sectionTitle: matchingDue.section_title,
            hasFlashcards: matchingDue.has_flashcards,
            hasQuiz: matchingDue.has_quiz,
          });
        } else {
          const fallbackLabel =
            paramType === 'topic'
              ? await topicService
                  .getTopic(paramId)
                  .then((t) => t.title)
                  .catch(() => `Topic #${paramId}`)
              : await sectionService
                  .getSection(paramId)
                  .then((s) => s.title)
                  .catch(() => `Section #${paramId}`);
          setActiveTarget({
            targetType: paramType as RevisionTargetType,
            targetId: paramId,
            title: fallbackLabel,
          });
        }
      } else if (dueList.length > 0) {
        const first = dueList[0];
        setActiveTarget((prev) =>
          prev ?? {
            targetType: first.target_type,
            targetId: first.target_id,
            title: first.target_title,
            journeyId: first.journey_id,
            journeyTitle: first.journey_title,
            sectionTitle: first.section_title,
            hasFlashcards: first.has_flashcards,
            hasQuiz: first.has_quiz,
          }
        );
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof ApiError
          ? err.userMessage
          : 'Unable to load Revision Center data.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [paramId, paramType]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [dueList, journeyList, noticeList] = await Promise.all([
          revisionService.listDue(),
          journeyService.listJourneys(),
          notificationService.listNotifications(true).catch(() => []),
        ]);
        if (!active) return;
        setDueItems(dueList);
        setJourneys(journeyList);
        setUnreadNotices(noticeList);
        setErrorMsg(null);

        if (
          (paramType === 'topic' || paramType === 'section') &&
          Number.isInteger(paramId) &&
          paramId > 0
        ) {
          const matchingDue = dueList.find(
            (item) => item.target_type === paramType && item.target_id === paramId
          );
          if (matchingDue) {
            setActiveTarget({
              targetType: matchingDue.target_type,
              targetId: matchingDue.target_id,
              title: matchingDue.target_title,
              journeyId: matchingDue.journey_id,
              journeyTitle: matchingDue.journey_title,
              sectionTitle: matchingDue.section_title,
              hasFlashcards: matchingDue.has_flashcards,
              hasQuiz: matchingDue.has_quiz,
            });
          } else {
            const fallbackLabel =
              paramType === 'topic'
                ? await topicService
                    .getTopic(paramId)
                    .then((t) => t.title)
                    .catch(() => `Topic #${paramId}`)
                : await sectionService
                    .getSection(paramId)
                    .then((s) => s.title)
                    .catch(() => `Section #${paramId}`);
            if (!active) return;
            setActiveTarget({
              targetType: paramType as RevisionTargetType,
              targetId: paramId,
              title: fallbackLabel,
            });
          }
        } else if (dueList.length > 0) {
          const first = dueList[0];
          setActiveTarget((prev) =>
            prev ?? {
              targetType: first.target_type,
              targetId: first.target_id,
              title: first.target_title,
              journeyId: first.journey_id,
              journeyTitle: first.journey_title,
              sectionTitle: first.section_title,
              hasFlashcards: first.has_flashcards,
              hasQuiz: first.has_quiz,
            }
          );
        }
      } catch (err: unknown) {
        if (!active) return;
        setErrorMsg(
          err instanceof ApiError
            ? err.userMessage
            : 'Unable to load Revision Center data.'
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [paramId, paramType]);

  const handleOpenCompletedLibrary = async () => {
    const nextShow = !showLibraryPicker;
    setShowLibraryPicker(nextShow);
    if (nextShow && completedOptions.length === 0 && journeys.length > 0) {
      await loadCompletedTargetsLibrary(journeys, dueItems);
    }
  };

  const selectTargetSafely = (nextTarget: ActiveRevisionTarget) => {
    if (
      activeTarget &&
      activeTarget.targetType === nextTarget.targetType &&
      activeTarget.targetId === nextTarget.targetId
    ) {
      return;
    }
    if (hasUncompletedWork) {
      setPendingTarget(nextTarget);
      return;
    }
    setActiveTarget(nextTarget);
    setShowLibraryPicker(false);
  };

  const handleSessionCompleted = (completion: RevisionSessionCompletion) => {
    setDueItems((prev) =>
      prev.filter(
        (item) =>
          !(
            item.target_type === completion.schedule.target_type &&
            item.target_id === completion.schedule.target_id
          )
      )
    );
    setUnreadNotices((prev) =>
      prev.filter((n) => n.schedule_id !== completion.schedule.schedule_id)
    );
    setCompletedOptions([]);
    setHasUncompletedWork(false);
  };

  const visibleDueItems =
    selectedJourneyFilter === 'all'
      ? dueItems
      : dueItems.filter((item) => item.journey_id === selectedJourneyFilter);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      <PageHeader
        title="Revision Center"
        description="Strengthen long-term retention on due topics and phases using active-recall flashcards and checkpoints."
        actions={
          <>
            <Badge variant={visibleDueItems.length > 0 ? 'warning' : 'neutral'}>
              {visibleDueItems.length} due
            </Badge>
            <Badge variant={unreadNotices.length > 0 ? 'info' : 'neutral'}>
              {unreadNotices.length} unread {unreadNotices.length === 1 ? 'alert' : 'alerts'}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleOpenCompletedLibrary()}
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showLibraryPicker ? 'Hide Completed' : 'Browse Completed'}</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void loadRevisionCenter()}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Refresh Queue</span>
            </Button>
          </>
        }
      />

      {unreadNotices.length > 0 && (
        <InlineAlert
          variant="info"
          title={`${unreadNotices.length} unread revision notification${unreadNotices.length === 1 ? '' : 's'}`}
          message={unreadNotices[0].title}
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                await notificationService.markAllRead().catch(() => undefined);
                setUnreadNotices([]);
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('masar:notifications-updated'));
                }
              }}
            >
              Mark all read
            </Button>
          }
        />
      )}

      {showLibraryPicker && (
        <Card padding="md" className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-main)]">
              Completed Topics &amp; Phases
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Select any completed item to practice flashcards, take a revision quiz, or inspect review history.
            </p>
          </div>

          {isLoadingLibrary ? (
            <div className="space-y-2">
              <SkeletonRow />
              <SkeletonRow />
            </div>
          ) : completedOptions.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No completed topics yet. Mark topics completed inside a{' '}
              <Link href="/journeys" className="underline font-medium text-[var(--text-main)]">
                learning journey
              </Link>{' '}
              to unlock spaced-repetition reviews.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {completedOptions.map((opt) => (
                <button
                  key={`${opt.targetType}:${opt.targetId}`}
                  type="button"
                  onClick={() => selectTargetSafely(opt)}
                  className="p-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--brand-border)] hover:bg-[var(--bg-subtle)] text-left space-y-1 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="neutral" className="capitalize">
                      {opt.targetType}
                    </Badge>
                    {opt.isDue && <Badge variant="warning">Due now</Badge>}
                  </div>
                  <p className="text-xs font-semibold text-[var(--text-main)] line-clamp-2">
                    {opt.title}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {opt.journeyTitle}
                    {opt.sectionTitle ? ` · ${opt.sectionTitle}` : ''}
                  </p>
                </button>
              ))}
            </div>
          )}
        </Card>
      )}

      {errorMsg && (
        <InlineAlert
          variant="error"
          message={errorMsg}
          onDismiss={() => setErrorMsg(null)}
        />
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-2.5">
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </div>
          <div className="lg:col-span-8">
            <SkeletonCard />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Compact Left Revision Queue */}
          <section
            aria-label="Due revision queue"
            className={`lg:col-span-4 space-y-3 ${activeTarget ? 'hidden md:block' : 'block'}`}
          >
            <Card padding="none" className="overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-xs font-semibold text-[var(--text-main)]">Due Queue</h2>
                  <Badge variant="neutral">{visibleDueItems.length}</Badge>
                </div>

                {journeys.length > 1 && (
                  <Select
                    aria-label="Filter due revisions by journey"
                    value={selectedJourneyFilter === 'all' ? 'all' : String(selectedJourneyFilter)}
                    onChange={(e) =>
                      setSelectedJourneyFilter(
                        e.target.value === 'all' ? 'all' : Number(e.target.value)
                      )
                    }
                    className="w-auto max-w-[160px] h-8 text-xs"
                  >
                    <option value="all">All journeys</option>
                    {journeys.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.title}
                      </option>
                    ))}
                  </Select>
                )}
              </div>

              {visibleDueItems.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    title="No revisions due"
                    description="You are caught up. Completed topics and phases appear here automatically when ready."
                    actions={
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleOpenCompletedLibrary()}
                        >
                          Browse Completed
                        </Button>
                        <LinkButton href="/journeys" variant="primary" size="sm">
                          Open Journeys
                        </LinkButton>
                      </>
                    }
                  />
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)] max-h-[560px] overflow-y-auto">
                  {visibleDueItems.map((item) => {
                    const isSelected =
                      activeTarget?.targetType === item.target_type &&
                      activeTarget?.targetId === item.target_id;
                    return (
                      <li key={item.schedule_id}>
                        <ListRow
                          role="button"
                          tabIndex={0}
                          aria-current={isSelected ? 'true' : undefined}
                          onClick={() =>
                            selectTargetSafely({
                              targetType: item.target_type,
                              targetId: item.target_id,
                              title: item.target_title,
                              journeyId: item.journey_id,
                              journeyTitle: item.journey_title,
                              sectionTitle: item.section_title,
                              hasFlashcards: item.has_flashcards,
                              hasQuiz: item.has_quiz,
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              selectTargetSafely({
                                targetType: item.target_type,
                                targetId: item.target_id,
                                title: item.target_title,
                                journeyId: item.journey_id,
                                journeyTitle: item.journey_title,
                                sectionTitle: item.section_title,
                                hasFlashcards: item.has_flashcards,
                                hasQuiz: item.has_quiz,
                              });
                            }
                          }}
                          className={`cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--brand-soft)]/60 border-l-2 border-l-[var(--brand-accent)]'
                              : ''
                          }`}
                          title={
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate font-semibold text-[var(--text-main)]">
                                {item.target_title}
                              </span>
                            </span>
                          }
                          meta={
                            <span className="block truncate">
                              <span className="capitalize">{item.target_type}</span>
                              {item.journey_title ? ` · ${item.journey_title}` : ''}
                              {item.section_title ? ` · ${item.section_title}` : ''}
                              {item.repetitions > 0 ? ` · ${item.repetitions} reviews` : ''}
                            </span>
                          }
                          trailing={
                            <div className="flex flex-col items-end gap-1">
                              <span className="text-[11px] font-medium text-[var(--status-warning-text)]">
                                Due now
                              </span>
                              <div className="flex items-center gap-1">
                                {item.has_flashcards && <Badge variant="info">Cards</Badge>}
                                {item.has_quiz && <Badge variant="info">Quiz</Badge>}
                              </div>
                            </div>
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </section>

          <section aria-label="Revision session workspace" className="lg:col-span-8">
            {activeTarget ? (
              <RevisionSessionWorkspace
                key={`${activeTarget.targetType}:${activeTarget.targetId}`}
                target={activeTarget}
                onSessionCompleted={handleSessionCompleted}
                onBack={() => setActiveTarget(null)}
                onActiveWorkChange={setHasUncompletedWork}
              />
            ) : (
              <EmptyState
                title="Select a topic or phase to review"
                description="Choose a due item from the queue on the left—or open completed material—to study flashcards, take a revision quiz, and log your session."
              />
            )}
          </section>
        </div>
      )}

      <ConfirmDialog
        open={pendingTarget !== null}
        onClose={() => setPendingTarget(null)}
        onConfirm={() => {
          const next = pendingTarget;
          setPendingTarget(null);
          setHasUncompletedWork(false);
          if (next) {
            setActiveTarget(next);
            setShowLibraryPicker(false);
          }
        }}
        title="Switch revision item?"
        description="Your flashcard ratings and quiz score in the current session are saved on the server, though you have not clicked Complete Revision yet. Switch to the selected item anyway?"
        confirmLabel="Switch Item"
        variant="primary"
      />
    </div>
  );
}
