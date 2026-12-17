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
import { Journey } from '@/types/journey';
import { JourneyProgress, DashboardStats } from '@/types/progress';
import { AdaptiveLearningSummary } from '@/types/recommendation';
import { RevisionDueItem } from '@/types/revision';
import { ApiError } from '@/services/api/errors';
import {
  filterJourneysByStatus,
  formatRecommendationType,
  getJourneyStatusCategory,
  JourneyFilter,
  pickSpotlightJourney,
  sortJourneysForDashboard,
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

  const visibleJourneys = useMemo(
    () => filterJourneysByStatus(sortedJourneys, journeyProgressMap, journeyFilter),
    [sortedJourneys, journeyProgressMap, journeyFilter]
  );

  const spotlightJourney = useMemo(
    () => pickSpotlightJourney(sortedJourneys, journeyProgressMap),
    [sortedJourneys, journeyProgressMap]
  );

  const spotlightProgress = spotlightJourney
    ? journeyProgressMap[spotlightJourney.id]
    : undefined;
  const spotlightCategory = getJourneyStatusCategory(spotlightProgress);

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

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Clean Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[var(--text-main)]">
            Welcome back, {username}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Pick up where you left off or ask AI Mentor to help plan your next step.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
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

          <LinkButton href="/chat" variant="secondary" size="md">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
            </svg>
            <span>Ask AI</span>
          </LinkButton>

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
          <Button
            variant="danger"
            size="sm"
            onClick={() => fetchDashboardData(true)}
          >
            Retry
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-6">
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse h-40" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse h-32" />
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse h-32" />
          </div>
        </div>
      ) : (
        <>
          {/* Focus Hero */}
          {spotlightJourney ? (
            <Card
              aria-label="Current learning focus"
              padding="lg"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-3 min-w-0 flex-1">
                  <Badge variant="brand" dot>
                    {spotlightCategory === 'in_progress'
                      ? 'Current focus'
                      : spotlightCategory === 'not_started'
                        ? 'Up next'
                        : 'Completed'}
                  </Badge>

                  <h2 className="text-xl sm:text-2xl font-semibold text-[var(--text-main)] leading-snug">
                    {spotlightJourney.title}
                  </h2>

                  {spotlightProgress && (
                    <div className="max-w-md space-y-1.5">
                      <ProgressBar
                        value={spotlightProgress.percentage}
                        tone="brand"
                        size="md"
                        label={`${spotlightJourney.title} completion`}
                      />
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">
                        {spotlightProgress.completed_topics} of {spotlightProgress.total_topics} topics done ({spotlightProgress.percentage}%)
                      </p>
                    </div>
                  )}

                  <div className="pt-1">
                    <LinkButton
                      href={`/journeys/${spotlightJourney.id}`}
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
                  </div>
                </div>

                {/* 3 Quiet Overview Numbers */}
                <div className="grid grid-cols-3 gap-6 lg:pl-8 lg:border-l border-[var(--border-subtle)] shrink-0">
                  <div>
                    <span className="text-xs text-[var(--text-muted)] block">Mastery</span>
                    <span className="mt-1 block text-2xl font-semibold tabular-nums text-[var(--brand-text)]">
                      {stats.overallPercentage}%
                    </span>
                  </div>

                  <div>
                    <span className="text-xs text-[var(--text-muted)] block">Topics</span>
                    <span className="mt-1 block text-2xl font-semibold tabular-nums text-[var(--text-main)]">
                      {stats.completedTopics}
                      <span className="text-sm font-normal text-[var(--text-muted)]">
                        /{stats.totalTopics}
                      </span>
                    </span>
                  </div>

                  <Link
                    href="/revision"
                    className="group rounded-lg -m-1.5 p-1.5 hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]"
                  >
                    <span className="text-xs text-[var(--text-muted)] group-hover:text-[var(--text-main)] block">
                      Due today
                    </span>
                    <span
                      className={`mt-1 block text-2xl font-semibold tabular-nums ${
                        dueItems.length > 0
                          ? 'text-[var(--status-warning-text)]'
                          : 'text-[var(--text-main)]'
                      }`}
                    >
                      {dueItems.length}
                    </span>
                  </Link>
                </div>
              </div>
            </Card>
          ) : (
            <EmptyState
              title="Create your first learning roadmap"
              description="Build a journey manually or let AI Mentor design a week-by-week plan for you."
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
          )}

          {/* Your Journeys Grid */}
          {journeys.length > 0 && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-base font-semibold text-[var(--text-main)]">
                    Your Journeys
                  </h2>
                  <Link
                    href="/journeys"
                    className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline"
                  >
                    View all
                  </Link>
                </div>

                {journeys.length > 2 && (
                  <div
                    role="tablist"
                    aria-label="Filter journeys"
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
                          className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs'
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

              {visibleJourneys.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center space-y-2">
                  <p className="text-sm text-[var(--text-muted)]">
                    No journeys match this filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => setJourneyFilter('all')}
                    className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Show all journeys
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleJourneys.map((journey) => {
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
                        className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--brand-border)] p-5 flex flex-col justify-between gap-4 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="text-sm font-semibold text-[var(--text-main)] group-hover:text-[var(--brand-text)] transition-colors leading-snug">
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

                        <div className="space-y-1.5">
                          <ProgressBar
                            value={prog.percentage}
                            tone={progressTone}
                            size="sm"
                            label={`${journey.title} progress`}
                          />
                          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                            <span>
                              {prog.completed_topics} / {prog.total_topics} topics
                            </span>
                            <span className="font-semibold text-[var(--text-main)]">
                              {prog.percentage}%
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Compact Action Strip */}
          <section aria-label="Suggested actions" className="space-y-4">
            <h2 className="text-base font-semibold text-[var(--text-main)]">
              Up Next
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* 1. Revision Action */}
              <Card className="flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        topDueItem
                          ? 'bg-[var(--status-warning-dot)]'
                          : 'bg-[var(--status-success-dot)]'
                      }`}
                    />
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      Spaced Revision
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--text-main)] leading-snug">
                    {topDueItem
                      ? `${dueItems.length} ${dueItems.length === 1 ? 'topic' : 'topics'} due for review`
                      : 'All reviews caught up'}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2">
                    {topDueItem
                      ? `Next up: ${topDueItem.target_title} (${topDueItem.journey_title}).`
                      : 'Complete topics or practice flashcards anytime in Revision Center.'}
                  </p>
                </div>

                <Link
                  href={
                    topDueItem
                      ? `/revision?targetType=${topDueItem.target_type}&targetId=${topDueItem.target_id}`
                      : '/revision'
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-text)] hover:underline"
                >
                  <span>{topDueItem ? 'Start review' : 'Open Revision Center'}</span>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </Card>

              {/* 2. Top Adaptive Insight */}
              <Card className="flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        topGap
                          ? 'bg-[var(--status-warning-dot)]'
                          : 'bg-[var(--status-info-dot)]'
                      }`}
                    />
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      {topGap
                        ? 'Focus Gap'
                        : topRecommendation
                          ? formatRecommendationType(topRecommendation.recommendation_type)
                          : 'Study Suggestion'}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--text-main)] leading-snug">
                    {topGap
                      ? topGap.topic_name
                      : topRecommendation
                        ? topRecommendation.title
                        : 'Keep steady momentum'}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2">
                    {topGap
                      ? topGap.remedy
                      : topRecommendation
                        ? topRecommendation.reason
                        : 'Take a topic quiz or review your notes to unlock tailored recommendations.'}
                  </p>
                </div>

                <Link
                  href={
                    topGap?.related_journey_id
                      ? `/journeys/${topGap.related_journey_id}`
                      : topRecommendation?.journey_id
                        ? `/journeys/${topRecommendation.journey_id}`
                        : '/assessments'
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--status-info-text)] hover:underline"
                >
                  <span>
                    {topGap?.related_journey_id || topRecommendation?.journey_id
                      ? 'Open journey'
                      : 'Practice assessments'}
                  </span>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </Card>

              {/* 3. AI Mentor */}
              <Card className="flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[var(--brand-accent)]" />
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      AI Mentor
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--text-main)] leading-snug">
                    Plan or clarify difficult concepts
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2">
                    Generate a structured roadmap, ask follow-up questions, or summarize study documents.
                  </p>
                </div>

                <Link
                  href="/chat"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-text)] hover:underline"
                >
                  <span>Open AI Mentor</span>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </Card>
            </div>
          </section>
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
