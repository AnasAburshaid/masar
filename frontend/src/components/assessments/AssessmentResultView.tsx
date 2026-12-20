'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, RotateCcw } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  InlineAlert,
  LinkButton,
  ListRow,
  PageHeader,
  ProgressBar,
  SkeletonCard,
  StatTile,
  Tabs,
} from '@/components/ui';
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
    if (!attemptResult || !effectiveTopicId || isRetaking) return;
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
      <div className="max-w-5xl mx-auto py-4 space-y-5">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (loadError || !attemptResult || !performance) {
    return (
      <div className="max-w-3xl mx-auto py-10 space-y-4">
        <ErrorState
          title="Could not open attempt results"
          message={loadError || 'Attempt not found or you do not have permission to view it.'}
          onRetry={() => void loadResultData()}
        />
        <div className="flex justify-center">
          <LinkButton href="/assessments" variant="secondary" size="sm">
            Back to Assessments
          </LinkButton>
        </div>
      </div>
    );
  }

  if (attemptResult.status !== 'completed') {
    return (
      <div className="max-w-3xl mx-auto py-10">
        <Card padding="lg" className="space-y-4">
          <Badge variant="warning">In Progress</Badge>
          <h1 className="text-xl font-semibold text-[var(--text-main)]">
            {assessment?.title ?? 'Assessment Attempt'}
          </h1>
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">
            This attempt has not been submitted yet. Complete and submit your answers to view the score, explanations, and concept feedback.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {effectiveTopicId && (
              <LinkButton
                href={`/topics/${effectiveTopicId}/assessment?attemptId=${attemptResult.id}&assessmentId=${attemptResult.assessment_id}${journeyId ? `&journeyId=${journeyId}` : ''}`}
                variant="primary"
                size="sm"
              >
                Continue Assessment
              </LinkButton>
            )}
            <LinkButton href={topicAssessmentHref} variant="secondary" size="sm">
              Topic Assessments
            </LinkButton>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-14">
      <PageHeader
        breadcrumb={
          <span className="inline-flex items-center gap-1.5">
            <Link href="/assessments" className="hover:text-[var(--text-main)]">
              Assessments
            </Link>
            <span aria-hidden="true">/</span>
            {effectiveTopicId && (
              <>
                <Link href={topicAssessmentHref} className="hover:text-[var(--text-main)]">
                  Topic Assessment
                </Link>
                <span aria-hidden="true">/</span>
              </>
            )}
            <span className="text-[var(--text-main)] font-medium">
              Attempt #{attemptResult.id}
            </span>
          </span>
        }
        title={assessment?.title ?? `Assessment #${attemptResult.assessment_id}`}
        description={performance.summaryMessage}
        actions={
          <>
            <LinkButton href={topicAssessmentHref} variant="secondary" size="sm">
              Topic Assessments
            </LinkButton>
            {journeyId && (
              <LinkButton href={`/journeys/${journeyId}`} variant="secondary" size="sm">
                Back to Journey
              </LinkButton>
            )}
            <Button
              variant="primary"
              size="sm"
              isLoading={isRetaking}
              disabled={!effectiveTopicId}
              onClick={() => void handleRetake()}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retake Assessment</span>
            </Button>
          </>
        }
      />

      {actionError && (
        <InlineAlert
          variant="error"
          message={actionError}
          onDismiss={() => setActionError(null)}
        />
      )}

      {/* Overall Score Summary */}
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={attemptResult.passed ? 'success' : 'warning'}>
                {performance.statusLabel}
              </Badge>
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                Submitted {formatTimestamp(attemptResult.submitted_at)}
              </span>
            </div>
            <div className="flex items-baseline gap-2.5 tabular-nums">
              <span className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-main)]">
                {performance.percentageRounded}%
              </span>
              <span className="text-sm font-medium text-[var(--text-muted)]">
                {attemptResult.score} of {attemptResult.total_questions} correct
              </span>
            </div>
          </div>

          <div className="w-full sm:w-64">
            <ProgressBar
              value={performance.percentageRounded}
              tone={attemptResult.passed ? 'success' : 'warning'}
              size="md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-[var(--border-subtle)]">
          <StatTile
            label="Correct answers"
            value={performance.correctCount}
            tone="success"
          />
          <StatTile
            label="Incorrect answers"
            value={performance.incorrectCount}
            tone={performance.incorrectCount > 0 ? 'warning' : 'default'}
          />
          <StatTile
            label="Concepts evaluated"
            value={conceptBreakdown.length}
            tone="brand"
          />
        </div>

        {conceptBreakdown.length > 0 && (
          <div className="space-y-2 pt-2">
            <h2 className="text-xs font-semibold text-[var(--text-main)]">
              Performance by tested concept
            </h2>
            <div className="flex flex-wrap gap-2">
              {conceptBreakdown.map((item) => (
                <Badge key={item.concept} variant={item.mastered ? 'success' : 'danger'}>
                  <span>{item.concept}</span>
                  <span className="tabular-nums font-semibold ml-1">
                    {item.correct}/{item.total}
                  </span>
                </Badge>
              ))}
            </div>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[var(--text-main)]">
              Question review and explanations
            </h2>

            <Tabs
              variant="segmented"
              ariaLabel="Filter reviewed questions"
              value={reviewFilter}
              onChange={(id) => setReviewFilter(id)}
              items={[
                { id: 'all', label: 'All', count: attemptResult.results.length },
                { id: 'incorrect', label: 'Incorrect', count: performance.incorrectCount },
                { id: 'correct', label: 'Correct', count: performance.correctCount },
              ]}
            />
          </div>

          {filteredQuestions.length === 0 ? (
            <EmptyState
              title="No questions in this filter"
              description="Switch tabs above to inspect the rest of your responses."
            />
          ) : (
            <div className="space-y-4">
              {filteredQuestions.map((item) => {
                const displayNumber = item.order_index + 1;
                return (
                  <Card key={item.question_id} padding="md" className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="neutral">Question {displayNumber}</Badge>
                        <Badge variant={item.is_correct ? 'success' : 'danger'}>
                          {item.is_correct ? 'Correct' : 'Incorrect'}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="neutral" className="capitalize">
                          {item.difficulty}
                        </Badge>
                        <Badge variant="info">{item.tested_concept}</Badge>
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
                        let letterClasses = 'bg-[var(--bg-subtle)] text-[var(--text-muted)]';
                        let statusTag: string | null = null;

                        if (isCorrectOpt) {
                          optionClasses =
                            'border-[var(--status-success-dot)]/60 bg-[var(--status-success-bg)] text-[var(--text-main)]';
                          letterClasses = 'bg-[var(--status-success-dot)] text-white';
                          statusTag = isSelected ? 'Your answer · Correct' : 'Correct answer';
                        } else if (isSelected) {
                          optionClasses =
                            'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--text-main)]';
                          letterClasses = 'bg-[var(--status-danger-text)] text-white';
                          statusTag = 'Your answer';
                        }

                        return (
                          <li
                            key={idx}
                            className={`p-3 rounded-[var(--radius-md)] border flex items-start justify-between gap-3 ${optionClasses}`}
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <span
                                className={`w-6 h-6 rounded-[var(--radius-sm)] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 ${letterClasses}`}
                              >
                                {isCorrectOpt && isSelected ? (
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  letter
                                )}
                              </span>
                              <span className="text-xs sm:text-sm leading-relaxed break-words pt-0.5">
                                {optText}
                              </span>
                            </div>

                            {statusTag && (
                              <Badge
                                variant={isCorrectOpt ? 'success' : 'danger'}
                                className="shrink-0 mt-0.5"
                              >
                                {statusTag}
                              </Badge>
                            )}
                          </li>
                        );
                      })}
                    </ul>

                    <div className="p-3.5 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] space-y-1">
                      <div className="text-xs font-semibold text-[var(--text-main)]">
                        Explanation
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                        {item.explanation}
                      </p>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        <aside className="lg:col-span-4 lg:sticky lg:top-6">
          <Card padding="none" className="overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-main)]">Attempt history</h2>
              <Badge variant="neutral">{completedHistory.length}</Badge>
            </div>

            {completedHistory.length === 0 ? (
              <p className="p-4 text-xs text-[var(--text-muted)]">
                No completed attempts recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)] max-h-[420px] overflow-y-auto">
                {completedHistory.map((item, idx) => {
                  const isCurrent = item.id === attemptResult.id;
                  const attemptNumber = completedHistory.length - idx;
                  const href = `/assessments/attempts/${item.id}${
                    effectiveTopicId
                      ? `?topicId=${effectiveTopicId}${journeyId ? `&journeyId=${journeyId}` : ''}`
                      : ''
                  }`;

                  return (
                    <li key={item.id}>
                      <ListRow
                        className={isCurrent ? 'bg-[var(--brand-soft)]/50' : ''}
                        title={
                          <Link
                            href={href}
                            aria-current={isCurrent ? 'page' : undefined}
                            className="font-semibold text-[var(--text-main)] hover:text-[var(--brand-text)] tabular-nums"
                          >
                            Attempt #{attemptNumber}
                            {isCurrent && (
                              <span className="ml-1.5 text-[11px] font-medium text-[var(--brand-text)]">
                                (Viewing)
                              </span>
                            )}
                          </Link>
                        }
                        meta={formatTimestamp(item.submitted_at)}
                        trailing={
                          <Badge variant={item.passed ? 'success' : 'warning'}>
                            {item.score}/{item.total_questions} ({Math.round(item.percentage)}%)
                          </Badge>
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
