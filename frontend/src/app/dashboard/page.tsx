'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapIcon, Plus, RefreshCw } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import {
  ContinueLearningCard,
  LearningProgressCard,
  OtherJourneysSection,
  RecentActivityFeed,
  RevisionOverviewCard,
  UpNextQueueCard,
} from '@/components/dashboard';
import {
  Button,
  EmptyState,
  ErrorState,
  LinkButton,
  PageHeader,
  SkeletonCard,
  SkeletonRow,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { journeyService } from '@/services/api/journeys';
import { notificationService } from '@/services/api/notifications';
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

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function DashboardContent() {
  const { user } = useAuth();

  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [journeyProgressMap, setJourneyProgressMap] = useState<Record<number, JourneyProgress>>({});
  const [spotlightFullJourney, setSpotlightFullJourney] = useState<FullJourney | null>(null);
  const [stats, setStats] = useState<DashboardStats>(INITIAL_STATS);
  const [adaptiveSummary, setAdaptiveSummary] = useState<AdaptiveLearningSummary | null>(null);
  const [dueItems, setDueItems] = useState<RevisionDueItem[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [journeyFilter, setJourneyFilter] = useState<JourneyFilter>('all');

  const lastFetchAtRef = useRef<number>(0);

  const fetchDashboardData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    }
    setErrorBanner(null);

    try {
      const [userJourneys, recSummary, dueList, unreadRes] = await Promise.all([
        journeyService.listJourneys(),
        recommendationService.getRecommendations().catch(() => null),
        revisionService.listDue().catch(() => [] as RevisionDueItem[]),
        notificationService.getUnreadCount().catch(() => ({ unread_count: 0 })),
      ]);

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

      const sorted = sortJourneysForDashboard(userJourneys, progressMap);
      const spotlight = pickSpotlightJourney(sorted, progressMap);
      const fullSpotlight = spotlight
        ? await journeyService.getFullJourney(spotlight.id).catch(() => null)
        : null;

      setJourneys(userJourneys);
      setAdaptiveSummary(recSummary);
      setDueItems(dueList);
      setUnreadNotificationsCount(unreadRes.unread_count);
      setJourneyProgressMap(progressMap);
      setStats(progressService.calculateDashboardStats(progressList));
      setSpotlightFullJourney(fullSpotlight);
      lastFetchAtRef.current = Date.now();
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
    queueMicrotask(() => {
      void fetchDashboardData(false);
    });

    const handleFocusRefresh = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetchAtRef.current > 2500) {
        void fetchDashboardData(false);
      }
    };
    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleFocusRefresh);
    return () => {
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleFocusRefresh);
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
  const allCompleted =
    journeys.length > 0 &&
    stats.completedJourneys === journeys.length &&
    stats.totalTopics > 0;

  const nextStep = useMemo(
    () =>
      spotlightJourney
        ? getNextLearningStep(spotlightJourney, spotlightFullJourney)
        : null,
    [spotlightJourney, spotlightFullJourney]
  );

  const recommendations = useMemo(
    () => buildUpNextActions(nextStep, adaptiveSummary, 4),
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
    () => deriveRecentLearningActivity(journeys, spotlightFullJourney, 5),
    [journeys, spotlightFullJourney]
  );

  const username = user?.email ? user.email.split('@')[0] : 'there';

  const headerSubtitle = isLoading
    ? 'Loading your learning workspace...'
    : journeys.length === 0
      ? 'Start with a guided roadmap or plan one with AI Mentor.'
      : dueItems.length > 0
        ? `${pluralize(dueItems.length, 'spaced review', 'spaced reviews')} due · ${pluralize(stats.completedTopics, 'topic', 'topics')} of ${stats.totalTopics} completed`
        : `${pluralize(stats.inProgressJourneys || journeys.length, stats.inProgressJourneys > 0 ? 'active roadmap' : 'saved roadmap', stats.inProgressJourneys > 0 ? 'active roadmaps' : 'saved roadmaps')} · ${stats.completedTopics} of ${stats.totalTopics} topics completed`;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-8 min-w-0">
      {/* 1. Compact Page Header */}
      <PageHeader
        title={`Welcome back, ${username}`}
        description={headerSubtitle}
        actions={
          <>
            <Button
              variant="ghost"
              size="icon"
              isLoading={isRefreshing}
              onClick={() => void fetchDashboardData(true)}
              disabled={isLoading}
              aria-label="Refresh dashboard"
              title="Refresh dashboard"
            >
              {!isRefreshing && <RefreshCw className="w-4 h-4" aria-hidden="true" />}
            </Button>

            <LinkButton href="/journeys" variant="primary" size="md">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New Journey</span>
            </LinkButton>
          </>
        }
      />

      {errorBanner ? (
        <ErrorState
          title="Could not load your dashboard"
          message={errorBanner}
          onRetry={() => void fetchDashboardData(true)}
        />
      ) : isLoading ? (
        <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
          <SkeletonCard className="h-[184px]" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <SkeletonCard className="lg:col-span-6 h-[176px]" />
            <SkeletonCard className="lg:col-span-6 h-[176px]" />
          </div>
          <div className="space-y-2">
            <SkeletonRow />
            <SkeletonRow />
          </div>
        </div>
      ) : !spotlightJourney ? (
        <EmptyState
          icon={<MapIcon className="w-5 h-5" aria-hidden="true" />}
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
          {/* 2. Dominant Focus: Continue Learning */}
          <ContinueLearningCard
            journey={spotlightJourney}
            progress={spotlightProgress}
            category={spotlightCategory}
            nextStep={nextStep}
            allCompleted={allCompleted}
          />

          {/* 3. Revision Overview and Learning Progress */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <RevisionOverviewCard
              dueItems={dueItems}
              unreadNotificationsCount={unreadNotificationsCount}
              className="lg:col-span-6"
            />
            <LearningProgressCard
              stats={stats}
              className="lg:col-span-6"
            />
          </div>

          {/* 4. Personalized Recommendations */}
          <UpNextQueueCard items={recommendations} />

          {/* 5. Other Journeys & Recent Learning Activity */}
          <OtherJourneysSection
            otherJourneys={otherJourneys}
            visibleJourneys={visibleOtherJourneys}
            journeyProgressMap={journeyProgressMap}
            journeyFilter={journeyFilter}
            onFilterChange={setJourneyFilter}
          />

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
