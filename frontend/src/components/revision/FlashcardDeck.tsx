'use client';

import React, { useState } from 'react';
import type { Flashcard, RevisionOutcome } from '@/types/revision';

interface FlashcardDeckProps {
  cards: Flashcard[];
  ratings: Record<number, RevisionOutcome>;
  isLoading: boolean;
  isGenerating: boolean;
  isSavingRating: boolean;
  disabled?: boolean;
  onGenerate: (count: number, regenerate: boolean) => void;
  onRateCard: (flashcardId: number, outcome: RevisionOutcome) => Promise<void> | void;
}

const CARD_COUNT_OPTIONS = [3, 5, 8] as const;

const OUTCOME_BUTTONS: Array<{
  outcome: RevisionOutcome;
  label: string;
  hint: string;
  activeClass: string;
  idleClass: string;
}> = [
  {
    outcome: 'again',
    label: 'Again',
    hint: 'Could not recall',
    activeClass: 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300',
    idleClass:
      'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-rose-500/50 hover:bg-rose-500/8',
  },
  {
    outcome: 'hard',
    label: 'Hard',
    hint: 'Recalled with effort',
    activeClass: 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300',
    idleClass:
      'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-amber-500/50 hover:bg-amber-500/8',
  },
  {
    outcome: 'good',
    label: 'Good',
    hint: 'Recalled correctly',
    activeClass:
      'border-[var(--status-success-dot)] bg-[var(--status-success-bg)] text-[var(--status-success-text)]',
    idleClass:
      'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-[var(--status-success-dot)] hover:bg-[var(--status-success-bg)]',
  },
  {
    outcome: 'easy',
    label: 'Easy',
    hint: 'Effortless recall',
    activeClass:
      'border-[var(--brand-highlight)] bg-[var(--brand-soft)] text-[var(--brand-text)]',
    idleClass:
      'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)]',
  },
];

export function FlashcardDeck({
  cards,
  ratings,
  isLoading,
  isGenerating,
  isSavingRating,
  disabled = false,
  onGenerate,
  onRateCard,
}: FlashcardDeckProps) {
  const [cardIndex, setCardIndex] = useState(0);
  const [isRevealed, setIsRevealed] = useState(false);
  const [desiredCount, setDesiredCount] = useState<number>(5);

  const safeIndex = cards.length > 0 ? Math.min(cardIndex, cards.length - 1) : 0;
  const currentCard = cards[safeIndex] ?? null;
  const ratedCount = cards.filter((c) => ratings[c.id] !== undefined).length;
  const currentRating = currentCard ? ratings[currentCard.id] : undefined;

  const handleSelectCard = (nextIdx: number) => {
    setCardIndex(Math.max(0, Math.min(cards.length - 1, nextIdx)));
    setIsRevealed(false);
  };

  const handleRate = async (outcome: RevisionOutcome) => {
    if (!currentCard || disabled || isSavingRating) return;
    await onRateCard(currentCard.id, outcome);
    if (safeIndex + 1 < cards.length) {
      setCardIndex(safeIndex + 1);
      setIsRevealed(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4 animate-pulse">
        <div className="h-5 w-40 rounded bg-[var(--bg-subtle)]" />
        <div className="h-44 rounded-xl bg-[var(--bg-subtle)]" />
      </div>
    );
  }

  if (cards.length === 0) {
    return (
      <div className="p-6 sm:p-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-5">
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-[var(--text-main)]">
            Active Recall Flashcards
          </h3>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-xl leading-relaxed">
            Generate targeted front-and-back flashcards from your topic notes and curriculum context,
            then rate how well you recalled each concept.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-subtle)]">
            {CARD_COUNT_OPTIONS.map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => setDesiredCount(count)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  desiredCount === count
                    ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {count} cards
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => {
              setCardIndex(0);
              setIsRevealed(false);
              onGenerate(desiredCount, false);
            }}
            className="px-4 py-2 rounded-xl bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {isGenerating ? 'Generating Flashcards…' : 'Generate Flashcards'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Deck Progress Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-[var(--text-main)]">
            Card {safeIndex + 1} of {cards.length}
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            {ratedCount} / {cards.length} rated
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            {cards.map((card, idx) => {
              const rated = ratings[card.id];
              const isCurrent = idx === safeIndex;
              return (
                <button
                  key={card.id}
                  type="button"
                  aria-label={`Go to card ${idx + 1}`}
                  onClick={() => handleSelectCard(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    isCurrent ? 'w-6 bg-[var(--brand-highlight)]' : 'w-2'
                  } ${
                    !isCurrent && rated
                      ? 'bg-[var(--brand-soft)]0'
                      : !isCurrent
                        ? 'bg-[var(--border-strong)]'
                        : ''
                  }`}
                />
              );
            })}
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => {
              setCardIndex(0);
              setIsRevealed(false);
              onGenerate(cards.length, true);
            }}
            className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {isGenerating ? 'Regenerating…' : 'Regenerate Deck'}
          </button>
        </div>
      </div>

      {/* Flashcard Stage */}
      {currentCard && (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
          <div className="p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[var(--brand-text)]">
                Prompt
              </span>
              {currentRating && (
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-main)] capitalize">
                  Rated: {currentRating}
                </span>
              )}
            </div>

            <p className="text-base sm:text-lg font-medium text-[var(--text-main)] leading-relaxed whitespace-pre-wrap break-words">
              {currentCard.front}
            </p>

            {isRevealed ? (
              <div className="pt-5 border-t border-[var(--border-subtle)] space-y-2.5">
                <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                  Answer & Explanation
                </span>
                <p className="text-sm text-[var(--text-main)] leading-relaxed whitespace-pre-wrap break-words bg-[var(--bg-subtle)]/70 p-4 rounded-xl border border-[var(--border-subtle)]">
                  {currentCard.back}
                </p>
              </div>
            ) : (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setIsRevealed(true)}
                  className="px-4 py-2.5 rounded-xl bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] text-xs font-semibold transition-colors cursor-pointer"
                >
                  Show Answer
                </button>
              </div>
            )}
          </div>

          {/* Recall Rating Bar */}
          {isRevealed && (
            <div className="px-6 py-4 sm:px-8 bg-[var(--bg-subtle)]/50 border-t border-[var(--border-subtle)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  How well did you remember this?
                </span>
                {isSavingRating && (
                  <span className="text-[11px] text-[var(--text-muted)]">Saving rating…</span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {OUTCOME_BUTTONS.map((btn) => {
                  const isSelected = currentRating === btn.outcome;
                  return (
                    <button
                      key={btn.outcome}
                      type="button"
                      disabled={disabled || isSavingRating}
                      aria-pressed={isSelected}
                      onClick={() => void handleRate(btn.outcome)}
                      className={`p-3 rounded-xl border text-left transition-colors disabled:opacity-60 cursor-pointer ${
                        isSelected ? btn.activeClass : btn.idleClass
                      }`}
                    >
                      <div className="text-xs font-semibold">{btn.label}</div>
                      <div className="text-[11px] opacity-80">{btn.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Prev / Next Navigation */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => handleSelectCard(safeIndex - 1)}
          disabled={safeIndex === 0}
          className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] disabled:opacity-40 cursor-pointer"
        >
          Previous Card
        </button>
        <button
          type="button"
          onClick={() => handleSelectCard(safeIndex + 1)}
          disabled={safeIndex >= cards.length - 1}
          className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] disabled:opacity-40 cursor-pointer"
        >
          Next Card
        </button>
      </div>
    </div>
  );
}
