'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/services/api/errors';
import { revisionService } from '@/services/api/revision';
import type {
  Assessment,
  AssessmentAttemptResult,
  AssessmentDifficulty,
} from '@/types/assessment';
import type {
  Flashcard,
  ReviewRecord,
  RevisionOutcome,
  RevisionSession,
  RevisionSessionCompletion,
  RevisionTargetType,
} from '@/types/revision';
import { FlashcardDeck } from './FlashcardDeck';
import { RevisionHistoryList } from './RevisionHistoryList';
import { RevisionQuizRunner } from './RevisionQuizRunner';

export interface ActiveRevisionTarget {
  targetType: RevisionTargetType;
  targetId: number;
  title: string;
  journeyId?: number;
  journeyTitle?: string;
  sectionTitle?: string | null;
}

interface RevisionSessionWorkspaceProps {
  target: ActiveRevisionTarget;
  onSessionCompleted?: (completion: RevisionSessionCompletion) => void;
  onBack?: () => void;
}

type WorkspaceTab = 'flashcards' | 'quiz' | 'history';

export function RevisionSessionWorkspace({
  target,
  onSessionCompleted,
  onBack,
}: RevisionSessionWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('flashcards');
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [quiz, setQuiz] = useState<Assessment | null>(null);
  const [history, setHistory] = useState<ReviewRecord[]>([]);
  const [session, setSession] = useState<RevisionSession | null>(null);
  const [quizResult, setQuizResult] = useState<AssessmentAttemptResult | null>(null);
  const [completion, setCompletion] = useState<RevisionSessionCompletion | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isGeneratingCards, setIsGeneratingCards] = useState(false);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [isSavingRating, setIsSavingRating] = useState(false);
  const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [selectedSelfOutcome, setSelectedSelfOutcome] = useState<RevisionOutcome | ''>('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [insufficientContextMsg, setInsufficientContextMsg] = useState<string | null>(null);

  const loadTargetWorkspace = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setInsufficientContextMsg(null);
    setCompletion(null);
    setQuizResult(null);
    setSession(null);
    setSelectedSelfOutcome('');

    const [cardsRes, quizRes, histRes] = await Promise.allSettled([
      revisionService.getFlashcards(target.targetType, target.targetId),
      revisionService.getQuiz(target.targetType, target.targetId),
      revisionService.getHistory(target.targetType, target.targetId),
    ]);

    if (cardsRes.status === 'fulfilled') {
      setCards(cardsRes.value);
    } else {
      setCards([]);
      if (cardsRes.reason instanceof ApiError && !cardsRes.reason.isNotFound) {
        setErrorMsg(cardsRes.reason.userMessage);
      }
    }

    if (quizRes.status === 'fulfilled') {
      setQuiz(quizRes.value);
    } else {
      setQuiz(null);
      if (quizRes.reason instanceof ApiError && !quizRes.reason.isNotFound) {
        setErrorMsg((prev) => prev || quizRes.reason.userMessage);
      }
    }

    if (histRes.status === 'fulfilled') {
      setHistory(histRes.value);
    } else {
      setHistory([]);
    }

    setIsLoading(false);
  }, [target.targetId, target.targetType]);

  useEffect(() => {
    let active = true;
    async function init() {
      const [cardsRes, quizRes, histRes] = await Promise.allSettled([
        revisionService.getFlashcards(target.targetType, target.targetId),
        revisionService.getQuiz(target.targetType, target.targetId),
        revisionService.getHistory(target.targetType, target.targetId),
      ]);
      if (!active) return;

      setCards(cardsRes.status === 'fulfilled' ? cardsRes.value : []);
      setQuiz(quizRes.status === 'fulfilled' ? quizRes.value : null);
      setHistory(histRes.status === 'fulfilled' ? histRes.value : []);
      setSession(null);
      setQuizResult(null);
      setCompletion(null);
      setErrorMsg(null);
      setInsufficientContextMsg(null);
      setIsLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, [target.targetId, target.targetType]);

  const ensureActiveSession = async (): Promise<RevisionSession> => {
    if (session && session.status === 'in_progress') {
      return session;
    }
    const created = await revisionService.startSession(target.targetType, target.targetId);
    setSession(created);
    return created;
  };

  const handleGenerateFlashcards = async (count: number, regenerate: boolean) => {
    setIsGeneratingCards(true);
    setErrorMsg(null);
    setInsufficientContextMsg(null);
    try {
      const generated = await revisionService.generateFlashcards(
        target.targetType,
        target.targetId,
        { flashcard_count: count, regenerate }
      );
      setCards(generated);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.isInsufficientTopicContext) {
        setInsufficientContextMsg(err.userMessage);
      } else {
        setErrorMsg(err instanceof ApiError ? err.userMessage : 'Could not generate flashcards.');
      }
    } finally {
      setIsGeneratingCards(false);
    }
  };

  const handleGenerateQuiz = async (
    questionCount: number,
    difficulty: AssessmentDifficulty,
    regenerate: boolean
  ) => {
    setIsGeneratingQuiz(true);
    setErrorMsg(null);
    setInsufficientContextMsg(null);
    try {
      const generated = await revisionService.generateQuiz(
        target.targetType,
        target.targetId,
        { question_count: questionCount, difficulty, regenerate }
      );
      setQuiz(generated);
      setQuizResult(null);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.isInsufficientTopicContext) {
        setInsufficientContextMsg(err.userMessage);
      } else {
        setErrorMsg(err instanceof ApiError ? err.userMessage : 'Could not generate revision quiz.');
      }
    } finally {
      setIsGeneratingQuiz(false);
    }
  };

  const handleRateFlashcard = async (flashcardId: number, outcome: RevisionOutcome) => {
    setIsSavingRating(true);
    setErrorMsg(null);
    try {
      const activeSess = await ensureActiveSession();
      const updated = await revisionService.submitFlashcardRatings(activeSess.id, {
        ratings: [{ flashcard_id: flashcardId, outcome }],
      });
      setSession(updated);
    } catch (err: unknown) {
      setErrorMsg(err instanceof ApiError ? err.userMessage : 'Failed to save flashcard rating.');
    } finally {
      setIsSavingRating(false);
    }
  };

  const handleSubmitQuizAnswers = async (
    answers: Array<{ question_id: number; selected_option_index: number }>
  ) => {
    setIsSubmittingQuiz(true);
    setErrorMsg(null);
    try {
      const activeSess = await ensureActiveSession();
      const res = await revisionService.submitSessionQuiz(activeSess.id, { answers });
      setQuizResult(res.attempt_result);
      setSession(res.session);
    } catch (err: unknown) {
      setErrorMsg(err instanceof ApiError ? err.userMessage : 'Failed to grade revision quiz.');
    } finally {
      setIsSubmittingQuiz(false);
    }
  };

  const hasFlashcardRatings = session ? Object.keys(session.flashcard_ratings).length > 0 : false;
  const hasQuizSubmission = Boolean(quizResult || session?.assessment_attempt_id);
  const canComplete = hasFlashcardRatings || hasQuizSubmission || selectedSelfOutcome !== '';

  const handleCompleteSession = async () => {
    if (!canComplete) return;
    setIsCompleting(true);
    setErrorMsg(null);
    try {
      const activeSess = await ensureActiveSession();
      const payload = selectedSelfOutcome ? { outcome: selectedSelfOutcome } : {};
      const result = await revisionService.completeSession(activeSess.id, payload);
      setCompletion(result);
      setSession(result.session);
      setHistory((prev) => [result.review, ...prev]);
      onSessionCompleted?.(result);
    } catch (err: unknown) {
      setErrorMsg(err instanceof ApiError ? err.userMessage : 'Failed to complete revision session.');
    } finally {
      setIsCompleting(false);
    }
  };

  const handleStartFreshSession = async () => {
    setErrorMsg(null);
    setCompletion(null);
    setQuizResult(null);
    setSelectedSelfOutcome('');
    try {
      const fresh = await revisionService.startSession(target.targetType, target.targetId);
      setSession(fresh);
    } catch (err: unknown) {
      setErrorMsg(err instanceof ApiError ? err.userMessage : 'Could not start a new session.');
    }
  };

  const ratingsMap = session?.flashcard_ratings ?? {};
  const isCompletedState = Boolean(completion);

  return (
    <div className="space-y-5">
      {/* Workspace Header */}
      <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="md:hidden font-medium text-emerald-700 dark:text-emerald-400 hover:underline mr-1 cursor-pointer"
                >
                  ← Queue
                </button>
              )}
              <span className="px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-main)] font-medium capitalize">
                {target.targetType}
              </span>
              {target.journeyTitle && <span>{target.journeyTitle}</span>}
              {target.sectionTitle && (
                <>
                  <span aria-hidden="true">/</span>
                  <span>{target.sectionTitle}</span>
                </>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-main)] break-words">
              {target.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {target.journeyId && (
              <Link
                href={`/journeys/${target.journeyId}`}
                className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] transition-colors"
              >
                Open Journey
              </Link>
            )}
            <button
              type="button"
              onClick={() => void loadTargetWorkspace()}
              className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
            >
              Refresh
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div
          role="tablist"
          aria-label="Revision workspace modes"
          className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border-subtle)]"
        >
          {(
            [
              { id: 'flashcards', label: `Flashcards${cards.length > 0 ? ` (${cards.length})` : ''}` },
              { id: 'quiz', label: 'Revision Quiz' },
              { id: 'history', label: `History${history.length > 0 ? ` (${history.length})` : ''}` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Insufficient Context Banner */}
      {insufficientContextMsg && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2.5">
          <p className="text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200">
            More topic context needed before generating revision material
          </p>
          <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
            {insufficientContextMsg}
          </p>
          {target.journeyId && (
            <Link
              href={`/journeys/${target.journeyId}`}
              className="inline-flex items-center px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
            >
              Add Study Notes in Journey
            </Link>
          )}
        </div>
      )}

      {/* Error Banner */}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Completion State Banner */}
      {completion && (
        <div className="p-5 sm:p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                Revision session completed
              </h3>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                Outcome recorded as{' '}
                <span className="font-semibold capitalize">{completion.review.outcome}</span>
                {completion.review.score_percentage !== null
                  ? ` (${completion.review.score_percentage.toFixed(0)}% performance)`
                  : ''}
                . Your personal schedule has been adapted automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleStartFreshSession()}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              Practice Again
            </button>
          </div>
        </div>
      )}

      {/* Active Mode Content */}
      {activeTab === 'flashcards' && (
        <FlashcardDeck
          cards={cards}
          ratings={ratingsMap}
          isLoading={isLoading}
          isGenerating={isGeneratingCards}
          isSavingRating={isSavingRating}
          disabled={isCompletedState}
          onGenerate={(count, regen) => void handleGenerateFlashcards(count, regen)}
          onRateCard={handleRateFlashcard}
        />
      )}

      {activeTab === 'quiz' && (
        <RevisionQuizRunner
          quiz={quiz}
          quizResult={quizResult}
          isLoading={isLoading}
          isGenerating={isGeneratingQuiz}
          isSubmitting={isSubmittingQuiz}
          disabled={isCompletedState}
          onGenerate={(count, diff, regen) => void handleGenerateQuiz(count, diff, regen)}
          onSubmitAnswers={handleSubmitQuizAnswers}
        />
      )}

      {activeTab === 'history' && (
        <RevisionHistoryList history={history} isLoading={isLoading} />
      )}

      {/* Session Completion Footer */}
      {!isCompletedState && !isLoading && activeTab !== 'history' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[var(--text-main)]">
              Finish this revision session
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              {hasFlashcardRatings || hasQuizSubmission
                ? `Signals captured: ${Object.keys(ratingsMap).length} flashcard rating(s)${
                    hasQuizSubmission ? ' + quiz score' : ''
                  }.`
                : 'Rate flashcards, submit the quiz, or choose an overall recall rating to record this review.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!hasFlashcardRatings && !hasQuizSubmission && (
              <div className="flex items-center gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-subtle)]">
                {(['again', 'hard', 'good', 'easy'] as const).map((outcome) => (
                  <button
                    key={outcome}
                    type="button"
                    onClick={() => setSelectedSelfOutcome(outcome)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                      selectedSelfOutcome === outcome
                        ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {outcome}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={!canComplete || isCompleting}
              onClick={() => void handleCompleteSession()}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
            >
              {isCompleting ? 'Completing Session…' : 'Complete Revision'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
