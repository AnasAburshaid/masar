'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Sparkles,
} from 'lucide-react';
import type { PlanningQuestionnaire } from '@/types/conversation';
import { Badge, Button, Card, ProgressBar } from '@/components/ui';

interface PlanningQuizCardProps {
  questionnaire: PlanningQuestionnaire;
  disabled?: boolean;
  onSubmit: (formattedAnswers: string) => void;
}

function isOtherOption(option: string): boolean {
  const normalized = option.trim().toLowerCase();
  return (
    normalized === 'other' ||
    normalized.startsWith('other (') ||
    normalized.startsWith('other:')
  );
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
    <Card
      variant="default"
      padding="none"
      className="overflow-hidden max-w-full"
      data-testid="planning-quiz-card"
    >
      {/* Header & Progress */}
      <div className="px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--brand-soft)] border border-[var(--brand-border)] text-[var(--brand-text)]">
              <ClipboardList className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h4 className="text-[14px] font-semibold text-[var(--text-main)]">
                {questionnaire.title || 'Planning Questions'}
              </h4>
              {questionnaire.description && (
                <p className="text-[12px] text-[var(--text-muted)] mt-0.5 leading-snug">
                  {questionnaire.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <Badge variant="neutral">
              Question {currentIndex + 1} of {total}
            </Badge>
            <Badge variant="brand">
              {remainingAfterCurrent === 0
                ? 'Final step'
                : `${remainingAfterCurrent} remaining`}
            </Badge>
          </div>
        </div>

        <ProgressBar
          value={progressPercent}
          tone="brand"
          size="sm"
          label={`Question ${currentIndex + 1} of ${total}`}
        />
      </div>

      {/* Active Question Body */}
      <div className="p-5 space-y-3.5">
        <p className="text-[14px] font-medium leading-relaxed text-[var(--text-main)]">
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
                  className={`w-full text-left flex items-center gap-3 px-3.5 py-2.5 rounded-[var(--radius-md)] border text-[13px] transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[var(--brand-accent)] bg-[var(--brand-soft)] text-[var(--text-main)] font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)]/50 text-[var(--text-main)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]/50'
                  } disabled:opacity-60 disabled:cursor-not-allowed`}
                >
                  <span
                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[11px] font-mono font-semibold border transition-colors ${
                      isSelected
                        ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)] text-[var(--brand-on-accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    {isSelected ? (
                      <Check className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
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
                      className="w-full rounded-[var(--radius-md)] border border-[var(--brand-border)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Navigation */}
      <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/30 flex flex-wrap items-center justify-between gap-3">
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
                    ? 'w-6 bg-[var(--brand-accent)]'
                    : answered
                      ? 'w-2 bg-[var(--brand-highlight)]'
                      : 'w-2 bg-[var(--border-strong)] hover:bg-[var(--text-muted)]'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {currentIndex > 0 && (
            <Button variant="secondary" size="sm" disabled={disabled} onClick={handleBack}>
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back</span>
            </Button>
          )}

          {currentIndex < total - 1 ? (
            <Button
              variant="primary"
              size="sm"
              disabled={!canProceed || disabled}
              onClick={handleNext}
            >
              <span>Next Question</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              disabled={!allAnswered || disabled}
              onClick={handleSubmitAll}
            >
              <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Submit &amp; Create Plan</span>
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
