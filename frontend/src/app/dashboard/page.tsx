'use client';

import React, { useEffect, useState, useCallback } from 'react';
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
import { ApiError } from '@/services/api/errors';

function DashboardContent() {
  const { user } = useAuth();

  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [journeyProgressMap, setJourneyProgressMap] = useState<Record<number, JourneyProgress>>({});
  const [stats, setStats] = useState<DashboardStats>({
    totalJourneys: 0,
    completedJourneys: 0,
    inProgressJourneys: 0,
    notStartedJourneys: 0,
    totalTopics: 0,
    completedTopics: 0,
    inProgressTopics: 0,
    overallPercentage: 0,
  });
  const [adaptiveSummary, setAdaptiveSummary] = useState<AdaptiveLearningSummary | null>(null);
  const [dueRevisionCount, setDueRevisionCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [expandedJourneyId, setExpandedJourneyId] = useState<number | null>(null);

  const fetchDashboardData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    }
    setErrorBanner(null);

    try {
      const userJourneys = await journeyService.listJourneys();
      setJourneys(userJourneys);

      const progressPromises = userJourneys.map(async (j) => {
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
      });

      const progressResults = await Promise.all(progressPromises);
      const progressMap: Record<number, JourneyProgress> = {};
      const progressList: JourneyProgress[] = [];

      for (const res of progressResults) {
        progressMap[res.id] = res.progress;
        progressList.push(res.progress);
      }

      setJourneyProgressMap(progressMap);
      setStats(progressService.calculateDashboardStats(progressList));

      try {
        const [recSummary, dueList] = await Promise.all([
          recommendationService.getRecommendations().catch(() => null),
          revisionService.listDue().catch(() => []),
        ]);
        setAdaptiveSummary(recSummary);
        setDueRevisionCount(dueList.length);
      } catch {
        setAdaptiveSummary(null);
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

  const toggleExpandJourney = (id: number) => {
    setExpandedJourneyId((prev) => (prev === id ? null : id));
  };

  const username = user?.email ? user.email.split('@')[0] : 'there';

  return (
    <div className="space-y-8">
      {/* Clean Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[var(--border-subtle)]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[var(--text-main)]">
            Welcome back, {username}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Your active roadmaps, mastery overview, and AI mentor guidance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => fetchDashboardData(true)}
            disabled={isRefreshing || isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-main)] border border-[var(--border-subtle)] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <svg
              className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-emerald-600 dark:text-emerald-400' : 'text-[var(--text-muted)]'}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            <span>{isRefreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>

          <Link
            href="/revision"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-main)] border border-[var(--border-subtle)] transition-colors"
          >
            <span>Revision Center</span>
            {dueRevisionCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950 text-[10px] font-bold">
                {dueRevisionCount}
              </span>
            )}
          </Link>

          <Link
            href="/chat"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
            </svg>
            <span>Open AI Mentor</span>
          </Link>

          <Link
            href="/journeys"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 active:scale-[0.98] transition-all"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.3} d="M12 4v16m8-8H4" />
            </svg>
            <span>New Journey</span>
          </Link>
        </div>
      </div>

      {/* Error Alert */}
      {errorBanner && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 flex items-center justify-between gap-3 text-rose-800 dark:text-rose-200 text-xs"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => fetchDashboardData(true)}
            className="font-semibold underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse h-40" />
            <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse h-40" />
          </div>
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse h-56" />
        </div>
      ) : (
        <>
          {/* Bento Row 1: Mastery Spotlight (5 cols) + Stats & Distribution (7 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  Overall Mastery
                </span>
                <span className="text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {stats.completedTopics}/{stats.totalTopics} topics
                </span>
              </div>

              <div className="text-4xl font-bold tabular-nums tracking-tight text-[var(--text-main)]">
                {stats.overallPercentage}%
              </div>

              <div className="space-y-2">
                <div className="w-full bg-[var(--bg-subtle)] rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-emerald-600 dark:bg-emerald-500 h-2 rounded-full transition-all duration-500"
                    style={{ width: `${stats.overallPercentage}%` }}
                  />
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  {stats.inProgressTopics} topics remaining across {stats.totalJourneys} journeys
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col justify-between gap-5">
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <span className="text-xs font-medium text-[var(--text-muted)] block">
                    Journeys
                  </span>
                  <div className="mt-1 text-2xl font-bold tabular-nums text-[var(--text-main)]">
                    {stats.totalJourneys}
                  </div>
                </div>
                <div>
                  <span className="text-xs font-medium text-[var(--text-muted)] block">
                    Mastered
                  </span>
                  <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {stats.completedTopics}
                  </div>
                </div>
                <div>
                  <span className="text-xs font-medium text-[var(--text-muted)] block">
                    Pending
                  </span>
                  <div className="mt-1 text-2xl font-bold tabular-nums text-[var(--text-main)]">
                    {stats.inProgressTopics}
                  </div>
                </div>
              </div>

              {stats.totalJourneys > 0 && (
                <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                    <span className="font-medium text-[var(--text-main)]">Journey Status</span>
                    <span>
                      {stats.completedJourneys} finished · {stats.inProgressJourneys} active · {stats.notStartedJourneys} queued
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--bg-subtle)] flex overflow-hidden gap-0.5">
                    {stats.completedJourneys > 0 && (
                      <div
                        className="bg-emerald-500 transition-all duration-500"
                        style={{ width: `${(stats.completedJourneys / stats.totalJourneys) * 100}%` }}
                      />
                    )}
                    {stats.inProgressJourneys > 0 && (
                      <div
                        className="bg-amber-400 transition-all duration-500"
                        style={{ width: `${(stats.inProgressJourneys / stats.totalJourneys) * 100}%` }}
                      />
                    )}
                    {stats.notStartedJourneys > 0 && (
                      <div
                        className="bg-zinc-300 dark:bg-zinc-600 transition-all duration-500"
                        style={{ width: `${(stats.notStartedJourneys / stats.totalJourneys) * 100}%` }}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bento Row 2: Journeys List (7 cols) + AI Mentor & Next Steps Rail (5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Learning Journeys */}
            <section className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[var(--text-main)]">
                  Your Learning Journeys
                </h2>
                <Link
                  href="/journeys"
                  className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  View all
                </Link>
              </div>

              {journeys.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--text-main)]">
                    No learning journeys yet
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] max-w-xs mx-auto">
                    Create a journey or ask AI Mentor to draft a structured roadmap for you.
                  </p>
                  <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                    <Link
                      href="/journeys"
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 transition-colors"
                    >
                      Create journey
                    </Link>
                    <Link
                      href="/chat"
                      className="px-4 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[var(--text-main)] transition-colors"
                    >
                      Plan with AI Mentor
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {journeys.map((journey) => {
                    const prog = journeyProgressMap[journey.id] || {
                      journey_id: journey.id,
                      title: journey.title,
                      completed_topics: 0,
                      total_topics: 0,
                      percentage: 0,
                      is_complete: false,
                      sections: [],
                    };

                    const isExpanded = expandedJourneyId === journey.id;
                    const isFinished = prog.is_complete && prog.total_topics > 0;
                    const isStarted = prog.completed_topics > 0 && !isFinished;

                    return (
                      <div
                        key={journey.id}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <h3 className="text-sm font-semibold text-[var(--text-main)] truncate">
                                {journey.title}
                              </h3>
                              <span
                                className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${
                                  isFinished
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : isStarted
                                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                      : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                                }`}
                              >
                                {isFinished ? 'Completed' : isStarted ? 'In progress' : 'Not started'}
                              </span>
                            </div>
                            {journey.description && (
                              <p className="text-xs text-[var(--text-muted)] line-clamp-1">
                                {journey.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleExpandJourney(journey.id)}
                              className="px-3 py-1.5 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] bg-[var(--bg-subtle)]/70 hover:bg-[var(--bg-subtle)] transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <span>{isExpanded ? 'Hide' : 'Sections'}</span>
                              <svg
                                className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                aria-hidden="true"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </button>

                            <Link
                              href={`/journeys/${journey.id}`}
                              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 transition-colors"
                            >
                              Open
                            </Link>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                            <span className="text-[var(--text-muted)]">
                              {prog.completed_topics} / {prog.total_topics} topics
                            </span>
                            <span className="font-semibold text-[var(--text-main)]">
                              {prog.percentage}%
                            </span>
                          </div>
                          <div className="w-full bg-[var(--bg-subtle)] rounded-full h-1.5 overflow-hidden">
                            <div
                              className="h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-500"
                              style={{ width: `${prog.percentage}%` }}
                            />
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                            {prog.sections && prog.sections.length > 0 ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {prog.sections.map((sec) => (
                                  <div
                                    key={sec.section_id}
                                    className="p-3 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-xs space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-medium text-[var(--text-main)] truncate">
                                        {sec.title}
                                      </span>
                                      <span className="tabular-nums text-[var(--text-muted)] shrink-0">
                                        {sec.completed_topics}/{sec.total_topics}
                                      </span>
                                    </div>
                                    <div className="w-full bg-[var(--bg-subtle)] rounded-full h-1 overflow-hidden">
                                      <div
                                        className="h-1 rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all"
                                        style={{ width: `${sec.percentage}%` }}
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-[var(--text-muted)]">
                                No sections added yet.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Right: AI Mentor & Next Steps Rail */}
            <aside className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[var(--text-main)]">
                  AI Mentor &amp; Next Steps
                </h2>
                <Link
                  href="/chat"
                  className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Open chat
                </Link>
              </div>

              {adaptiveSummary && adaptiveSummary.knowledge_gaps.length > 0 && (
                <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/50 space-y-2.5">
                  <h3 className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                    Knowledge Gaps ({adaptiveSummary.knowledge_gaps.length})
                  </h3>
                  <div className="space-y-2">
                    {adaptiveSummary.knowledge_gaps.map((gap, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-[var(--bg-surface)] border border-amber-200/80 dark:border-amber-900/50 text-xs space-y-1"
                      >
                        <p className="font-semibold text-[var(--text-main)]">{gap.topic_name}</p>
                        <p className="text-[var(--text-muted)]">{gap.description}</p>
                        <p className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Suggested: {gap.remedy}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {adaptiveSummary && adaptiveSummary.recommendations.length > 0 ? (
                <div className="space-y-3">
                  {adaptiveSummary.recommendations.map((rec, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-main)]">
                          {rec.recommendation_type.replace('_', ' ')}
                        </span>
                        {rec.journey_title && (
                          <span className="text-[11px] text-[var(--text-muted)] truncate max-w-[140px]">
                            {rec.journey_title}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-[var(--text-main)]">
                        {rec.title}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                        {rec.reason}
                      </p>
                      <div className="pt-2 border-t border-[var(--border-subtle)]">
                        <Link
                          href={rec.journey_id ? `/journeys/${rec.journey_id}` : '/chat'}
                          className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          {rec.journey_id ? 'Open journey' : 'Ask AI Mentor'}
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--text-main)]">
                    Need help planning your next step?
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    Chat with AI Mentor to generate a roadmap, summarize PDFs, or get guidance tailored to your Knowledge Profile.
                  </p>
                  <Link
                    href="/chat"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 transition-colors"
                  >
                    Open AI Mentor
                  </Link>
                </div>
              )}
            </aside>
          </div>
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
