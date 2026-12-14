'use client';

import React, { useState } from 'react';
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
  const [retakeMode, setRetakeMode] = useState(false);

  if (isLoading) {
    return (
      <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4 animate-pulse">
        <div className="h-5 w-44 rounded bg-[var(--bg-subtle)]" />
        <div className="h-44 rounded-xl bg-[var(--bg-subtle)]" />
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="p-6 sm:p-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-5">
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-[var(--text-main)]">
            Short MCQ Revision Quiz
          </h3>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-xl leading-relaxed">
            Test your recall with a quick multiple-choice checkpoint. Your quiz performance feeds
            into your spaced-repetition schedule alongside flashcard recall.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-subtle)]">
            {QUIZ_COUNT_OPTIONS.map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => setQuestionCount(count)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  questionCount === count
                    ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {count} Qs
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-subtle)]">
            {(['easy', 'medium', 'hard'] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setDifficulty(level)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                  difficulty === level
                    ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {level}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => {
              setSelectedAnswers({});
              setRetakeMode(false);
              onGenerate(questionCount, difficulty, false);
            }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {isGenerating ? 'Generating Quiz…' : 'Generate Revision Quiz'}
          </button>
        </div>
      </div>
    );
  }

  // Scored results view
  if (quizResult && !retakeMode) {
    return (
      <div className="space-y-4">
        <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                  quizResult.passed
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                }`}
              >
                {quizResult.passed ? 'Passed' : 'Needs Review'}
              </span>
              <span className="text-sm font-bold text-[var(--text-main)]">
                {quizResult.score} / {quizResult.total_questions} ({quizResult.percentage.toFixed(0)}%)
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Quiz performance has been recorded for this revision session.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!disabled && (
              <button
                type="button"
                onClick={() => {
                  setSelectedAnswers({});
                  setRetakeMode(true);
                }}
                className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] cursor-pointer"
              >
                Retake Quiz
              </button>
            )}
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => {
                setSelectedAnswers({});
                setRetakeMode(false);
                onGenerate(quiz.total_questions, difficulty, true);
              }}
              className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-50 cursor-pointer"
            >
              {isGenerating ? 'Regenerating…' : 'New Quiz Questions'}
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {quizResult.results.map((q, idx) => (
            <div
              key={q.question_id}
              className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Question {idx + 1} · {q.tested_concept}
                </span>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                    q.is_correct
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {q.is_correct ? 'Correct' : 'Incorrect'}
                </span>
              </div>

              <p className="text-sm font-medium text-[var(--text-main)] leading-relaxed">
                {q.prompt}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {q.options.map((opt, optIdx) => {
                  const isCorrect = optIdx === q.correct_option_index;
                  const isSelected = optIdx === q.selected_option_index;
                  const styleClass = isCorrect
                    ? 'border-emerald-500 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                    : isSelected
                      ? 'border-rose-500 bg-rose-500/12 text-rose-800 dark:text-rose-200'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-muted)]';

                  return (
                    <div
                      key={optIdx}
                      className={`px-3 py-2 rounded-xl border text-xs flex items-start gap-2 ${styleClass}`}
                    >
                      <span className="font-semibold shrink-0">{OPTION_LETTERS[optIdx]}.</span>
                      <span className="break-words">{opt}</span>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-[var(--text-muted)] bg-[var(--bg-subtle)]/60 p-3 rounded-xl leading-relaxed">
                <span className="font-semibold text-[var(--text-main)]">Explanation: </span>
                {q.explanation}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Answering view
  const orderedQuestions = [...quiz.questions].sort((a, b) => a.order_index - b.order_index);
  const allAnswered = orderedQuestions.every((q) => selectedAnswers[q.id] !== undefined);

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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-main)]">{quiz.title}</h3>
          <p className="text-xs text-[var(--text-muted)]">
            Answer all {orderedQuestions.length} questions, then submit to grade.
          </p>
        </div>

        <button
          type="button"
          disabled={isGenerating}
          onClick={() => {
            setSelectedAnswers({});
            onGenerate(orderedQuestions.length, difficulty, true);
          }}
          className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-50 cursor-pointer"
        >
          {isGenerating ? 'Regenerating…' : 'Regenerate Quiz'}
        </button>
      </div>

      <div className="space-y-3">
        {orderedQuestions.map((question, idx) => (
          <div
            key={question.id}
            className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3"
          >
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span className="font-semibold">Question {idx + 1}</span>
              <span className="capitalize">{question.difficulty}</span>
            </div>

            <p className="text-sm font-medium text-[var(--text-main)] leading-relaxed">
              {question.prompt}
            </p>

            <div className="space-y-2">
              {question.options.map((opt, optIdx) => {
                const isSelected = selectedAnswers[question.id] === optIdx;
                return (
                  <button
                    key={optIdx}
                    type="button"
                    disabled={disabled || isSubmitting}
                    onClick={() =>
                      setSelectedAnswers((prev) => ({ ...prev, [question.id]: optIdx }))
                    }
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors flex items-start gap-2.5 cursor-pointer ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-500/12 text-[var(--text-main)] font-medium'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] text-[var(--text-main)]'
                    }`}
                  >
                    <span className="font-semibold shrink-0">{OPTION_LETTERS[optIdx]}.</span>
                    <span className="break-words">{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-end gap-3">
        <button
          type="submit"
          disabled={!allAnswered || disabled || isSubmitting}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
        >
          {isSubmitting ? 'Grading Quiz…' : 'Submit Revision Quiz'}
        </button>
      </div>
    </form>
  );
}
