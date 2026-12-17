'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import {
  ContinueLearningCard,
  OtherJourneysSection,
  RecentActivityFeed,
  RevisionOverviewCard,
  UpNextQueueCard,
} from '@/components/dashboard';
import { Button, Card, EmptyState, LinkButton, StatTile } from '@/components/ui';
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
  buildUpNextActions,
  deriveRecentLearningActivity,
  filterJourneysByStatus,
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

  const upNextActions = useMemo(
    () => buildUpNextActions(nextStep, adaptiveSummary, 3),
    [nextStep, adaptiveSummary]
  );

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

  const username = user?.email ? user.email.split('@')[0] : 'there';

  const headerSubtitle =
    journeys.length === 0
      ? 'Start with a guided roadmap or plan one with AI Mentor.'
      : dueItems.length > 0
        ? `${dueItems.length} spaced ${dueItems.length === 1 ? 'review' : 'reviews'} due today across ${journeys.length} ${journeys.length === 1 ? 'roadmap' : 'roadmaps'}.`
        : `${stats.inProgressJourneys > 0 ? `${stats.inProgressJourneys} active` : `${journeys.length} saved`} ${journeys.length === 1 ? 'roadmap' : 'roadmaps'} · ${stats.completedTopics} of ${stats.totalTopics} topics completed.`;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-24 sm:pb-12 min-w-0">
      {/* 1. Compact Header with Clear Single Primary Hierarchy */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.025em] text-[var(--text-main)] truncate">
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
            isLoading={isRefreshing}
            onClick={() => fetchDashboardData(true)}
            disabled={isLoading}
            aria-label="Refresh dashboard"
            title="Refresh dashboard"
          >
            {!isRefreshing && (
              <svg
                className="w-4 h-4"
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
            )}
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
        <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse h-44" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse h-40" />
            <div className="lg:col-span-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse h-40" />
          </div>
        </div>
      ) : !spotlightJourney ? (
        <EmptyState
          icon={
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.8}
                d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"
              />
            </svg>
          }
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
          <ContinueLearningCard
            journey={spotlightJourney}
            progress={spotlightProgress}
            category={spotlightCategory}
            nextStep={nextStep}
          />

          {/* 3. Up Next & Recommendations + Revision Overview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <UpNextQueueCard items={upNextActions} className="lg:col-span-7" />
            <RevisionOverviewCard dueItems={dueItems} className="lg:col-span-5" />
          </div>

          {/* 4. Overall Learning Progress Strip */}
          <Card
            padding="sm"
            aria-label="Overall learning progress"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-0 sm:divide-x divide-[var(--border-subtle)]"
          >
            <StatTile
              label="Overall Mastery"
              value={`${stats.overallPercentage}%`}
              tone="brand"
              className="rounded-xl sm:rounded-none bg-[var(--bg-subtle)]/50 sm:bg-transparent p-3 sm:p-0 sm:px-3 first:sm:pl-2"
            />
            <StatTile
              label="Topics Completed"
              value={stats.completedTopics}
              suffix={`/${stats.totalTopics}`}
              className="rounded-xl sm:rounded-none bg-[var(--bg-subtle)]/50 sm:bg-transparent p-3 sm:p-0 sm:px-3"
            />
            <StatTile
              label="Active Roadmaps"
              value={stats.inProgressJourneys}
              className="rounded-xl sm:rounded-none bg-[var(--bg-subtle)]/50 sm:bg-transparent p-3 sm:p-0 sm:px-3"
            />
            <StatTile
              label="Completed Roadmaps"
              value={stats.completedJourneys}
              className="rounded-xl sm:rounded-none bg-[var(--bg-subtle)]/50 sm:bg-transparent p-3 sm:p-0 sm:px-3"
            />
          </Card>

          {/* 5. Other Journeys */}
          <OtherJourneysSection
            otherJourneys={otherJourneys}
            visibleJourneys={visibleOtherJourneys}
            journeyProgressMap={journeyProgressMap}
            journeyFilter={journeyFilter}
            onFilterChange={setJourneyFilter}
          />

          {/* 6. Recent Learning Activity */}
          <RecentActivityFeed events={recentActivity} />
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
