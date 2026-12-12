'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError } from '@/services/api/errors';
import { assessmentService } from '@/services/api/assessments';
import { noteService } from '@/services/api/notes';
import { topicService } from '@/services/api/topics';
import type {
  Assessment,
  AssessmentAttemptResult,
  AssessmentAttemptSummary,
  AssessmentDifficulty,
} from '@/types/assessment';
import type { Topic } from '@/types/journey';

interface TopicAssessmentWorkspaceProps {
  topicId: number;
  journeyId?: number | null;
  initialAttemptId?: number | null;
}

type WorkspaceStage = 'setup' | 'taking' | 'completed';

const QUESTION_COUNT_OPTIONS = [3, 5, 8, 10] as const;

const DIFFICULTY_OPTIONS: Array<{
  value: AssessmentDifficulty;
  label: string;
  hint: string;
}> = [
  { value: 'easy', label: 'Easy', hint: 'Core concepts and definitions' },
  { value: 'medium', label: 'Medium', hint: 'Applied reasoning and trade-offs' },
  { value: 'hard', label: 'Hard', hint: 'Edge cases and system depth' },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function TopicAssessmentWorkspace({
  topicId,
  journeyId = null,
  initialAttemptId = null,
}: TopicAssessmentWorkspaceProps) {
  const router = useRouter();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [savedAssessments, setSavedAssessments] = useState<Assessment[]>([]);
  const [attemptsByAssessment, setAttemptsByAssessment] = useState<
    Record<number, AssessmentAttemptSummary[]>
  >({});
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Setup state
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [difficulty, setDifficulty] = useState<AssessmentDifficulty>('medium');
  const [isGenerating, setIsGenerating] = useState(false);
  const [startingAssessmentId, setStartingAssessmentId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [insufficientContextMessage, setInsufficientContextMessage] = useState<string | null>(null);
  const [quickNoteContent, setQuickNoteContent] = useState('');
  const [isSavingNoteAndRetry, setIsSavingNoteAndRetry] = useState(false);

  // Active attempt state
  const [stage, setStage] = useState<WorkspaceStage>('setup');
  const [activeAssessment, setActiveAssessment] = useState<Assessment | null>(null);
  const [activeAttempt, setActiveAttempt] = useState<AssessmentAttemptSummary | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Completed attempt state
  const [completedResult, setCompletedResult] = useState<AssessmentAttemptResult | null>(null);

  const backHref = journeyId ? `/journeys/${journeyId}` : '/journeys';

  const loadTopicAndAssessments = useCallback(async () => {
    setIsInitialLoading(true);
    setLoadError(null);
    setActionError(null);
    const [topicResult, assessmentsResult] = await Promise.allSettled([
      topicService.getTopic(topicId),
      assessmentService.listTopicAssessments(topicId),
    ]);

    if (topicResult.status === 'rejected') {
      const err = topicResult.reason;
      setLoadError(
        err instanceof ApiError
          ? err.userMessage
          : 'Unable to load topic details and assessments.'
      );
      setIsInitialLoading(false);
      return;
    }

    setTopic(topicResult.value);
    if (assessmentsResult.status === 'fulfilled') {
      const assessmentsList = assessmentsResult.value;
      setSavedAssessments(assessmentsList);
      if (assessmentsList.length > 0) {
        const attemptEntries = await Promise.all(
          assessmentsList.map(async (item) => {
            const list = await assessmentService.listAttempts(item.id).catch(() => []);
            return [item.id, list] as const;
          })
        );
        const mapped: Record<number, AssessmentAttemptSummary[]> = {};
        for (const [id, list] of attemptEntries) {
          mapped[id] = list;
        }
        setAttemptsByAssessment(mapped);
      } else {
        setAttemptsByAssessment({});
      }
    } else {
      const err = assessmentsResult.reason;
      setSavedAssessments([]);
      setAttemptsByAssessment({});
      setActionError(
        err instanceof ApiError
          ? `Could not load saved assessments (${err.userMessage}). You can still generate a new assessment.`
          : 'Could not load saved assessments. You can still generate a new assessment.'
      );
    }
    setIsInitialLoading(false);
  }, [topicId]);

  useEffect(() => {
    let active = true;
    async function init() {
      const [topicResult, assessmentsResult] = await Promise.allSettled([
        topicService.getTopic(topicId),
        assessmentService.listTopicAssessments(topicId),
      ]);
      if (!active) return;

      if (topicResult.status === 'rejected') {
        const err = topicResult.reason;
        setLoadError(
          err instanceof ApiError
            ? err.userMessage
            : 'Unable to load topic details and assessments.'
        );
        setIsInitialLoading(false);
        return;
      }

      setTopic(topicResult.value);
      setLoadError(null);
      let loadedList: Assessment[] = [];
      if (assessmentsResult.status === 'fulfilled') {
        loadedList = assessmentsResult.value;
        setSavedAssessments(loadedList);
        if (loadedList.length > 0) {
          const attemptEntries = await Promise.all(
            loadedList.map(async (item) => {
              const list = await assessmentService.listAttempts(item.id).catch(() => []);
              return [item.id, list] as const;
            })
          );
          if (!active) return;
          const mapped: Record<number, AssessmentAttemptSummary[]> = {};
          for (const [id, list] of attemptEntries) {
            mapped[id] = list;
          }
          setAttemptsByAssessment(mapped);
        } else {
          setAttemptsByAssessment({});
        }
      } else {
        const err = assessmentsResult.reason;
        setSavedAssessments([]);
        setAttemptsByAssessment({});
        setActionError(
          err instanceof ApiError
            ? `Could not load saved assessments (${err.userMessage}). You can still generate a new assessment.`
            : 'Could not load saved assessments. You can still generate a new assessment.'
        );
      }

      if (initialAttemptId && initialAttemptId > 0) {
        try {
          const attemptData = await assessmentService.getAttemptResult(initialAttemptId);
          if (!active) return;
          if (attemptData.status === 'completed') {
            const query = new URLSearchParams({ topicId: String(topicId) });
            if (journeyId) query.set('journeyId', String(journeyId));
            router.replace(`/assessments/attempts/${attemptData.id}?${query.toString()}`);
            return;
          }
          const matchedAssessment =
            loadedList.find((a) => a.id === attemptData.assessment_id) ??
            (await assessmentService.getAssessment(attemptData.assessment_id));
          if (!active) return;
          setActiveAssessment(matchedAssessment);
          setActiveAttempt(attemptData);
          setSelectedAnswers({});
          setCurrentQuestionIndex(0);
          setCompletedResult(null);
          setStage('taking');
        } catch (err: unknown) {
          if (!active) return;
          setActionError(
            err instanceof ApiError
              ? err.userMessage
              : 'Could not resume the requested assessment attempt.'
          );
        }
      }

      if (active) setIsInitialLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, [topicId, initialAttemptId, journeyId, router]);

  const sortedQuestions = useMemo(() => {
    if (!activeAssessment) return [];
    return [...activeAssessment.questions].sort((a, b) => a.order_index - b.order_index);
  }, [activeAssessment]);

  const currentQuestion = sortedQuestions[currentQuestionIndex] ?? null;
  const totalQuestions = sortedQuestions.length;

  const answeredCount = useMemo(() => {
    return sortedQuestions.reduce(
      (count, q) => (selectedAnswers[q.id] !== undefined ? count + 1 : count),
      0
    );
  }, [sortedQuestions, selectedAnswers]);

  const unansweredCount = totalQuestions - answeredCount;
  const progressPercent =
    totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  const beginAttempt = async (assessment: Assessment) => {
    setActionError(null);
    setStartingAssessmentId(assessment.id);
    try {
      const attempt = await assessmentService.startAttempt(assessment.id);
      setActiveAssessment(assessment);
      setActiveAttempt(attempt);
      setSelectedAnswers({});
      setCurrentQuestionIndex(0);
      setCompletedResult(null);
      setStage('taking');
    } catch (err: unknown) {
      setActionError(
        err instanceof ApiError
          ? err.userMessage
          : 'Failed to start assessment attempt. Please try again.'
      );
    } finally {
      setStartingAssessmentId(null);
    }
  };

  const handleGenerateAndStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setInsufficientContextMessage(null);
    setIsGenerating(true);
    try {
      const created = await assessmentService.generateAssessment(topicId, {
        question_count: questionCount,
        difficulty,
      });
      setSavedAssessments((prev) => [created, ...prev]);
      const attempt = await assessmentService.startAttempt(created.id);
      setActiveAssessment(created);
      setActiveAttempt(attempt);
      setSelectedAnswers({});
      setCurrentQuestionIndex(0);
      setCompletedResult(null);
      setQuickNoteContent('');
      setStage('taking');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.isInsufficientTopicContext) {
        setInsufficientContextMessage(err.userMessage);
      } else {
        setActionError(
          err instanceof ApiError
            ? err.userMessage
            : 'Could not generate an assessment right now. Please try again.'
        );
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveQuickNoteAndGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickNoteContent.trim();
    if (!trimmed) {
      setActionError('Please enter study notes describing what this topic covers before generating.');
      return;
    }

    setActionError(null);
    setIsSavingNoteAndRetry(true);
    setIsGenerating(true);
    try {
      await noteService.createNote({
        topic_id: topicId,
        content: trimmed,
      });
      const created = await assessmentService.generateAssessment(topicId, {
        question_count: questionCount,
        difficulty,
      });
      setSavedAssessments((prev) => [created, ...prev]);
      const attempt = await assessmentService.startAttempt(created.id);
      setActiveAssessment(created);
      setActiveAttempt(attempt);
      setSelectedAnswers({});
      setCurrentQuestionIndex(0);
      setCompletedResult(null);
      setInsufficientContextMessage(null);
      setQuickNoteContent('');
      setStage('taking');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.isInsufficientTopicContext) {
        setInsufficientContextMessage(err.userMessage);
      } else {
        setActionError(
          err instanceof ApiError
            ? err.userMessage
            : 'Saved your note, but could not generate the assessment right now. Please try again.'
        );
      }
    } finally {
      setIsSavingNoteAndRetry(false);
      setIsGenerating(false);
    }
  };

  const handleSelectOption = (questionId: number, optionIndex: number) => {
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
    setActionError(null);
  };

  const handleJumpToNextUnanswered = () => {
    const idx = sortedQuestions.findIndex((q) => selectedAnswers[q.id] === undefined);
    if (idx !== -1) {
      setCurrentQuestionIndex(idx);
    }
  };

  const handleSubmitAttempt = async () => {
    if (!activeAttempt || !activeAssessment) return;
    if (unansweredCount > 0) {
      setActionError(
        `Please answer all remaining questions (${unansweredCount} left) before submitting.`
      );
      handleJumpToNextUnanswered();
      return;
    }

    setActionError(null);
    setIsSubmitting(true);
    try {
      const answers = sortedQuestions.map((q) => ({
        question_id: q.id,
        selected_option_index: selectedAnswers[q.id],
      }));
      const result = await assessmentService.submitAttempt(activeAttempt.id, { answers });
      setCompletedResult(result);
      setAttemptsByAssessment((prev) => ({
        ...prev,
        [activeAssessment.id]: [result, ...(prev[activeAssessment.id] ?? []).filter((a) => a.id !== result.id)],
      }));
      const query = new URLSearchParams({ topicId: String(topicId) });
      if (journeyId) query.set('journeyId', String(journeyId));
      router.push(`/assessments/attempts/${result.id}?${query.toString()}`);
    } catch (err: unknown) {
      setActionError(
        err instanceof ApiError
          ? err.userMessage
          : 'Failed to submit answers. Your selections are preserved — please retry.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isInitialLoading) {
    return (
      <div className="max-w-5xl mx-auto py-8 space-y-6 animate-pulse">
        <div className="h-4 w-44 rounded bg-[var(--bg-subtle)]" />
        <div className="h-9 w-80 rounded-lg bg-[var(--bg-subtle)]" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-72 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
          <div className="h-72 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="p-6 sm:p-8 rounded-2xl bg-[var(--bg-surface)] border border-rose-300 dark:border-rose-900/60 space-y-4">
          <h1 className="text-xl font-bold text-[var(--text-main)]">
            Could not open topic assessment
          </h1>
          <p className="text-sm text-rose-700 dark:text-rose-300 leading-relaxed">
            {loadError}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void loadTopicAndAssessments()}
              className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              Try Again
            </button>
            <Link
              href={backHref}
              className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors"
            >
              Back to Journeys
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      {/* Top Context Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Link href={backHref} className="hover:text-[var(--text-main)] transition-colors">
              {journeyId ? 'Journey' : 'Journeys'}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-[var(--text-main)] font-medium truncate">
              Topic Assessment
            </span>
          </nav>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[var(--text-main)] break-words">
            {topic?.title ?? `Topic #${topicId}`}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {stage !== 'setup' && (
            <button
              type="button"
              onClick={() => {
                setStage('setup');
                setActionError(null);
              }}
              className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
            >
              All Assessments
            </button>
          )}
          <Link
            href={backHref}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors"
          >
            Back to Topic
          </Link>
        </div>
      </div>

      {/* Insufficient / Ambiguous Topic Context Guidance */}
      {insufficientContextMessage && stage === 'setup' && (
        <div
          role="alert"
          className="p-4 sm:p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800/70 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                More topic context or study notes needed
              </h2>
              <p className="text-xs sm:text-sm text-amber-800 dark:text-amber-200/90 leading-relaxed">
                {insufficientContextMessage}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInsufficientContextMessage(null)}
              className="text-xs font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>

          <form onSubmit={handleSaveQuickNoteAndGenerate} className="space-y-2.5">
            <label
              htmlFor="quick-topic-note"
              className="block text-xs font-medium text-amber-900 dark:text-amber-200"
            >
              Add a quick study note explaining what this topic covers
            </label>
            <textarea
              id="quick-topic-note"
              rows={3}
              value={quickNoteContent}
              onChange={(e) => setQuickNoteContent(e.target.value)}
              disabled={isSavingNoteAndRetry}
              placeholder="Describe key concepts, subtopics, or reference points for this topic..."
              className="w-full rounded-xl border border-amber-300 dark:border-amber-800/80 bg-[var(--bg-surface)] px-3 py-2 text-xs sm:text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-amber-500/50"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={isSavingNoteAndRetry || !quickNoteContent.trim()}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 disabled:opacity-55 text-white dark:text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
              >
                {isSavingNoteAndRetry ? 'Saving Note & Generating...' : 'Save Note & Generate Assessment'}
              </button>
              <Link
                href={backHref}
                className="px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors"
              >
                Edit Topic in Journey
              </Link>
            </div>
          </form>
        </div>
      )}

      {/* Inline Action Error Banner */}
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

      {/* Stage 1: Configure, Generate, or Resume Saved Assessments */}
      {stage === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* AI Quiz Generator Panel */}
          <form
            onSubmit={handleGenerateAndStart}
            className="lg:col-span-7 p-6 sm:p-7 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-6"
          >
            <div className="space-y-1">
              <h2 className="text-base sm:text-lg font-semibold text-[var(--text-main)]">
                Generate a practice MCQ quiz
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                Questions focus strictly on this topic and your study notes, using parent roadmap context only when relevant.
              </p>
            </div>

            {/* Question Count Selector */}
            <fieldset className="space-y-2.5">
              <legend className="text-xs font-semibold text-[var(--text-main)]">
                Number of questions
              </legend>
              <div className="grid grid-cols-4 gap-2.5">
                {QUESTION_COUNT_OPTIONS.map((count) => {
                  const selected = questionCount === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      disabled={isGenerating}
                      aria-pressed={selected}
                      onClick={() => setQuestionCount(count)}
                      className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-semibold tabular-nums transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                        selected
                          ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      {count} Qs
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Difficulty Selector */}
            <fieldset className="space-y-2.5">
              <legend className="text-xs font-semibold text-[var(--text-main)]">
                Target difficulty
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {DIFFICULTY_OPTIONS.map((opt) => {
                  const selected = difficulty === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={isGenerating}
                      aria-pressed={selected}
                      onClick={() => setDifficulty(opt.value)}
                      className={`p-3 rounded-xl border text-left transition-[background-color,border-color,transform] duration-150 active:scale-[0.99] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                        selected
                          ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-500/10'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <div
                        className={`text-xs sm:text-sm font-semibold ${
                          selected
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-[var(--text-main)]'
                        }`}
                      >
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {isGenerating && (
              <div
                role="status"
                aria-live="polite"
                className="p-3.5 rounded-xl bg-emerald-500/8 border border-emerald-500/25 flex items-center gap-3 text-xs text-emerald-800 dark:text-emerald-200"
              >
                <span className="w-4 h-4 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin shrink-0" />
                <span>
                  Generating {questionCount} {difficulty} questions grounded in your notes and roadmap...
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={isGenerating}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-60 text-white dark:text-zinc-950 text-sm font-semibold transition-[background-color,transform] duration-150 active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              {isGenerating ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
                  <span>Generating Assessment...</span>
                </>
              ) : (
                <span>Generate &amp; Start Assessment</span>
              )}
            </button>
          </form>

          {/* Previously Generated Assessments for This Topic */}
          <div className="lg:col-span-5 p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-semibold text-[var(--text-main)]">
                Saved for this topic
              </h2>
              <span className="text-xs font-medium tabular-nums px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                {savedAssessments.length}
              </span>
            </div>

            {savedAssessments.length === 0 ? (
              <div className="py-8 px-4 rounded-xl border border-dashed border-[var(--border-subtle)] text-center space-y-1.5">
                <p className="text-xs sm:text-sm font-medium text-[var(--text-main)]">
                  No assessments generated yet
                </p>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Select a question count and difficulty on the left to create your first quiz.
                </p>
              </div>
            ) : (
              <ul className="space-y-3 max-h-[440px] overflow-y-auto pr-1">
                {savedAssessments.map((item) => {
                  const isStarting = startingAssessmentId === item.id;
                  const completedAttempts = (attemptsByAssessment[item.id] ?? []).filter(
                    (att) => att.status === 'completed'
                  );
                  return (
                    <li
                      key={item.id}
                      className="p-3.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs sm:text-sm font-medium text-[var(--text-main)] break-words">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                            {item.total_questions}{' '}
                            {item.total_questions === 1 ? 'question' : 'questions'}
                            {completedAttempts.length > 0 &&
                              ` | ${completedAttempts.length} ${completedAttempts.length === 1 ? 'attempt' : 'attempts'}`}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isStarting || isGenerating}
                          onClick={() => void beginAttempt(item)}
                          className="px-3 py-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] disabled:opacity-60 text-xs font-semibold text-[var(--text-main)] shrink-0 transition-colors cursor-pointer"
                        >
                          {isStarting
                            ? 'Starting...'
                            : completedAttempts.length > 0
                              ? 'Retake'
                              : 'Start'}
                        </button>
                      </div>

                      {completedAttempts.length > 0 && (
                        <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-1.5">
                          {completedAttempts.map((att, attIdx) => {
                            const attemptNumber = completedAttempts.length - attIdx;
                            const resultHref = `/assessments/attempts/${att.id}?topicId=${topicId}${journeyId ? `&journeyId=${journeyId}` : ''}`;
                            return (
                              <Link
                                key={att.id}
                                href={resultHref}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium tabular-nums transition-colors ${
                                  att.passed
                                    ? 'border-emerald-500/30 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15'
                                    : 'border-amber-500/30 bg-amber-500/8 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15'
                                }`}
                              >
                                <span>Attempt #{attemptNumber}</span>
                                <span>
                                  {att.score}/{att.total_questions} ({Math.round(att.percentage)}%)
                                </span>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Stage 2: Interactive MCQ Question Runner */}
      {stage === 'taking' && activeAssessment && currentQuestion && (
        <div className="space-y-5">
          {/* Quiz Header & Progress Bar */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-semibold text-[var(--text-main)] break-words">
                {activeAssessment.title}
              </h2>
              <div className="flex items-center gap-3 text-xs tabular-nums text-[var(--text-muted)]">
                <span>
                  Question <strong className="text-[var(--text-main)]">{currentQuestionIndex + 1}</strong> of{' '}
                  <strong className="text-[var(--text-main)]">{totalQuestions}</strong>
                </span>
                <span aria-hidden="true" className="text-[var(--border-strong)]">|</span>
                <span>
                  <strong className="text-emerald-700 dark:text-emerald-300">{answeredCount}</strong>/{totalQuestions} answered
                </span>
              </div>
            </div>

            <div className="w-full h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-[width] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Active Question Card */}
            <div className="lg:col-span-8 p-5 sm:p-7 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] text-xs font-semibold tabular-nums text-[var(--text-main)]">
                  Question {currentQuestionIndex + 1}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)] capitalize">
                    {currentQuestion.difficulty}
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    {currentQuestion.tested_concept}
                  </span>
                </div>
              </div>

              <h3 className="text-base sm:text-lg font-medium text-[var(--text-main)] leading-relaxed max-w-[70ch] break-words">
                {currentQuestion.prompt}
              </h3>

              {/* Four Selectable Options */}
              <div
                role="radiogroup"
                aria-label={`Options for question ${currentQuestionIndex + 1}`}
                className="space-y-3"
              >
                {currentQuestion.options.map((optionText, idx) => {
                  const isSelected = selectedAnswers[currentQuestion.id] === idx;
                  const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => handleSelectOption(currentQuestion.id, idx)}
                      className={`w-full min-h-[52px] p-3.5 sm:p-4 rounded-xl border text-left flex items-start gap-3.5 transition-[background-color,border-color,transform] duration-150 active:scale-[0.995] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                        isSelected
                          ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-500/10'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]/70'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                          isSelected
                            ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        {letter}
                      </span>

                      <span className="flex-1 text-xs sm:text-sm text-[var(--text-main)] leading-relaxed break-words pt-0.5">
                        {optionText}
                      </span>

                      {isSelected && (
                        <svg
                          className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2.2}
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Question Navigation Footer */}
              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={currentQuestionIndex === 0}
                  onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
                  className="px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 disabled:cursor-not-allowed text-xs sm:text-sm font-medium text-[var(--text-main)] transition-colors cursor-pointer"
                >
                  Previous
                </button>

                {currentQuestionIndex < totalQuestions - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentQuestionIndex((prev) => Math.min(totalQuestions - 1, prev + 1))
                    }
                    className="px-5 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Next Question
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSubmitting || unansweredCount > 0}
                    onClick={() => void handleSubmitAttempt()}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-white dark:text-zinc-950 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {isSubmitting ? 'Submitting...' : 'Submit Assessment'}
                  </button>
                )}
              </div>
            </div>

            {/* Question Navigator Rail */}
            <aside className="lg:col-span-4 lg:sticky lg:top-6 p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-semibold text-[var(--text-main)]">
                  Question navigator
                </h3>
                <span className="text-xs tabular-nums text-[var(--text-muted)]">
                  {answeredCount}/{totalQuestions}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {sortedQuestions.map((q, idx) => {
                  const isCurrent = idx === currentQuestionIndex;
                  const isAnswered = selectedAnswers[q.id] !== undefined;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentQuestionIndex(idx)}
                      aria-label={`Go to question ${idx + 1}${isAnswered ? ' (answered)' : ' (unanswered)'}`}
                      aria-current={isCurrent ? 'step' : undefined}
                      className={`h-10 rounded-xl border text-xs font-semibold tabular-nums transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                        isCurrent
                          ? 'border-zinc-950 dark:border-zinc-50 ring-1 ring-zinc-950 dark:ring-zinc-50 bg-[var(--bg-page)] text-[var(--text-main)]'
                          : isAnswered
                            ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
                {unansweredCount > 0 ? (
                  <>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      {unansweredCount} {unansweredCount === 1 ? 'question' : 'questions'} left to answer before submitting.
                    </p>
                    <button
                      type="button"
                      onClick={handleJumpToNextUnanswered}
                      className="w-full py-2 px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
                    >
                      Jump to next unanswered
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                    All questions answered. Ready to submit!
                  </p>
                )}

                <button
                  type="button"
                  disabled={isSubmitting || unansweredCount > 0}
                  onClick={() => void handleSubmitAttempt()}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-white dark:text-zinc-950 text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
                      <span>Grading Answers...</span>
                    </>
                  ) : (
                    <span>Submit Assessment</span>
                  )}
                </button>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Stage 3: Completion Summary */}
      {stage === 'completed' && completedResult && activeAssessment && (
        <div className="max-w-3xl mx-auto p-6 sm:p-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  completedResult.passed
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                }`}
              >
                {completedResult.passed ? 'Assessment Passed' : 'Completed — Review Recommended'}
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-main)] break-words pt-1">
                {activeAssessment.title}
              </h2>
            </div>

            <div className="flex items-baseline gap-2 shrink-0 tabular-nums">
              <span className="text-3xl sm:text-4xl font-bold text-[var(--text-main)]">
                {completedResult.score}/{completedResult.total_questions}
              </span>
              <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                ({Math.round(completedResult.percentage)}%)
              </span>
            </div>
          </div>

          {/* Quick per-question outcome list */}
          {completedResult.results.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
              <h3 className="text-xs sm:text-sm font-semibold text-[var(--text-main)]">
                Question summary
              </h3>
              <ul className="space-y-2">
                {completedResult.results.map((item, idx) => (
                  <li
                    key={item.question_id}
                    className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                      item.is_correct
                        ? 'bg-emerald-500/6 border-emerald-500/25'
                        : 'bg-rose-500/6 border-rose-500/25'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-medium text-[var(--text-main)] break-words">
                        {idx + 1}. {item.prompt}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Concept: {item.tested_concept}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-semibold ${
                        item.is_correct
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {item.is_correct ? 'Correct' : 'Incorrect'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => void beginAttempt(activeAssessment)}
              className="px-4 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              Retake Assessment
            </button>
            <button
              type="button"
              onClick={() => setStage('setup')}
              className="px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-xs sm:text-sm font-medium text-[var(--text-main)] transition-colors cursor-pointer"
            >
              Generate Another Quiz
            </button>
            <Link
              href={backHref}
              className="px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-xs sm:text-sm font-medium text-[var(--text-main)] transition-colors"
            >
              Back to Journey
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
