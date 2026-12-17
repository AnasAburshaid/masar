'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { Badge, Button, Card, EmptyState, LinkButton, ProgressBar } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { journeyService } from '@/services/api/journeys';
import { progressService } from '@/services/api/progress';
import { recommendationService } from '@/services/api/recommendations';
import { revisionService } from '@/services/api/revision';
import type { FullJourney, Journey } from '@/types/journey';
import type { DashboardStats, JourneyProgress } from '@/types/progress';
import type { AdaptiveLearningSummary } from '@/types/recommendation';
import type { RevisionDueItem } from '@/types/revision';
import { ApiError } from '@/services/api/errors';
import {
  deriveRecentLearningActivity,
  filterJourneysByStatus,
  formatRecommendationType,
  getJourneyStatusCategory,
  getNextLearningStep,
  pickSpotlightJourney,
  sortJourneysForDashboard,
  type JourneyFilter,
} from '@/lib/dashboardHelpers';

const INITIAL_STATS: DashboardStats = {
  totalJourneys: 0,
  completedJourneys: 0,
  inProgressJourneys: 0,
  notStartedJourneys: 0,
  totalTopics: 0,
  completedTopics: 0,
  inProgressTopics: 0,
  overallPercentage: 0,
};

function formatShortDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return '';
  return new Date(parsed).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function DashboardContent() {
  const { user } = useAuth();

  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [journeyProgressMap, setJourneyProgressMap] = useState<Record<number, JourneyProgress>>({});
  const [spotlightFullJourney, setSpotlightFullJourney] = useState<FullJourney | null>(null);
  const [stats, setStats] = useState<DashboardStats>(INITIAL_STATS);
  const [adaptiveSummary, setAdaptiveSummary] = useState<AdaptiveLearningSummary | null>(null);
  const [dueItems, setDueItems] = useState<RevisionDueItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [journeyFilter, setJourneyFilter] = useState<JourneyFilter>('all');

  const fetchDashboardData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    }
    setErrorBanner(null);

    try {
      const [userJourneys, recSummary, dueList] = await Promise.all([
        journeyService.listJourneys(),
        recommendationService.getRecommendations().catch(() => null),
        revisionService.listDue().catch(() => [] as RevisionDueItem[]),
      ]);

      setJourneys(userJourneys);
      setAdaptiveSummary(recSummary);
      setDueItems(dueList);

      const progressResults = await Promise.all(
        userJourneys.map(async (j) => {
          try {
            const prog = await progressService.getJourneyProgress(j.id);
            return { id: j.id, progress: prog };
          } catch {
            const fallback: JourneyProgress = {
              journey_id: j.id,
              title: j.title,
              completed_topics: 0,
              total_topics: 0,
              percentage: 0,
              is_complete: false,
              sections: [],
            };
            return { id: j.id, progress: fallback };
          }
        })
      );

      const progressMap: Record<number, JourneyProgress> = {};
      const progressList: JourneyProgress[] = [];

      for (const res of progressResults) {
        progressMap[res.id] = res.progress;
        progressList.push(res.progress);
      }

      setJourneyProgressMap(progressMap);
      setStats(progressService.calculateDashboardStats(progressList));

      const sorted = sortJourneysForDashboard(userJourneys, progressMap);
      const spotlight = pickSpotlightJourney(sorted, progressMap);
      if (spotlight) {
        try {
          const full = await journeyService.getFullJourney(spotlight.id);
          setSpotlightFullJourney(full);
        } catch {
          setSpotlightFullJourney(null);
        }
      } else {
        setSpotlightFullJourney(null);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorBanner(err.userMessage);
      } else {
        setErrorBanner('Failed to load dashboard progress. Please check your network connection.');
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      if (isMounted) {
        await fetchDashboardData(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [fetchDashboardData]);

  const sortedJourneys = useMemo(
    () => sortJourneysForDashboard(journeys, journeyProgressMap),
    [journeys, journeyProgressMap]
  );

  const spotlightJourney = useMemo(
    () => pickSpotlightJourney(sortedJourneys, journeyProgressMap),
    [sortedJourneys, journeyProgressMap]
  );

  const spotlightProgress = spotlightJourney
    ? journeyProgressMap[spotlightJourney.id]
    : undefined;
  const spotlightCategory = getJourneyStatusCategory(spotlightProgress);

  const nextStep = useMemo(
    () =>
      spotlightJourney
        ? getNextLearningStep(spotlightJourney, spotlightFullJourney)
        : null,
    [spotlightJourney, spotlightFullJourney]
  );

  // Exclude the spotlight journey from the secondary roadmaps list so journey progress is never duplicated
  const otherJourneys = useMemo(() => {
    if (!spotlightJourney) return sortedJourneys;
    return sortedJourneys.filter((j) => j.id !== spotlightJourney.id);
  }, [sortedJourneys, spotlightJourney]);

  const visibleOtherJourneys = useMemo(
    () => filterJourneysByStatus(otherJourneys, journeyProgressMap, journeyFilter),
    [otherJourneys, journeyProgressMap, journeyFilter]
  );

  const recentActivity = useMemo(
    () => deriveRecentLearningActivity(journeys, spotlightFullJourney, 4),
    [journeys, spotlightFullJourney]
  );

  const topGap = adaptiveSummary?.knowledge_gaps[0] ?? null;
  const topRecommendation = adaptiveSummary?.recommendations[0] ?? null;
  const topDueItem = dueItems[0] ?? null;

  const username = user?.email ? user.email.split('@')[0] : 'there';

  const filterTabs: Array<{ key: JourneyFilter; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'in_progress', label: 'Active' },
    { key: 'completed', label: 'Completed' },
    { key: 'not_started', label: 'Not started' },
  ];

  const headerSubtitle =
    journeys.length === 0
      ? 'Start with a guided roadmap or plan one with AI Mentor.'
      : dueItems.length > 0
        ? `${dueItems.length} spaced ${dueItems.length === 1 ? 'review' : 'reviews'} due today across ${journeys.length} ${journeys.length === 1 ? 'roadmap' : 'roadmaps'}.`
        : `${stats.inProgressJourneys > 0 ? `${stats.inProgressJourneys} active` : `${journeys.length} saved`} ${journeys.length === 1 ? 'roadmap' : 'roadmaps'} · ${stats.completedTopics} of ${stats.totalTopics} topics completed.`;

  return (
    <div className="max-w-5xl mx-auto space-y-7 pb-10">
      {/* 1. Compact Header with Clear Single Primary Hierarchy */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.025em] text-[var(--text-main)]">
            Welcome back, {username}
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-[var(--text-muted)]">
            {headerSubtitle}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => fetchDashboardData(true)}
            disabled={isRefreshing || isLoading}
            aria-label="Refresh dashboard"
            title="Refresh dashboard"
          >
            <svg
              className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[var(--brand-accent)]' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.9}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </Button>

          <LinkButton href="/journeys" variant="primary" size="md">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
            </svg>
            <span>New Journey</span>
          </LinkButton>
        </div>
      </header>

      {/* Error Alert */}
      {errorBanner && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-[var(--status-danger-bg)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-[var(--status-danger-text)] text-xs"
        >
          <span>{errorBanner}</span>
          <Button variant="danger" size="sm" onClick={() => fetchDashboardData(true)}>
            Retry
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-6">
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse h-44" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse h-40" />
            <div className="lg:col-span-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse h-40" />
          </div>
        </div>
      ) : !spotlightJourney ? (
        <EmptyState
          title="Create your first learning roadmap"
          description="Build a structured curriculum manually or let AI Mentor convert your goals or syllabus into clear phases and projects."
          actions={
            <>
              <LinkButton href="/journeys" variant="primary" size="md">
                Create Journey
              </LinkButton>
              <LinkButton href="/chat" variant="secondary" size="md">
                Plan with AI Mentor
              </LinkButton>
            </>
          }
        />
      ) : (
        <>
          {/* 2. Primary Focus: Continue Learning */}
          <Card aria-label="Continue learning" padding="lg">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-3 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={spotlightCategory === 'completed' ? 'success' : 'brand'} dot>
                    {spotlightCategory === 'in_progress'
                      ? 'Continue learning'
                      : spotlightCategory === 'not_started'
                        ? 'Up next'
                        : 'Completed roadmap'}
                  </Badge>
                  {nextStep?.sectionTitle && (
                    <span className="text-xs text-[var(--text-muted)] truncate">
                      {nextStep.sectionTitle}
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  <h2 className="text-xl sm:text-2xl font-semibold text-[var(--text-main)] leading-snug">
                    {spotlightJourney.title}
                  </h2>
                  {nextStep?.itemTitle ? (
                    <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                      Next {nextStep.itemType === 'project' ? 'project' : 'module'}:{' '}
                      <span className="font-medium text-[var(--text-main)]">
                        {nextStep.itemTitle}
                      </span>
                    </p>
                  ) : spotlightJourney.description ? (
                    <p className="text-xs sm:text-sm text-[var(--text-muted)] line-clamp-2 max-w-2xl">
                      {spotlightJourney.description}
                    </p>
                  ) : null}
                </div>

                {spotlightProgress && (
                  <div className="max-w-lg space-y-1.5 pt-0.5">
                    <ProgressBar
                      value={spotlightProgress.percentage}
                      tone={spotlightCategory === 'completed' ? 'success' : 'brand'}
                      size="md"
                      label={`${spotlightJourney.title} progress`}
                    />
                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                      <span>
                        {spotlightProgress.completed_topics} of {spotlightProgress.total_topics} topics done
                        {spotlightProgress.sections.length > 0
                          ? ` across ${spotlightProgress.sections.length} phases`
                          : ''}
                      </span>
                      <span className="font-semibold text-[var(--text-main)]">
                        {spotlightProgress.percentage}%
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap sm:flex-nowrap lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
                <LinkButton
                  href={nextStep?.href || `/journeys/${spotlightJourney.id}`}
                  variant="primary"
                  size="md"
                >
                  <span>
                    {spotlightCategory === 'not_started' ? 'Start Journey' : 'Continue Learning'}
                  </span>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M9 5l7 7-7 7" />
                  </svg>
                </LinkButton>

                <Link
                  href={`/journeys/${spotlightJourney.id}`}
                  className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] px-2 py-1 text-center"
                >
                  View roadmap overview
                </Link>
              </div>
            </div>
          </Card>

          {/* 3. Today's Learning & Revision Overview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Today's Learning / Next Step */}
            <Card className="lg:col-span-7 flex flex-col justify-between gap-4" padding="md">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[var(--text-main)]">
                    Today&apos;s Next Step
                  </h2>
                  <Link
                    href="/assessments"
                    className="text-xs font-medium text-[var(--brand-text)] hover:underline"
                  >
                    Assessments
                  </Link>
                </div>

                <ul className="divide-y divide-[var(--border-subtle)]">
                  {nextStep?.itemTitle && (
                    <li className="py-2.5 first:pt-0 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Badge variant="brand">Up next</Badge>
                          <span className="text-xs font-semibold text-[var(--text-main)] truncate">
                            {nextStep.itemTitle}
                          </span>
                        </div>
                        {nextStep.sectionTitle && (
                          <p className="text-xs text-[var(--text-muted)] pl-1">
                            {nextStep.sectionTitle}
                          </p>
                        )}
                      </div>
                      <Link
                        href={nextStep.href}
                        className="text-xs font-semibold text-[var(--brand-text)] hover:underline shrink-0 pt-0.5"
                      >
                        Open
                      </Link>
                    </li>
                  )}

                  {topGap ? (
                    <li className="py-2.5 last:pb-0 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Badge variant="warning">Focus gap</Badge>
                          <span className="text-xs font-semibold text-[var(--text-main)] truncate">
                            {topGap.topic_name}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] line-clamp-2">
                          {topGap.remedy}
                        </p>
                      </div>
                      <Link
                        href={
                          topGap.related_journey_id
                            ? `/journeys/${topGap.related_journey_id}`
                            : '/assessments'
                        }
                        className="text-xs font-semibold text-[var(--brand-text)] hover:underline shrink-0 pt-0.5"
                      >
                        Review
                      </Link>
                    </li>
                  ) : topRecommendation ? (
                    <li className="py-2.5 last:pb-0 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Badge variant="info">
                            {formatRecommendationType(topRecommendation.recommendation_type)}
                          </Badge>
                          <span className="text-xs font-semibold text-[var(--text-main)] truncate">
                            {topRecommendation.title}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] line-clamp-2">
                          {topRecommendation.reason}
                        </p>
                      </div>
                      <Link
                        href={
                          topRecommendation.journey_id
                            ? `/journeys/${topRecommendation.journey_id}`
                            : '/journeys'
                        }
                        className="text-xs font-semibold text-[var(--brand-text)] hover:underline shrink-0 pt-0.5"
                      >
                        Open
                      </Link>
                    </li>
                  ) : (
                    <li className="py-2.5 last:pb-0 flex items-center justify-between gap-3 text-xs">
                      <span className="text-[var(--text-muted)]">
                        Test your understanding on any topic to unlock targeted recommendations.
                      </span>
                      <Link
                        href="/assessments"
                        className="font-semibold text-[var(--brand-text)] hover:underline shrink-0"
                      >
                        Take quiz
                      </Link>
                    </li>
                  )}
                </ul>
              </div>
            </Card>

            {/* Revision Overview */}
            <Card className="lg:col-span-5 flex flex-col justify-between gap-4" padding="md">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[var(--text-main)]">
                    Revision Overview
                  </h2>
                  <Badge
                    variant={dueItems.length > 0 ? 'warning' : 'success'}
                    dot
                  >
                    {dueItems.length > 0 ? `${dueItems.length} due` : 'Caught up'}
                  </Badge>
                </div>

                {topDueItem ? (
                  <div className="space-y-2">
                    <p className="text-xs text-[var(--text-muted)]">
                      Next scheduled review:
                    </p>
                    <p className="text-sm font-semibold text-[var(--text-main)] leading-snug">
                      {topDueItem.target_title}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {topDueItem.journey_title}
                    </p>
                    {dueItems.length > 1 && (
                      <p className="text-[11px] text-[var(--text-subtle)]">
                        +{dueItems.length - 1} more queued in Revision Center
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    No spaced reviews are due right now. Completed modules automatically enter your recall queue.
                  </p>
                )}
              </div>

              <div>
                <LinkButton
                  href={
                    topDueItem
                      ? `/revision?targetType=${topDueItem.target_type}&targetId=${topDueItem.target_id}`
                      : '/revision'
                  }
                  variant={topDueItem ? 'primary' : 'secondary'}
                  size="sm"
                  className="w-full"
                >
                  {topDueItem ? 'Start Spaced Review' : 'Open Revision Center'}
                </LinkButton>
              </div>
            </Card>
          </div>

          {/* 4. Overall Learning Progress Strip */}
          <Card padding="sm" className="grid grid-cols-2 sm:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
            <div className="px-2">
              <span className="text-[11px] font-medium text-[var(--text-muted)] block">
                Overall Mastery
              </span>
              <span className="mt-0.5 block text-xl font-semibold tabular-nums text-[var(--brand-text)]">
                {stats.overallPercentage}%
              </span>
            </div>
            <div className="px-2 pt-2 sm:pt-0">
              <span className="text-[11px] font-medium text-[var(--text-muted)] block">
                Topics Completed
              </span>
              <span className="mt-0.5 block text-xl font-semibold tabular-nums text-[var(--text-main)]">
                {stats.completedTopics}
                <span className="text-xs font-normal text-[var(--text-muted)]">
                  /{stats.totalTopics}
                </span>
              </span>
            </div>
            <div className="px-2 pt-2 sm:pt-0">
              <span className="text-[11px] font-medium text-[var(--text-muted)] block">
                Active Roadmaps
              </span>
              <span className="mt-0.5 block text-xl font-semibold tabular-nums text-[var(--text-main)]">
                {stats.inProgressJourneys}
              </span>
            </div>
            <div className="px-2 pt-2 sm:pt-0">
              <span className="text-[11px] font-medium text-[var(--text-muted)] block">
                Completed Roadmaps
              </span>
              <span className="mt-0.5 block text-xl font-semibold tabular-nums text-[var(--text-main)]">
                {stats.completedJourneys}
              </span>
            </div>
          </Card>

          {/* 5. Other Journeys (Non-Spotlight only — zero duplication) */}
          {otherJourneys.length > 0 && (
            <section className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-sm sm:text-base font-semibold text-[var(--text-main)]">
                    Other Journeys ({otherJourneys.length})
                  </h2>
                  <Link
                    href="/journeys"
                    className="text-xs font-medium text-[var(--brand-text)] hover:underline"
                  >
                    Manage all
                  </Link>
                </div>

                {otherJourneys.length > 2 && (
                  <div
                    role="tablist"
                    aria-label="Filter other journeys"
                    className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
                  >
                    {filterTabs.map((tab) => {
                      const active = journeyFilter === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setJourneyFilter(tab.key)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--bg-surface)] text-[var(--text-main)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {visibleOtherJourneys.length === 0 ? (
                <Card variant="subtle" padding="sm" className="text-center space-y-1.5">
                  <p className="text-xs text-[var(--text-muted)]">
                    No other journeys match this status filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => setJourneyFilter('all')}
                    className="text-xs font-medium text-[var(--brand-text)] hover:underline cursor-pointer"
                  >
                    Show all
                  </button>
                </Card>
              ) : (
                <Card padding="none" className="overflow-hidden divide-y divide-[var(--border-subtle)]">
                  {visibleOtherJourneys.map((journey) => {
                    const prog = journeyProgressMap[journey.id] || {
                      journey_id: journey.id,
                      title: journey.title,
                      completed_topics: 0,
                      total_topics: 0,
                      percentage: 0,
                      is_complete: false,
                      sections: [],
                    };
                    const category = getJourneyStatusCategory(prog);
                    const badgeVariant =
                      category === 'completed'
                        ? 'success'
                        : category === 'in_progress'
                          ? 'info'
                          : 'neutral';
                    const progressTone =
                      category === 'completed'
                        ? 'success'
                        : category === 'in_progress'
                          ? 'brand'
                          : 'neutral';

                    return (
                      <Link
                        key={journey.id}
                        href={`/journeys/${journey.id}`}
                        className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[var(--bg-subtle)]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2.5">
                            <h3 className="text-sm font-semibold text-[var(--text-main)] truncate">
                              {journey.title}
                            </h3>
                            <Badge variant={badgeVariant}>
                              {category === 'completed'
                                ? 'Done'
                                : category === 'in_progress'
                                  ? 'Active'
                                  : 'New'}
                            </Badge>
                          </div>
                          {journey.description && (
                            <p className="text-xs text-[var(--text-muted)] line-clamp-1">
                              {journey.description}
                            </p>
                          )}
                        </div>

                        <div className="w-full sm:w-48 shrink-0 space-y-1">
                          <ProgressBar
                            value={prog.percentage}
                            tone={progressTone}
                            size="sm"
                            label={`${journey.title} progress`}
                          />
                          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                            <span>
                              {prog.completed_topics}/{prog.total_topics} topics
                            </span>
                            <span className="font-semibold text-[var(--text-main)]">
                              {prog.percentage}%
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </Card>
              )}
            </section>
          )}

          {/* 6. Recent Activity (Shown only when real timestamps exist) */}
          {recentActivity.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm sm:text-base font-semibold text-[var(--text-main)]">
                Recent Learning Activity
              </h2>
              <Card padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
                {recentActivity.map((event) => (
                  <Link
                    key={event.id}
                    href={event.href}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--bg-subtle)]/50 transition-colors text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          event.kind === 'completed_item'
                            ? 'bg-[var(--status-success-dot)]'
                            : 'bg-[var(--brand-accent)]'
                        }`}
                      />
                      <span className="font-medium text-[var(--text-main)] truncate">
                        {event.title}
                      </span>
                      <span className="text-[var(--text-muted)] truncate hidden sm:inline">
                        — {event.context}
                      </span>
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                      {formatShortDate(event.timestamp)}
                    </span>
                  </Link>
                ))}
              </Card>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <DashboardContent />
      </AppLayout>
    </ProtectedRoute>
  );
}
