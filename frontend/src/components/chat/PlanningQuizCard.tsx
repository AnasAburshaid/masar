'use client';

import React, { useMemo, useState } from 'react';
import type { PlanningQuestionnaire } from '@/types/conversation';

interface PlanningQuizCardProps {
  questionnaire: PlanningQuestionnaire;
  disabled?: boolean;
  onSubmit: (formattedAnswers: string) => void;
}

function isOtherOption(option: string): boolean {
  const normalized = option.trim().toLowerCase();
  return normalized === 'other' || normalized.startsWith('other (') || normalized.startsWith('other:');
}

export function PlanningQuizCard({
  questionnaire,
  disabled = false,
  onSubmit,
}: PlanningQuizCardProps) {
  const questions = questionnaire.questions;
  const total = questions.length;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [otherInputs, setOtherInputs] = useState<Record<string, string>>({});

  const currentQuestion = questions[currentIndex];

  const normalizedOptions = useMemo(() => {
    if (!currentQuestion) return [];
    const base = [...currentQuestion.options];
    const hasOther = base.some((opt) => isOtherOption(opt));
    if (!hasOther) {
      base.push('Other');
    }
    return base.slice(0, 5);
  }, [currentQuestion]);

  if (!currentQuestion || total === 0) {
    return null;
  }

  const getEffectiveAnswer = (qId: string): string => {
    const selected = selectedOptions[qId];
    if (!selected) return '';
    if (isOtherOption(selected)) {
      return (otherInputs[qId] ?? '').trim();
    }
    return selected.trim();
  };

  const currentSelected = selectedOptions[currentQuestion.id] ?? '';
  const isCurrentOther = Boolean(currentSelected && isOtherOption(currentSelected));
  const currentEffectiveAnswer = getEffectiveAnswer(currentQuestion.id);
  const canProceed = currentEffectiveAnswer.length > 0;
  const allAnswered = questions.every((q) => getEffectiveAnswer(q.id).length > 0);
  const remainingAfterCurrent = Math.max(0, total - (currentIndex + 1));
  const progressPercent = Math.round(((currentIndex + 1) / total) * 100);

  const handleSelectOption = (option: string) => {
    if (disabled) return;
    setSelectedOptions((prev) => ({
      ...prev,
      [currentQuestion.id]: option,
    }));
  };

  const handleNext = () => {
    if (!canProceed || disabled) return;
    if (currentIndex < total - 1) {
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (currentIndex > 0 && !disabled) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleSubmitAll = () => {
    if (!allAnswered || disabled) return;
    const lines = questions.map((q, idx) => {
      const answer = getEffectiveAnswer(q.id);
      return `${idx + 1}. ${q.question} — ${answer}`;
    });
    const message = `Here are my answers to your planning questions so you can tailor my learning roadmap:\n${lines.join('\n')}`;
    onSubmit(message);
  };

  return (
    <div
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm overflow-hidden max-w-[92%]"
      data-testid="planning-quiz-card"
    >
      {/* Header & Progress */}
      <div className="px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            </span>
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-[var(--text-main)] truncate">
                {questionnaire.title || 'Quick Planning Questions'}
              </h4>
              {questionnaire.description && (
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  {questionnaire.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-main)]">
              Question {currentIndex + 1} of {total}
            </span>
            <span className="inline-flex items-center rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {remainingAfterCurrent === 0
                ? 'Final question'
                : `${remainingAfterCurrent} ${remainingAfterCurrent === 1 ? 'question' : 'questions'} left`}
            </span>
          </div>
        </div>

        {/* Step Progress Bar */}
        <div className="mt-3 h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Active Question Body */}
      <div className="p-5 space-y-3.5">
        <p className="text-sm font-medium leading-relaxed text-[var(--text-main)]">
          {currentQuestion.question}
        </p>

        <div className="space-y-2" role="radiogroup" aria-label={currentQuestion.question}>
          {normalizedOptions.map((option, idx) => {
            const isSelected = currentSelected === option;
            const optionLetter = String.fromCharCode(65 + idx);
            const optionIsOther = isOtherOption(option);

            return (
              <div key={`${currentQuestion.id}-${idx}`} className="space-y-2">
                <button
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={disabled}
                  onClick={() => handleSelectOption(option)}
                  className={`w-full text-left flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-500/8 text-[var(--text-main)] font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]'
                  } disabled:opacity-60 disabled:cursor-not-allowed`}
                >
                  <span
                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold border transition-colors ${
                      isSelected
                        ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    {isSelected ? (
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      optionLetter
                    )}
                  </span>
                  <span className="flex-1 leading-snug">
                    {optionIsOther ? 'Other (write your own answer)' : option}
                  </span>
                </button>

                {optionIsOther && isSelected && isCurrentOther && (
                  <div className="pl-9 pr-1">
                    <input
                      type="text"
                      value={otherInputs[currentQuestion.id] ?? ''}
                      onChange={(e) =>
                        setOtherInputs((prev) => ({
                          ...prev,
                          [currentQuestion.id]: e.target.value,
                        }))
                      }
                      placeholder="Write your custom answer..."
                      disabled={disabled}
                      autoFocus
                      className="w-full rounded-xl border border-emerald-600/60 dark:border-emerald-500/60 bg-[var(--bg-page)] px-3.5 py-2 text-xs sm:text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Navigation */}
      <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex flex-wrap items-center justify-between gap-3">
        {/* Step Pills */}
        <div className="flex items-center gap-1.5" aria-label="Question steps">
          {questions.map((q, idx) => {
            const answered = getEffectiveAnswer(q.id).length > 0;
            const isCurrent = idx === currentIndex;
            return (
              <button
                key={q.id}
                type="button"
                disabled={disabled}
                onClick={() => setCurrentIndex(idx)}
                title={`Question ${idx + 1}`}
                aria-label={`Go to question ${idx + 1}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  isCurrent
                    ? 'w-6 bg-emerald-600 dark:bg-emerald-500'
                    : answered
                      ? 'w-2 bg-emerald-600/50 dark:bg-emerald-500/50 hover:bg-emerald-600/80'
                      : 'w-2 bg-[var(--border-strong)] hover:bg-[var(--text-muted)]'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {currentIndex > 0 && (
            <button
              type="button"
              disabled={disabled}
              onClick={handleBack}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer disabled:opacity-50"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Back
            </button>
          )}

          {currentIndex < total - 1 ? (
            <button
              type="button"
              disabled={!canProceed || disabled}
              onClick={handleNext}
              className="inline-flex items-center gap-1 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Next Question
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              disabled={!allAnswered || disabled}
              onClick={handleSubmitAll}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
              </svg>
              Submit &amp; Create Plan
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
