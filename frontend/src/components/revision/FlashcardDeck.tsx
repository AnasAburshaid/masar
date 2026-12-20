'use client';

import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, RotateCw } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ProgressBar,
  SkeletonCard,
} from '@/components/ui';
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
    activeClass:
      'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]',
    idleClass:
      'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-[var(--status-danger-border)] hover:bg-[var(--status-danger-bg)]',
  },
  {
    outcome: 'hard',
    label: 'Hard',
    hint: 'Recalled with effort',
    activeClass:
      'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]',
    idleClass:
      'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-[var(--status-warning-border)] hover:bg-[var(--status-warning-bg)]',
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
      'border-[var(--brand-accent)] bg-[var(--brand-soft)] text-[var(--brand-text)]',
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
  const progressPercent =
    cards.length > 0 ? Math.round((ratedCount / cards.length) * 100) : 0;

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
    return <SkeletonCard />;
  }

  if (cards.length === 0) {
    return (
      <Card padding="lg" className="space-y-5">
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-[var(--text-main)]">
            Active Recall Flashcards
          </h3>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-xl leading-relaxed">
            Generate targeted front-and-back flashcards grounded in your topic notes and curriculum context, then rate your recall.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Flashcard count"
            className="flex items-center gap-1 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-1 border border-[var(--border-subtle)]"
          >
            {CARD_COUNT_OPTIONS.map((count) => (
              <button
                key={count}
                type="button"
                aria-pressed={desiredCount === count}
                onClick={() => setDesiredCount(count)}
                className={`px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                  desiredCount === count
                    ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {count} cards
              </button>
            ))}
          </div>

          <Button
            variant="primary"
            size="md"
            isLoading={isGenerating}
            onClick={() => {
              setCardIndex(0);
              setIsRevealed(false);
              onGenerate(desiredCount, false);
            }}
          >
            {isGenerating ? 'Generating Flashcards...' : 'Generate Flashcards'}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs tabular-nums">
            <span className="font-semibold text-[var(--text-main)]">
              Card {safeIndex + 1} of {cards.length}
            </span>
            <span className="text-[var(--text-muted)]">
              {ratedCount} / {cards.length} rated
            </span>
          </div>

          <Button
            variant="ghost"
            size="sm"
            isLoading={isGenerating}
            onClick={() => {
              setCardIndex(0);
              setIsRevealed(false);
              onGenerate(cards.length, true);
            }}
          >
            <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isGenerating ? 'Regenerating...' : 'Regenerate Deck'}</span>
          </Button>
        </div>

        <ProgressBar value={progressPercent} size="sm" />
      </div>

      {currentCard && (
        <Card padding="none" className="overflow-hidden">
          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="info">Question</Badge>
              {currentRating && (
                <Badge variant="neutral" className="capitalize">
                  Rated: {currentRating}
                </Badge>
              )}
            </div>

            <p className="text-base sm:text-lg font-medium text-[var(--text-main)] leading-relaxed whitespace-pre-wrap break-words max-w-[66ch]">
              {currentCard.front}
            </p>

            {isRevealed ? (
              <div className="pt-5 border-t border-[var(--border-subtle)] space-y-2.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Answer &amp; Explanation
                </span>
                <div className="p-4 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
                  <p className="text-sm text-[var(--text-main)] leading-relaxed whitespace-pre-wrap break-words">
                    {currentCard.back}
                  </p>
                </div>
              </div>
            ) : (
              <div className="pt-1">
                <Button variant="primary" size="md" onClick={() => setIsRevealed(true)}>
                  <Eye className="w-4 h-4" aria-hidden="true" />
                  <span>Show Answer</span>
                </Button>
              </div>
            )}
          </div>

          {isRevealed && (
            <div className="px-6 py-4 sm:px-8 bg-[var(--bg-subtle)] border-t border-[var(--border-subtle)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  How well did you recall this?
                </span>
                {isSavingRating && (
                  <span className="text-[11px] text-[var(--text-muted)]">Saving rating...</span>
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
                      className={`p-3 rounded-[var(--radius-md)] border text-left transition-colors disabled:opacity-55 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-highlight)] ${
                        isSelected ? btn.activeClass : btn.idleClass
                      }`}
                    >
                      <div className="text-xs font-semibold">{btn.label}</div>
                      <div className="text-[11px] opacity-85 mt-0.5">{btn.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </Card>
      )}

      <div className="flex items-center justify-between gap-3">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => handleSelectCard(safeIndex - 1)}
          disabled={safeIndex === 0}
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          <span>Previous</span>
        </Button>

        <div className="flex items-center gap-1.5 overflow-x-auto px-1">
          {cards.map((card, idx) => {
            const rated = ratings[card.id];
            const isCurrent = idx === safeIndex;
            return (
              <button
                key={card.id}
                type="button"
                aria-label={`Go to card ${idx + 1}${rated ? ` (rated ${rated})` : ''}`}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => handleSelectCard(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  isCurrent
                    ? 'w-6 bg-[var(--brand-accent)]'
                    : rated
                      ? 'w-2 bg-[var(--status-success-dot)]'
                      : 'w-2 bg-[var(--border-strong)]'
                }`}
              />
            );
          })}
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => handleSelectCard(safeIndex + 1)}
          disabled={safeIndex >= cards.length - 1}
        >
          <span>Next</span>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
