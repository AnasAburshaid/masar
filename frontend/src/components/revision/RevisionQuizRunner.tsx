'use client';

import React, { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, RotateCw } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ProgressBar,
  SkeletonCard,
} from '@/components/ui';
import type {
  Assessment,
  AssessmentAttemptResult,
  AssessmentDifficulty,
} from '@/types/assessment';

interface RevisionQuizRunnerProps {
  quiz: Assessment | null;
  quizResult: AssessmentAttemptResult | null;
  isLoading: boolean;
  isGenerating: boolean;
  isSubmitting: boolean;
  disabled?: boolean;
  onGenerate: (questionCount: number, difficulty: AssessmentDifficulty, regenerate: boolean) => void;
  onSubmitAnswers: (answers: Array<{ question_id: number; selected_option_index: number }>) => Promise<void> | void;
}

const QUIZ_COUNT_OPTIONS = [2, 3, 5] as const;
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function RevisionQuizRunner({
  quiz,
  quizResult,
  isLoading,
  isGenerating,
  isSubmitting,
  disabled = false,
  onGenerate,
  onSubmitAnswers,
}: RevisionQuizRunnerProps) {
  const [questionCount, setQuestionCount] = useState<number>(3);
  const [difficulty, setDifficulty] = useState<AssessmentDifficulty>('medium');
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [retakeMode, setRetakeMode] = useState(false);

  const orderedQuestions = useMemo(
    () => (quiz ? [...quiz.questions].sort((a, b) => a.order_index - b.order_index) : []),
    [quiz]
  );

  if (isLoading) {
    return <SkeletonCard />;
  }

  if (!quiz) {
    return (
      <Card padding="lg" className="space-y-5">
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-[var(--text-main)]">
            Short MCQ Revision Quiz
          </h3>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-xl leading-relaxed">
            Test your recall with a focused multiple-choice checkpoint. Quiz performance feeds into your spaced-repetition schedule alongside flashcard recall.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Revision quiz question count"
            className="flex items-center gap-1 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-1 border border-[var(--border-subtle)]"
          >
            {QUIZ_COUNT_OPTIONS.map((count) => (
              <button
                key={count}
                type="button"
                aria-pressed={questionCount === count}
                onClick={() => setQuestionCount(count)}
                className={`px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                  questionCount === count
                    ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {count} Qs
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Revision quiz difficulty"
            className="flex items-center gap-1 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-1 border border-[var(--border-subtle)]"
          >
            {(['easy', 'medium', 'hard'] as const).map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={difficulty === level}
                onClick={() => setDifficulty(level)}
                className={`px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium capitalize transition-colors cursor-pointer ${
                  difficulty === level
                    ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {level}
              </button>
            ))}
          </div>

          <Button
            variant="primary"
            size="md"
            isLoading={isGenerating}
            onClick={() => {
              setSelectedAnswers({});
              setCurrentIdx(0);
              setRetakeMode(false);
              onGenerate(questionCount, difficulty, false);
            }}
          >
            {isGenerating ? 'Generating Quiz...' : 'Generate Revision Quiz'}
          </Button>
        </div>
      </Card>
    );
  }

  if (quizResult && !retakeMode) {
    return (
      <div className="space-y-4">
        <Card padding="md" className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <Badge variant={quizResult.passed ? 'success' : 'warning'}>
                {quizResult.passed ? 'Passed' : 'Needs Review'}
              </Badge>
              <span className="text-sm font-semibold tabular-nums text-[var(--text-main)]">
                {quizResult.score} / {quizResult.total_questions} ({Math.round(quizResult.percentage)}%)
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Quiz performance has been captured for this revision session.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!disabled && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSelectedAnswers({});
                  setCurrentIdx(0);
                  setRetakeMode(true);
                }}
              >
                Retake Quiz
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              isLoading={isGenerating}
              onClick={() => {
                setSelectedAnswers({});
                setCurrentIdx(0);
                setRetakeMode(false);
                onGenerate(quiz.total_questions, difficulty, true);
              }}
            >
              <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isGenerating ? 'Regenerating...' : 'New Questions'}</span>
            </Button>
          </div>
        </Card>

        <div className="space-y-3">
          {quizResult.results.map((q, idx) => (
            <Card key={q.question_id} padding="md" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Question {idx + 1} · {q.tested_concept}
                </span>
                <Badge variant={q.is_correct ? 'success' : 'danger'}>
                  {q.is_correct ? 'Correct' : 'Incorrect'}
                </Badge>
              </div>

              <p className="text-sm font-medium text-[var(--text-main)] leading-relaxed">
                {q.prompt}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {q.options.map((opt, optIdx) => {
                  const isCorrect = optIdx === q.correct_option_index;
                  const isSelected = optIdx === q.selected_option_index;
                  const styleClass = isCorrect
                    ? 'border-[var(--status-success-dot)]/60 bg-[var(--status-success-bg)] text-[var(--text-main)]'
                    : isSelected
                      ? 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--text-main)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-muted)]';

                  return (
                    <div
                      key={optIdx}
                      className={`px-3 py-2 rounded-[var(--radius-md)] border text-xs flex items-start gap-2 ${styleClass}`}
                    >
                      <span className="font-semibold shrink-0">{OPTION_LETTERS[optIdx]}.</span>
                      <span className="break-words">{opt}</span>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-[var(--text-muted)] bg-[var(--bg-subtle)] p-3 rounded-[var(--radius-md)] leading-relaxed">
                <span className="font-semibold text-[var(--text-main)]">Explanation: </span>
                {q.explanation}
              </p>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const safeIndex =
    orderedQuestions.length > 0 ? Math.min(currentIdx, orderedQuestions.length - 1) : 0;
  const activeQuestion = orderedQuestions[safeIndex] ?? null;
  const answeredCount = orderedQuestions.filter((q) => selectedAnswers[q.id] !== undefined).length;
  const allAnswered = orderedQuestions.length > 0 && answeredCount === orderedQuestions.length;
  const progressPercent =
    orderedQuestions.length > 0 ? Math.round((answeredCount / orderedQuestions.length) * 100) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allAnswered || disabled || isSubmitting) return;
    const answers = orderedQuestions.map((q) => ({
      question_id: q.id,
      selected_option_index: selectedAnswers[q.id],
    }));
    await onSubmitAnswers(answers);
    setRetakeMode(false);
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs tabular-nums">
            <span className="font-semibold text-[var(--text-main)]">
              Question {safeIndex + 1} of {orderedQuestions.length}
            </span>
            <span className="text-[var(--text-muted)]">
              {answeredCount} / {orderedQuestions.length} answered
            </span>
          </div>

          <Button
            variant="ghost"
            size="sm"
            isLoading={isGenerating}
            onClick={() => {
              setSelectedAnswers({});
              setCurrentIdx(0);
              onGenerate(orderedQuestions.length, difficulty, true);
            }}
          >
            <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isGenerating ? 'Regenerating...' : 'Regenerate Quiz'}</span>
          </Button>
        </div>

        <ProgressBar value={progressPercent} size="sm" />
      </div>

      {activeQuestion && (
        <Card padding="lg" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="neutral">Question {safeIndex + 1}</Badge>
            <div className="flex items-center gap-1.5">
              <Badge variant="neutral" className="capitalize">
                {activeQuestion.difficulty}
              </Badge>
              <Badge variant="info">{activeQuestion.tested_concept}</Badge>
            </div>
          </div>

          <p className="text-base font-medium text-[var(--text-main)] leading-relaxed max-w-[68ch]">
            {activeQuestion.prompt}
          </p>

          <div
            role="radiogroup"
            aria-label={`Options for revision question ${safeIndex + 1}`}
            className="space-y-2.5"
          >
            {activeQuestion.options.map((opt, optIdx) => {
              const isSelected = selectedAnswers[activeQuestion.id] === optIdx;
              return (
                <button
                  key={optIdx}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={disabled || isSubmitting}
                  onClick={() =>
                    setSelectedAnswers((prev) => ({ ...prev, [activeQuestion.id]: optIdx }))
                  }
                  className={`w-full text-left px-3.5 py-3 rounded-[var(--radius-md)] border text-xs sm:text-sm transition-colors flex items-start gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-highlight)] ${
                    isSelected
                      ? 'border-[var(--brand-accent)] bg-[var(--brand-soft)] text-[var(--text-main)] font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] text-[var(--text-main)]'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-[var(--radius-sm)] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                      isSelected
                        ? 'bg-[var(--brand-accent)] text-[var(--brand-on-accent)]'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                    }`}
                  >
                    {OPTION_LETTERS[optIdx]}
                  </span>
                  <span className="flex-1 break-words pt-0.5">{opt}</span>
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

          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="secondary"
              size="sm"
              disabled={safeIndex === 0}
              onClick={() => setCurrentIdx((prev) => Math.max(0, prev - 1))}
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Previous</span>
            </Button>

            <div className="flex items-center gap-1.5">
              {orderedQuestions.map((q, idx) => {
                const answered = selectedAnswers[q.id] !== undefined;
                const isCurrent = idx === safeIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    aria-label={`Jump to revision question ${idx + 1}`}
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      isCurrent
                        ? 'w-6 bg-[var(--brand-accent)]'
                        : answered
                          ? 'w-2 bg-[var(--status-success-dot)]'
                          : 'w-2 bg-[var(--border-strong)]'
                    }`}
                  />
                );
              })}
            </div>

            {safeIndex < orderedQuestions.length - 1 ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  setCurrentIdx((prev) => Math.min(orderedQuestions.length - 1, prev + 1))
                }
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                disabled={!allAnswered || disabled}
              >
                {isSubmitting ? 'Grading Quiz...' : 'Submit Revision Quiz'}
              </Button>
            )}
          </div>
        </Card>
      )}
    </form>
  );
}
