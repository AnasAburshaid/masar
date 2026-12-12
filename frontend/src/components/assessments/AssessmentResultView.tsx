'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError } from '@/services/api/errors';
import { assessmentService } from '@/services/api/assessments';
import type {
  Assessment,
  AssessmentAttemptResult,
  AssessmentAttemptSummary,
} from '@/types/assessment';
import {
  formatPerformanceSummary,
  summarizeConceptPerformance,
} from './assessmentSummary';

interface AssessmentResultViewProps {
  attemptId: number;
  topicIdOverride?: number | null;
  journeyId?: number | null;
}

type ReviewFilter = 'all' | 'incorrect' | 'correct';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'In progress';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function AssessmentResultView({
  attemptId,
  topicIdOverride = null,
  journeyId = null,
}: AssessmentResultViewProps) {
  const router = useRouter();
  const [attemptResult, setAttemptResult] = useState<AssessmentAttemptResult | null>(null);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [attemptHistory, setAttemptHistory] = useState<AssessmentAttemptSummary[]>([]);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRetaking, setIsRetaking] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadResultData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    setActionError(null);
    try {
      const result = await assessmentService.getAttemptResult(attemptId);
      const [assessmentData, historyList] = await Promise.all([
        assessmentService.getAssessment(result.assessment_id),
        assessmentService.listAttempts(result.assessment_id),
      ]);
      setAttemptResult(result);
      setAssessment(assessmentData);
      setAttemptHistory(historyList);
    } catch (err: unknown) {
      setLoadError(
        err instanceof ApiError
          ? err.userMessage
          : 'Unable to load assessment attempt results.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const result = await assessmentService.getAttemptResult(attemptId);
        const [assessmentData, historyList] = await Promise.all([
          assessmentService.getAssessment(result.assessment_id),
          assessmentService.listAttempts(result.assessment_id),
        ]);
        if (!active) return;
        setAttemptResult(result);
        setAssessment(assessmentData);
        setAttemptHistory(historyList);
        setLoadError(null);
      } catch (err: unknown) {
        if (!active) return;
        setLoadError(
          err instanceof ApiError
            ? err.userMessage
            : 'Unable to load assessment attempt results.'
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [attemptId]);

  const effectiveTopicId = topicIdOverride ?? assessment?.topic_id ?? null;
  const topicAssessmentHref = effectiveTopicId
    ? `/topics/${effectiveTopicId}/assessment${journeyId ? `?journeyId=${journeyId}` : ''}`
    : '/assessments';

  const performance = useMemo(
    () => (attemptResult ? formatPerformanceSummary(attemptResult) : null),
    [attemptResult]
  );

  const conceptBreakdown = useMemo(
    () => (attemptResult ? summarizeConceptPerformance(attemptResult.results) : []),
    [attemptResult]
  );

  const filteredQuestions = useMemo(() => {
    if (!attemptResult) return [];
    const ordered = [...attemptResult.results].sort((a, b) => a.order_index - b.order_index);
    if (reviewFilter === 'incorrect') return ordered.filter((q) => !q.is_correct);
    if (reviewFilter === 'correct') return ordered.filter((q) => q.is_correct);
    return ordered;
  }, [attemptResult, reviewFilter]);

  const completedHistory = useMemo(
    () => attemptHistory.filter((a) => a.status === 'completed'),
    [attemptHistory]
  );

  const handleRetake = async () => {
    if (!attemptResult || !effectiveTopicId) return;
    setIsRetaking(true);
    setActionError(null);
    try {
      const freshAttempt = await assessmentService.startAttempt(attemptResult.assessment_id);
      const query = new URLSearchParams({
        attemptId: String(freshAttempt.id),
        assessmentId: String(attemptResult.assessment_id),
      });
      if (journeyId) query.set('journeyId', String(journeyId));
      router.push(`/topics/${effectiveTopicId}/assessment?${query.toString()}`);
    } catch (err: unknown) {
      setActionError(
        err instanceof ApiError
          ? err.userMessage
          : 'Could not start a retake attempt. Please try again.'
      );
      setIsRetaking(false);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto py-8 space-y-6 animate-pulse">
        <div className="h-4 w-48 rounded bg-[var(--bg-subtle)]" />
        <div className="h-36 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
        <div className="h-64 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
      </div>
    );
  }

  if (loadError || !attemptResult || !performance) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="p-6 sm:p-8 rounded-2xl bg-[var(--bg-surface)] border border-rose-300 dark:border-rose-900/60 space-y-4">
          <h1 className="text-xl font-bold text-[var(--text-main)]">
            Could not open attempt results
          </h1>
          <p className="text-sm text-rose-700 dark:text-rose-300 leading-relaxed">
            {loadError || 'Attempt not found or you do not have permission to view it.'}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void loadResultData()}
              className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              Try Again
            </button>
            <Link
              href="/assessments"
              className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors"
            >
              Back to Assessments
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (attemptResult.status !== 'completed') {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="p-6 sm:p-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 text-xs font-semibold">
            In Progress
          </span>
          <h1 className="text-xl font-bold text-[var(--text-main)]">
            {assessment?.title ?? 'Assessment Attempt'}
          </h1>
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">
            This attempt has not been submitted yet. Complete and submit your answers to view the score, explanations, and concept feedback.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {effectiveTopicId && (
              <Link
                href={`/topics/${effectiveTopicId}/assessment?attemptId=${attemptResult.id}&assessmentId=${attemptResult.assessment_id}${journeyId ? `&journeyId=${journeyId}` : ''}`}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-xs font-semibold transition-colors"
              >
                Continue Assessment
              </Link>
            )}
            <Link
              href={topicAssessmentHref}
              className="px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors"
            >
              Back to Topic Assessments
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-14">
      {/* Breadcrumb + Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <Link href="/assessments" className="hover:text-[var(--text-main)] transition-colors">
            Assessments
          </Link>
          <span aria-hidden="true">/</span>
          {effectiveTopicId && (
            <>
              <Link href={topicAssessmentHref} className="hover:text-[var(--text-main)] transition-colors">
                Topic Workspace
              </Link>
              <span aria-hidden="true">/</span>
            </>
          )}
          <span className="text-[var(--text-main)] font-medium">Attempt #{attemptResult.id}</span>
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isRetaking || !effectiveTopicId}
            onClick={() => void handleRetake()}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-60 text-white dark:text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            {isRetaking ? 'Starting Retake...' : 'Retake Assessment'}
          </button>
          <Link
            href={topicAssessmentHref}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors"
          >
            Topic Assessments
          </Link>
          {journeyId && (
            <Link
              href={`/journeys/${journeyId}`}
              className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors"
            >
              Back to Journey
            </Link>
          )}
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="font-semibold hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Overall Score & Performance Summary Card */}
      <section className="p-6 sm:p-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  attemptResult.passed
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                }`}
              >
                {performance.statusLabel}
              </span>
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                Submitted {formatTimestamp(attemptResult.submitted_at)}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[var(--text-main)] break-words">
              {assessment?.title ?? `Assessment #${attemptResult.assessment_id}`}
            </h1>
            <p className="text-sm text-[var(--text-muted)] max-w-[68ch] leading-relaxed">
              {performance.summaryMessage}
            </p>
          </div>

          <div className="flex items-baseline gap-2.5 shrink-0 tabular-nums md:text-right">
            <span className="text-4xl sm:text-5xl font-bold tracking-tight text-[var(--text-main)]">
              {performance.percentageRounded}%
            </span>
            <span className="text-sm sm:text-base font-medium text-[var(--text-muted)]">
              ({attemptResult.score}/{attemptResult.total_questions})
            </span>
          </div>
        </div>

        {/* Stat Strip */}
        <div className="grid grid-cols-3 gap-3 pt-4 border-t border-[var(--border-subtle)]">
          <div className="p-3.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-muted)]">Correct answers</div>
            <div className="text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5">
              {performance.correctCount}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-muted)]">Incorrect answers</div>
            <div className="text-xl font-bold tabular-nums text-rose-700 dark:text-rose-300 mt-0.5">
              {performance.incorrectCount}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-muted)]">Concepts evaluated</div>
            <div className="text-xl font-bold tabular-nums text-[var(--text-main)] mt-0.5">
              {conceptBreakdown.length}
            </div>
          </div>
        </div>

        {/* Tested Concepts Breakdown */}
        {conceptBreakdown.length > 0 && (
          <div className="space-y-2.5 pt-2">
            <h2 className="text-xs sm:text-sm font-semibold text-[var(--text-main)]">
              Performance by tested concept
            </h2>
            <div className="flex flex-wrap gap-2">
              {conceptBreakdown.map((item) => (
                <div
                  key={item.concept}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs ${
                    item.mastered
                      ? 'border-emerald-500/30 bg-emerald-500/8 text-emerald-800 dark:text-emerald-200'
                      : 'border-rose-500/30 bg-rose-500/8 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  <span className="font-medium">{item.concept}</span>
                  <span className="tabular-nums font-semibold">
                    {item.correct}/{item.total}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Detailed Question-by-Question Review */}
        <section className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base sm:text-lg font-semibold text-[var(--text-main)]">
              Question review and explanations
            </h2>

            <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 gap-1">
              {(
                [
                  { key: 'all', label: `All (${attemptResult.results.length})` },
                  { key: 'incorrect', label: `Incorrect (${performance.incorrectCount})` },
                  { key: 'correct', label: `Correct (${performance.correctCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setReviewFilter(tab.key)}
                  aria-pressed={reviewFilter === tab.key}
                  className={`px-3 py-1 rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    reviewFilter === tab.key
                      ? 'bg-[var(--bg-subtle)] text-[var(--text-main)] font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredQuestions.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center text-xs sm:text-sm text-[var(--text-muted)]">
              No questions match this filter.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredQuestions.map((item) => {
                const displayNumber = item.order_index + 1;
                return (
                  <article
                    key={item.question_id}
                    className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-[var(--bg-subtle)] text-xs font-semibold tabular-nums text-[var(--text-main)]">
                          Question {displayNumber}
                        </span>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            item.is_correct
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {item.is_correct ? 'Correct' : 'Incorrect'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)] capitalize">
                          {item.difficulty}
                        </span>
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          {item.tested_concept}
                        </span>
                      </div>
                    </div>

                    <h3 className="text-sm sm:text-base font-medium text-[var(--text-main)] leading-relaxed max-w-[70ch] break-words">
                      {item.prompt}
                    </h3>

                    <ul className="space-y-2">
                      {item.options.map((optText, idx) => {
                        const isSelected = idx === item.selected_option_index;
                        const isCorrectOpt = idx === item.correct_option_index;
                        const letter = OPTION_LETTERS[idx] ?? String(idx + 1);

                        let optionClasses =
                          'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)]';
                        let badgeClasses = 'bg-[var(--bg-subtle)] text-[var(--text-muted)]';
                        let statusTag: string | null = null;

                        if (isCorrectOpt) {
                          optionClasses =
                            'border-emerald-600/60 dark:border-emerald-500/60 bg-emerald-500/8 text-[var(--text-main)]';
                          badgeClasses =
                            'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950';
                          statusTag = isSelected ? 'Your answer · Correct' : 'Correct answer';
                        } else if (isSelected) {
                          optionClasses =
                            'border-rose-500/60 bg-rose-500/8 text-[var(--text-main)]';
                          badgeClasses = 'bg-rose-600 text-white';
                          statusTag = 'Your answer';
                        }

                        return (
                          <li
                            key={idx}
                            className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${optionClasses}`}
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <span
                                className={`w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${badgeClasses}`}
                              >
                                {letter}
                              </span>
                              <span className="text-xs sm:text-sm leading-relaxed break-words pt-0.5">
                                {optText}
                              </span>
                            </div>

                            {statusTag && (
                              <span
                                className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-md mt-0.5 ${
                                  isCorrectOpt
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {statusTag}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>

                    <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)]/70 border border-[var(--border-subtle)] space-y-1">
                      <div className="text-xs font-semibold text-[var(--text-main)]">
                        Explanation
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                        {item.explanation}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Attempt History Sidebar for This Assessment */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-[var(--text-main)]">
              Attempt history
            </h2>
            <span className="text-xs font-medium tabular-nums px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)]">
              {completedHistory.length}
            </span>
          </div>

          {completedHistory.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No completed attempts recorded yet.
            </p>
          ) : (
            <ul className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {completedHistory.map((item, idx) => {
                const isCurrent = item.id === attemptResult.id;
                const attemptNumber = completedHistory.length - idx;
                const href = `/assessments/attempts/${item.id}${effectiveTopicId ? `?topicId=${effectiveTopicId}${journeyId ? `&journeyId=${journeyId}` : ''}` : ''}`;

                return (
                  <li key={item.id}>
                    <Link
                      href={href}
                      aria-current={isCurrent ? 'page' : undefined}
                      className={`block p-3 rounded-xl border transition-colors ${
                        isCurrent
                          ? 'border-emerald-600/60 dark:border-emerald-500/60 bg-emerald-500/10'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-main)] tabular-nums">
                          Attempt #{attemptNumber}
                        </span>
                        <span
                          className={`text-xs font-semibold tabular-nums ${
                            item.passed
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {item.score}/{item.total_questions} ({Math.round(item.percentage)}%)
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-[var(--text-muted)]">
                        <span>{formatTimestamp(item.submitted_at)}</span>
                        {isCurrent && (
                          <span className="font-medium text-emerald-700 dark:text-emerald-300">
                            Viewing
                          </span>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          <button
            type="button"
            disabled={isRetaking || !effectiveTopicId}
            onClick={() => void handleRetake()}
            className="w-full py-2.5 px-4 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 disabled:opacity-60 text-white dark:text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            {isRetaking ? 'Starting New Attempt...' : 'Retake Without Overwriting'}
          </button>
        </aside>
      </div>
    </div>
  );
}
