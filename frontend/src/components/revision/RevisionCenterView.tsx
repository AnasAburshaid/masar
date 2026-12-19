'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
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

  const loadCompletedTargetsLibrary = useCallback(
    async (journeyList: Journey[], dueList: RevisionDueItem[]) => {
      setIsLoadingLibrary(true);
      try {
        const dueKeys = new Set(dueList.map((d) => `${d.target_type}:${d.target_id}`));
        const gathered: CompletedTargetOption[] = [];

        const sectionEntries = await Promise.all(
          journeyList.map(async (j) => {
            const secs = await sectionService.listSections(j.id).catch(() => []);
            return { journey: j, sections: secs };
          })
        );

        await Promise.all(
          sectionEntries.map(async ({ journey, sections }) => {
            await Promise.all(
              sections.map(async (sec) => {
                const topics = await topicService.listTopics(sec.id).catch(() => []);
                const completedTopics = topics.filter((t) => t.is_completed);
                for (const t of completedTopics) {
                  gathered.push({
                    targetType: 'topic',
                    targetId: t.id,
                    title: t.title,
                    journeyId: journey.id,
                    journeyTitle: journey.title,
                    sectionTitle: sec.title,
                    isDue: dueKeys.has(`topic:${t.id}`),
                  });
                }
                if (topics.length > 0 && completedTopics.length === topics.length) {
                  gathered.push({
                    targetType: 'section',
                    targetId: sec.id,
                    title: sec.title,
                    journeyId: journey.id,
                    journeyTitle: journey.title,
                    sectionTitle: null,
                    isDue: dueKeys.has(`section:${sec.id}`),
                  });
                }
              })
            );
          })
        );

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

      if ((paramType === 'topic' || paramType === 'section') && Number.isInteger(paramId) && paramId > 0) {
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
      if (active) {
        await loadRevisionCenter();
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [loadRevisionCenter]);

  const handleOpenCompletedLibrary = async () => {
    const nextShow = !showLibraryPicker;
    setShowLibraryPicker(nextShow);
    if (nextShow && completedOptions.length === 0 && journeys.length > 0) {
      await loadCompletedTargetsLibrary(journeys, dueItems);
    }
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
  };

  const visibleDueItems =
    selectedJourneyFilter === 'all'
      ? dueItems
      : dueItems.filter((item) => item.journey_id === selectedJourneyFilter);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[var(--text-main)]">
            Revision Center
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Review due topics and sections with flashcards and short quizzes tailored to your recall history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleOpenCompletedLibrary()}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
          >
            {showLibraryPicker ? 'Hide Completed Picker' : 'Browse Completed Material'}
          </button>
          <button
            type="button"
            onClick={() => void loadRevisionCenter()}
            className="px-3.5 py-2 rounded-xl bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] text-xs font-semibold transition-colors cursor-pointer"
          >
            Refresh Queue
          </button>
        </div>
      </div>

      {/* Due Notifications Strip */}
      {unreadNotices.length > 0 && (
        <div className="p-4 rounded-2xl bg-[var(--brand-soft)] border border-[var(--brand-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className="mt-1 w-2 h-2 rounded-full bg-[var(--brand-highlight)] shrink-0"
            />
            <div>
              <p className="text-xs font-semibold text-[var(--text-main)]">
                {unreadNotices.length} due revision notification{unreadNotices.length === 1 ? '' : 's'}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {unreadNotices[0].title}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              await notificationService.markAllRead().catch(() => undefined);
              setUnreadNotices([]);
            }}
            className="text-xs font-semibold text-[var(--brand-text)] hover:underline self-start sm:self-center cursor-pointer"
          >
            Mark all read
          </button>
        </div>
      )}

      {/* Optional Completed Target Browser (for revising/inspecting any completed topic or section) */}
      {showLibraryPicker && (
        <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                Completed Topics & Sections
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Open flashcards, quizzes, or review history for any completed learning target.
              </p>
            </div>
          </div>

          {isLoadingLibrary ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 animate-pulse">
              <div className="h-16 rounded-xl bg-[var(--bg-subtle)]" />
              <div className="h-16 rounded-xl bg-[var(--bg-subtle)]" />
            </div>
          ) : completedOptions.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No completed topics yet. Mark topics completed inside a{' '}
              <Link href="/journeys" className="underline font-medium text-[var(--text-main)]">
                journey
              </Link>{' '}
              to unlock revision material.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {completedOptions.map((opt) => (
                <button
                  key={`${opt.targetType}:${opt.targetId}`}
                  type="button"
                  onClick={() => {
                    setActiveTarget(opt);
                    setShowLibraryPicker(false);
                  }}
                  className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--brand-border)] text-left space-y-1 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      {opt.targetType}
                    </span>
                    {opt.isDue && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                        Due now
                      </span>
                    )}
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
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Main Split View */}
      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-4 h-72 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
          <div className="lg:col-span-8 h-96 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Due Queue */}
          <section
            aria-label="Due revision queue"
            className={`lg:col-span-4 space-y-3 ${activeTarget ? 'hidden md:block' : 'block'}`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                Due Now ({visibleDueItems.length})
              </h2>

              {journeys.length > 1 && (
                <select
                  aria-label="Filter due revisions by journey"
                  value={selectedJourneyFilter === 'all' ? 'all' : String(selectedJourneyFilter)}
                  onChange={(e) =>
                    setSelectedJourneyFilter(
                      e.target.value === 'all' ? 'all' : Number(e.target.value)
                    )
                  }
                  className="px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-main)]"
                >
                  <option value="all">All journeys</option>
                  {journeys.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {visibleDueItems.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3 text-center">
                <p className="text-sm font-semibold text-[var(--text-main)]">
                  No revisions due right now
                </p>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  You&apos;re caught up. Completed topics and sections appear here automatically when
                  ready for reinforcement.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleOpenCompletedLibrary()}
                    className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] cursor-pointer"
                  >
                    Browse Completed
                  </button>
                  <Link
                    href="/journeys"
                    className="px-3 py-1.5 rounded-xl bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] text-xs font-semibold transition-colors"
                  >
                    Open Journeys
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleDueItems.map((item) => {
                  const isSelected =
                    activeTarget?.targetType === item.target_type &&
                    activeTarget?.targetId === item.target_id;
                  return (
                    <button
                      key={item.schedule_id}
                      type="button"
                      onClick={() =>
                        setActiveTarget({
                          targetType: item.target_type,
                          targetId: item.target_id,
                          title: item.target_title,
                          journeyId: item.journey_id,
                          journeyTitle: item.journey_title,
                          sectionTitle: item.section_title,
                        })
                      }
                      className={`w-full text-left p-4 rounded-2xl border transition-colors space-y-2 cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--bg-surface)] border-[var(--brand-accent)] ring-1 ring-[var(--brand-border)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-main)] capitalize">
                          {item.target_type}
                        </span>
                        <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          Due now
                        </span>
                      </div>

                      <p className="text-sm font-semibold text-[var(--text-main)] leading-snug break-words">
                        {item.target_title}
                      </p>

                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {item.journey_title}
                        {item.section_title ? ` · ${item.section_title}` : ''}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-muted)] pt-0.5">
                        {item.has_flashcards && (
                          <span className="px-2 py-0.5 rounded bg-[var(--bg-subtle)]">
                            Flashcards ready
                          </span>
                        )}
                        {item.has_quiz && (
                          <span className="px-2 py-0.5 rounded bg-[var(--bg-subtle)]">
                            Quiz ready
                          </span>
                        )}
                        {item.repetitions > 0 && (
                          <span>{item.repetitions} prior review(s)</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right Column: Active Revision Session Workspace */}
          <section aria-label="Revision session workspace" className="lg:col-span-8">
            {activeTarget ? (
              <RevisionSessionWorkspace
                key={`${activeTarget.targetType}:${activeTarget.targetId}`}
                target={activeTarget}
                onSessionCompleted={handleSessionCompleted}
                onBack={() => setActiveTarget(null)}
              />
            ) : (
              <div className="p-8 sm:p-12 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center space-y-2.5">
                <h2 className="text-base font-semibold text-[var(--text-main)]">
                  Select a target to begin reviewing
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
                  Pick a due item from the queue on the left—or open your completed topics and
                  sections—to study flashcards, take a quick quiz, and log your review.
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
