'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ChevronLeft, ChevronRight, Sparkles, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FormField,
  IconButton,
  InlineAlert,
  LinkButton,
  ListRow,
  PageHeader,
  ProgressBar,
  SkeletonCard,
  Textarea,
} from '@/components/ui';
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
  { value: 'easy', label: 'Easy', hint: 'Core concepts & terms' },
  { value: 'medium', label: 'Medium', hint: 'Applied reasoning' },
  { value: 'hard', label: 'Hard', hint: 'Edge cases & depth' },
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
  const [reloadKey, setReloadKey] = useState(0);

  // Setup state
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [difficulty, setDifficulty] = useState<AssessmentDifficulty>('medium');
  const [isGenerating, setIsGenerating] = useState(false);
  const [startingAssessmentId, setStartingAssessmentId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [insufficientContextMessage, setInsufficientContextMessage] = useState<string | null>(null);
  const [quickNoteContent, setQuickNoteContent] = useState('');
  const [isSavingNoteAndRetry, setIsSavingNoteAndRetry] = useState(false);

  // Delete saved assessment confirmation
  const [deleteTarget, setDeleteTarget] = useState<Assessment | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Active attempt state
  const [stage, setStage] = useState<WorkspaceStage>('setup');
  const [activeAssessment, setActiveAssessment] = useState<Assessment | null>(null);
  const [activeAttempt, setActiveAttempt] = useState<AssessmentAttemptSummary | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<'setup' | 'back' | null>(null);

  // Completed attempt state
  const [completedResult, setCompletedResult] = useState<AssessmentAttemptResult | null>(null);

  const backHref = journeyId ? `/journeys/${journeyId}` : '/assessments';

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
  }, [topicId, initialAttemptId, journeyId, router, reloadKey]);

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
    if (startingAssessmentId !== null || isGenerating) return;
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
    if (isGenerating) return;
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
    if (isSavingNoteAndRetry || isGenerating) return;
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

  const handleDeleteAssessment = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await assessmentService.deleteAssessment(deleteTarget.id);
      setSavedAssessments((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err: unknown) {
      setActionError(
        err instanceof ApiError ? err.userMessage : 'Could not delete assessment.'
      );
    } finally {
      setIsDeleting(false);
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
    if (!activeAttempt || !activeAssessment || isSubmitting) return;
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
        [activeAssessment.id]: [
          result,
          ...(prev[activeAssessment.id] ?? []).filter((a) => a.id !== result.id),
        ],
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

  const requestExitQuiz = (destination: 'setup' | 'back') => {
    if (stage === 'taking' && answeredCount > 0 && !isSubmitting) {
      setPendingLeaveAction(destination);
      return;
    }
    if (destination === 'setup') {
      setStage('setup');
      setActionError(null);
    } else {
      router.push(backHref);
    }
  };

  if (isInitialLoading) {
    return (
      <div className="max-w-5xl mx-auto py-4 space-y-5">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-3xl mx-auto py-10 space-y-4">
        <ErrorState
          title="Could not open topic assessment"
          message={loadError}
          onRetry={() => {
            setIsInitialLoading(true);
            setLoadError(null);
            setReloadKey((k) => k + 1);
          }}
        />
        <div className="flex justify-center">
          <LinkButton href={backHref} variant="secondary" size="sm">
            Back to Assessments
          </LinkButton>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <PageHeader
        breadcrumb={
          <span className="inline-flex items-center gap-1.5">
            <Link href="/assessments" className="hover:text-[var(--text-main)]">
              Assessments
            </Link>
            {journeyId && (
              <>
                <span aria-hidden="true">/</span>
                <Link href={`/journeys/${journeyId}`} className="hover:text-[var(--text-main)]">
                  Journey
                </Link>
              </>
            )}
            <span aria-hidden="true">/</span>
            <span className="text-[var(--text-main)] font-medium">Topic Assessment</span>
          </span>
        }
        title={topic?.title ?? `Topic #${topicId}`}
        description={
          stage === 'taking'
            ? activeAssessment?.title
            : 'Configure and launch a multiple-choice quiz grounded in this topic and your study notes.'
        }
        actions={
          <>
            {stage !== 'setup' && (
              <Button variant="secondary" size="sm" onClick={() => requestExitQuiz('setup')}>
                All Topic Quizzes
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => requestExitQuiz('back')}>
              {journeyId ? 'Back to Journey' : 'Assessments Hub'}
            </Button>
          </>
        }
      />

      {insufficientContextMessage && stage === 'setup' && (
        <Card
          padding="md"
          className="border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[var(--status-warning-text)]">
                More topic context needed before generating
              </h2>
              <p className="text-xs sm:text-sm text-[var(--status-warning-text)] leading-relaxed">
                {insufficientContextMessage}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInsufficientContextMessage(null)}
              className="text-xs font-semibold text-[var(--status-warning-text)] hover:underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>

          <form onSubmit={handleSaveQuickNoteAndGenerate} className="space-y-2.5">
            <FormField
              label="Add a quick study note describing this topic"
              htmlFor="quick-topic-note"
            >
              <Textarea
                id="quick-topic-note"
                rows={3}
                value={quickNoteContent}
                onChange={(e) => setQuickNoteContent(e.target.value)}
                disabled={isSavingNoteAndRetry}
                placeholder="Describe key concepts, subtopics, or reference points..."
              />
            </FormField>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSavingNoteAndRetry}
                disabled={!quickNoteContent.trim() || isGenerating}
              >
                Save Note &amp; Generate Assessment
              </Button>
              <LinkButton href={backHref} variant="secondary" size="sm">
                Edit Topic in Journey
              </LinkButton>
            </div>
          </form>
        </Card>
      )}

      {actionError && (
        <InlineAlert
          variant="error"
          message={actionError}
          onDismiss={() => setActionError(null)}
        />
      )}

      {/* Stage 1: Configure & Saved Assessments */}
      {stage === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card padding="lg" className="lg:col-span-7">
            <form onSubmit={handleGenerateAndStart} className="space-y-5">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[var(--text-main)]">
                  Quiz configuration
                </h2>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Questions evaluate this specific topic first, using study notes and curriculum objectives.
                </p>
              </div>

              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-[var(--text-main)]">
                  Question count
                </legend>
                <div className="grid grid-cols-4 gap-2">
                  {QUESTION_COUNT_OPTIONS.map((count) => {
                    const selected = questionCount === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        disabled={isGenerating}
                        aria-pressed={selected}
                        onClick={() => setQuestionCount(count)}
                        className={`h-10 px-3 rounded-[var(--radius-md)] border text-xs font-semibold tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-highlight)] ${
                          selected
                            ? 'border-[var(--brand-accent)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        {count} Qs
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-[var(--text-main)]">
                  Difficulty level
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {DIFFICULTY_OPTIONS.map((opt) => {
                    const selected = difficulty === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={isGenerating}
                        aria-pressed={selected}
                        onClick={() => setDifficulty(opt.value)}
                        className={`p-3 rounded-[var(--radius-md)] border text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-highlight)] ${
                          selected
                            ? 'border-[var(--brand-accent)] bg-[var(--brand-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        <div
                          className={`text-xs font-semibold ${
                            selected ? 'text-[var(--brand-text)]' : 'text-[var(--text-main)]'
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
                <InlineAlert
                  variant="info"
                  message={`Generating ${questionCount} ${difficulty} questions grounded in your notes and topic scope...`}
                />
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isGenerating}
                className="w-full"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isGenerating ? 'Generating Assessment...' : 'Generate & Start Assessment'}
                </span>
              </Button>
            </form>
          </Card>

          <Card padding="none" className="lg:col-span-5 overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                Saved for this topic
              </h2>
              <Badge variant="neutral">{savedAssessments.length}</Badge>
            </div>

            {savedAssessments.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No saved quizzes yet"
                  description="Choose question count and difficulty on the left to generate your first quiz."
                />
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)] max-h-[460px] overflow-y-auto">
                {savedAssessments.map((item) => {
                  const isStarting = startingAssessmentId === item.id;
                  const completedAttempts = (attemptsByAssessment[item.id] ?? []).filter(
                    (att) => att.status === 'completed'
                  );
                  return (
                    <li key={item.id}>
                      <ListRow
                        className="items-start"
                        title={item.title}
                        meta={
                          <div className="space-y-1.5">
                            <span className="block tabular-nums">
                              {item.total_questions}{' '}
                              {item.total_questions === 1 ? 'question' : 'questions'}
                              {completedAttempts.length > 0 &&
                                ` · ${completedAttempts.length} ${completedAttempts.length === 1 ? 'attempt' : 'attempts'}`}
                            </span>
                            {completedAttempts.length > 0 && (
                              <span className="flex flex-wrap gap-1.5">
                                {completedAttempts.map((att, attIdx) => {
                                  const attemptNumber = completedAttempts.length - attIdx;
                                  const resultHref = `/assessments/attempts/${att.id}?topicId=${topicId}${
                                    journeyId ? `&journeyId=${journeyId}` : ''
                                  }`;
                                  return (
                                    <Link key={att.id} href={resultHref}>
                                      <Badge variant={att.passed ? 'success' : 'warning'}>
                                        #{attemptNumber} · {att.score}/{att.total_questions} (
                                        {Math.round(att.percentage)}%)
                                      </Badge>
                                    </Link>
                                  );
                                })}
                              </span>
                            )}
                          </div>
                        }
                        trailing={
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              variant="secondary"
                              size="sm"
                              isLoading={isStarting}
                              disabled={isGenerating}
                              onClick={() => void beginAttempt(item)}
                            >
                              {completedAttempts.length > 0 ? 'Retake' : 'Start'}
                            </Button>
                            <IconButton
                              label={`Delete ${item.title}`}
                              variant="ghost"
                              onClick={() => setDeleteTarget(item)}
                            >
                              <Trash2
                                className="w-3.5 h-3.5 text-[var(--text-muted)]"
                                aria-hidden="true"
                              />
                            </IconButton>
                          </div>
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      )}

      {/* Stage 2: Focused Quiz-Taking Interface */}
      {stage === 'taking' && activeAssessment && currentQuestion && (
        <div className="space-y-5">
          <Card padding="md" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
              <span className="font-semibold text-[var(--text-main)]">
                Question {currentQuestionIndex + 1} of {totalQuestions}
              </span>
              <span className="text-[var(--text-muted)]">
                <strong className="text-[var(--brand-text)]">{answeredCount}</strong> /{' '}
                {totalQuestions} answered
              </span>
            </div>
            <ProgressBar value={progressPercent} size="sm" />
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <Card padding="lg" className="lg:col-span-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant="neutral">Question {currentQuestionIndex + 1}</Badge>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="neutral" className="capitalize">
                    {currentQuestion.difficulty}
                  </Badge>
                  <Badge variant="info">{currentQuestion.tested_concept}</Badge>
                </div>
              </div>

              <h3 className="text-base sm:text-lg font-medium text-[var(--text-main)] leading-relaxed max-w-[70ch] break-words">
                {currentQuestion.prompt}
              </h3>

              <div
                role="radiogroup"
                aria-label={`Options for question ${currentQuestionIndex + 1}`}
                className="space-y-2.5"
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
                      className={`w-full min-h-[50px] p-3.5 rounded-[var(--radius-md)] border text-left flex items-start gap-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-highlight)] ${
                        isSelected
                          ? 'border-[var(--brand-accent)] bg-[var(--brand-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-[var(--radius-sm)] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                          isSelected
                            ? 'bg-[var(--brand-accent)] text-[var(--brand-on-accent)]'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        {letter}
                      </span>

                      <span className="flex-1 text-xs sm:text-sm text-[var(--text-main)] leading-relaxed break-words pt-0.5">
                        {optionText}
                      </span>

                      {isSelected && (
                        <Check
                          className="w-4 h-4 text-[var(--brand-text)] shrink-0 mt-1"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
                <Button
                  variant="secondary"
                  size="md"
                  disabled={currentQuestionIndex === 0}
                  onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Previous</span>
                </Button>

                {currentQuestionIndex < totalQuestions - 1 ? (
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() =>
                      setCurrentQuestionIndex((prev) => Math.min(totalQuestions - 1, prev + 1))
                    }
                  >
                    <span>Next Question</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="md"
                    isLoading={isSubmitting}
                    disabled={unansweredCount > 0}
                    onClick={() => void handleSubmitAttempt()}
                  >
                    {isSubmitting ? 'Grading Answers...' : 'Submit Assessment'}
                  </Button>
                )}
              </div>
            </Card>

            <aside className="lg:col-span-4 lg:sticky lg:top-6">
              <Card padding="md" className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[var(--text-main)]">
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
                        className={`h-9 rounded-[var(--radius-md)] border text-xs font-semibold tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-highlight)] ${
                          isCurrent
                            ? 'border-[var(--brand-accent)] ring-1 ring-[var(--brand-accent)] bg-[var(--bg-page)] text-[var(--text-main)]'
                            : isAnswered
                              ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                  {unansweredCount > 0 ? (
                    <>
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                        {unansweredCount} {unansweredCount === 1 ? 'question' : 'questions'} left to answer before submitting.
                      </p>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="w-full"
                        onClick={handleJumpToNextUnanswered}
                      >
                        Jump to next unanswered
                      </Button>
                    </>
                  ) : (
                    <p className="text-xs font-medium text-[var(--status-success-text)]">
                      All questions answered. Ready to submit!
                    </p>
                  )}

                  <Button
                    variant="primary"
                    size="md"
                    className="w-full"
                    isLoading={isSubmitting}
                    disabled={unansweredCount > 0}
                    onClick={() => void handleSubmitAttempt()}
                  >
                    {isSubmitting ? 'Grading Answers...' : 'Submit Assessment'}
                  </Button>
                </div>
              </Card>
            </aside>
          </div>
        </div>
      )}

      {/* Stage 3 Fallback */}
      {stage === 'completed' && completedResult && activeAssessment && (
        <Card padding="lg" className="max-w-3xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <Badge variant={completedResult.passed ? 'success' : 'warning'}>
                {completedResult.passed ? 'Assessment Passed' : 'Completed — Review Recommended'}
              </Badge>
              <h2 className="text-xl font-semibold text-[var(--text-main)] pt-1">
                {activeAssessment.title}
              </h2>
            </div>

            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-3xl font-bold text-[var(--text-main)]">
                {completedResult.score}/{completedResult.total_questions}
              </span>
              <span className="text-sm font-semibold text-[var(--status-success-text)]">
                ({Math.round(completedResult.percentage)}%)
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
            <Button variant="primary" size="sm" onClick={() => void beginAttempt(activeAssessment)}>
              Retake Assessment
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setStage('setup')}>
              Generate Another Quiz
            </Button>
            <LinkButton href={backHref} variant="secondary" size="sm">
              Back to Journey
            </LinkButton>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        onConfirm={() => void handleDeleteAssessment()}
        title="Delete assessment?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}" and all recorded attempt history?`
            : ''
        }
        confirmLabel="Delete Assessment"
        variant="danger"
        isLoading={isDeleting}
      />

      <ConfirmDialog
        open={pendingLeaveAction !== null}
        onClose={() => setPendingLeaveAction(null)}
        onConfirm={() => {
          const action = pendingLeaveAction;
          setPendingLeaveAction(null);
          if (action === 'setup') {
            setStage('setup');
            setActionError(null);
          } else if (action === 'back') {
            router.push(backHref);
          }
        }}
        title="Leave active assessment?"
        description={`You have ${answeredCount} of ${totalQuestions} answers selected in this unsubmitted attempt. Unsubmitted selections will be cleared if you leave now.`}
        confirmLabel="Leave Quiz"
        variant="danger"
      />
    </div>
  );
}
