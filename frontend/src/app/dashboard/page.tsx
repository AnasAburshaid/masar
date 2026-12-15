'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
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
          <button
            type="button"
            onClick={() => fetchDashboardData(true)}
            disabled={isRefreshing || isLoading}
            aria-label="Refresh dashboard"
            title="Refresh dashboard"
            className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border-subtle)] transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 cursor-pointer"
          >
            <svg
              className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-teal-600 dark:text-teal-400' : ''}`}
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
          </button>

          <Link
            href="/chat"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
            </svg>
            <span>Ask AI</span>
          </Link>

          <Link
            href="/journeys"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
            </svg>
            <span>New Journey</span>
          </Link>
        </div>
      </header>

      {/* Error Alert */}
      {errorBanner && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 flex items-center justify-between gap-3 text-rose-800 dark:text-rose-200 text-xs"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => fetchDashboardData(true)}
            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shrink-0 transition-colors cursor-pointer"
          >
            Retry
          </button>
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
            <section
              aria-label="Current learning focus"
              className="rounded-2xl border border-teal-200/80 dark:border-teal-500/25 bg-gradient-to-br from-teal-50/80 via-[var(--bg-surface)] to-sky-50/70 dark:from-teal-950/35 dark:via-[var(--bg-surface)] dark:to-sky-950/25 p-6 sm:p-7"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-3 min-w-0 flex-1">
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-teal-700 dark:text-teal-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
                    <span>
                      {spotlightCategory === 'in_progress'
                        ? 'Current focus'
                        : spotlightCategory === 'not_started'
                          ? 'Up next'
                          : 'Completed'}
                    </span>
                  </div>

                  <h2 className="text-xl sm:text-2xl font-semibold text-[var(--text-main)] leading-snug">
                    {spotlightJourney.title}
                  </h2>

                  {spotlightProgress && (
                    <div className="max-w-md space-y-1.5">
                      <div className="w-full h-2 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-300"
                          style={{ width: `${spotlightProgress.percentage}%` }}
                        />
                      </div>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">
                        {spotlightProgress.completed_topics} of {spotlightProgress.total_topics} topics done ({spotlightProgress.percentage}%)
                      </p>
                    </div>
                  )}

                  <div className="pt-1">
                    <Link
                      href={`/journeys/${spotlightJourney.id}`}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
                    >
                      <span>
                        {spotlightCategory === 'not_started' ? 'Start Journey' : 'Continue Learning'}
                      </span>
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M9 5l7 7-7 7" />
                      </svg>
                    </Link>
                  </div>
                </div>

                {/* 3 Quiet Overview Numbers */}
                <div className="grid grid-cols-3 gap-6 lg:pl-8 lg:border-l border-[var(--border-subtle)] shrink-0">
                  <div>
                    <span className="text-xs text-[var(--text-muted)] block">Mastery</span>
                    <span className="mt-1 block text-2xl font-semibold tabular-nums text-teal-700 dark:text-teal-300">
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
                    className="group rounded-lg -m-1.5 p-1.5 hover:bg-[var(--bg-surface)]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
                  >
                    <span className="text-xs text-[var(--text-muted)] group-hover:text-[var(--text-main)] block">
                      Due today
                    </span>
                    <span
                      className={`mt-1 block text-2xl font-semibold tabular-nums ${
                        dueItems.length > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[var(--text-main)]'
                      }`}
                    >
                      {dueItems.length}
                    </span>
                  </Link>
                </div>
              </div>
            </section>
          ) : (
            <section className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center space-y-3">
              <h2 className="text-lg font-semibold text-[var(--text-main)]">
                Create your first learning roadmap
              </h2>
              <p className="text-sm text-[var(--text-muted)] max-w-md mx-auto">
                Build a journey manually or let AI Mentor design a week-by-week plan for you.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/journeys"
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 transition-colors"
                >
                  Create Journey
                </Link>
                <Link
                  href="/chat"
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30 transition-colors"
                >
                  Plan with AI Mentor
                </Link>
              </div>
            </section>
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

                    const badgeClass =
                      category === 'completed'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : category === 'in_progress'
                          ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]';

                    const barClass =
                      category === 'completed'
                        ? 'bg-emerald-500'
                        : category === 'in_progress'
                          ? 'bg-sky-500'
                          : 'bg-slate-300 dark:bg-slate-600';

                    return (
                      <Link
                        key={journey.id}
                        href={`/journeys/${journey.id}`}
                        className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-teal-500/45 p-5 flex flex-col justify-between gap-4 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="text-sm font-semibold text-[var(--text-main)] group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors leading-snug">
                              {journey.title}
                            </h3>
                            <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 ${badgeClass}`}>
                              {category === 'completed'
                                ? 'Done'
                                : category === 'in_progress'
                                  ? 'Active'
                                  : 'New'}
                            </span>
                          </div>

                          {journey.description && (
                            <p className="text-xs text-[var(--text-muted)] line-clamp-1">
                              {journey.description}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <div className="w-full h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                              style={{ width: `${prog.percentage}%` }}
                            />
                          </div>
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
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        topDueItem ? 'bg-amber-500' : 'bg-emerald-500'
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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                >
                  <span>{topDueItem ? 'Start review' : 'Open Revision Center'}</span>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </div>

              {/* 2. Top Adaptive Insight */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        topGap ? 'bg-amber-500' : 'bg-sky-500'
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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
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
              </div>

              {/* 3. AI Mentor */}
              <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-500/25 bg-indigo-50/50 dark:bg-indigo-950/20 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-indigo-500" />
                    <span className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  <span>Open AI Mentor</span>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </div>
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
