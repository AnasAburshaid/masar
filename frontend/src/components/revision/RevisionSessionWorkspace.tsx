'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  InlineAlert,
  LinkButton,
  Tabs,
} from '@/components/ui';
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
  hasFlashcards?: boolean;
  hasQuiz?: boolean;
}

interface RevisionSessionWorkspaceProps {
  target: ActiveRevisionTarget;
  onSessionCompleted?: (completion: RevisionSessionCompletion) => void;
  onBack?: () => void;
  onActiveWorkChange?: (hasUncompletedWork: boolean) => void;
}

type WorkspaceTab = 'flashcards' | 'quiz' | 'history';

export function RevisionSessionWorkspace({
  target,
  onSessionCompleted,
  onBack,
  onActiveWorkChange,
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

  const fetchTargetMaterial = useCallback(
    async (forceCheckAll: boolean) => {
      const shouldFetchCards = forceCheckAll || target.hasFlashcards !== false;
      const shouldFetchQuiz = forceCheckAll || target.hasQuiz !== false;

      const [cardsRes, quizRes, histRes] = await Promise.allSettled([
        shouldFetchCards
          ? revisionService.getFlashcards(target.targetType, target.targetId)
          : Promise.resolve([] as Flashcard[]),
        shouldFetchQuiz
          ? revisionService.getQuiz(target.targetType, target.targetId)
          : Promise.resolve(null),
        revisionService.getHistory(target.targetType, target.targetId),
      ]);

      return { cardsRes, quizRes, histRes };
    },
    [target.hasFlashcards, target.hasQuiz, target.targetId, target.targetType]
  );

  const loadTargetWorkspace = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setInsufficientContextMsg(null);
    setCompletion(null);
    setQuizResult(null);
    setSession(null);
    setSelectedSelfOutcome('');

    const { cardsRes, quizRes, histRes } = await fetchTargetMaterial(false);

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

    setHistory(histRes.status === 'fulfilled' ? histRes.value : []);
    setIsLoading(false);
  }, [fetchTargetMaterial]);

  useEffect(() => {
    let active = true;
    async function init() {
      const { cardsRes, quizRes, histRes } = await fetchTargetMaterial(false);
      if (!active) return;

      setCards(cardsRes.status === 'fulfilled' ? cardsRes.value : []);
      setQuiz(quizRes.status === 'fulfilled' ? quizRes.value : null);
      setHistory(histRes.status === 'fulfilled' ? histRes.value : []);
      setSession(null);
      setQuizResult(null);
      setCompletion(null);
      setSelectedSelfOutcome('');
      setErrorMsg(null);
      setInsufficientContextMsg(null);
      setIsLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, [fetchTargetMaterial]);

  const hasFlashcardRatings = session ? Object.keys(session.flashcard_ratings).length > 0 : false;
  const hasQuizSubmission = Boolean(quizResult || session?.assessment_attempt_id);
  const canComplete = hasFlashcardRatings || hasQuizSubmission || selectedSelfOutcome !== '';

  useEffect(() => {
    const hasUncompleted =
      !completion &&
      session?.status === 'in_progress' &&
      (hasFlashcardRatings || hasQuizSubmission);
    onActiveWorkChange?.(Boolean(hasUncompleted));
  }, [completion, session?.status, hasFlashcardRatings, hasQuizSubmission, onActiveWorkChange]);

  const ensureActiveSession = async (): Promise<RevisionSession> => {
    if (session && session.status === 'in_progress') {
      return session;
    }
    const created = await revisionService.startSession(target.targetType, target.targetId);
    setSession(created);
    return created;
  };

  const handleGenerateFlashcards = async (count: number, regenerate: boolean) => {
    if (isGeneratingCards) return;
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
    if (isGeneratingQuiz) return;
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
        setErrorMsg(
          err instanceof ApiError ? err.userMessage : 'Could not generate revision quiz.'
        );
      }
    } finally {
      setIsGeneratingQuiz(false);
    }
  };

  const handleRateFlashcard = async (flashcardId: number, outcome: RevisionOutcome) => {
    if (isSavingRating || completion) return;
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
    if (isSubmittingQuiz || completion) return;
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

  const handleCompleteSession = async () => {
    if (!canComplete || isCompleting || completion) return;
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
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('masar:revision-updated'));
        window.dispatchEvent(new CustomEvent('masar:notifications-updated'));
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof ApiError ? err.userMessage : 'Failed to complete revision session.'
      );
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
      <Card padding="md" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="md:hidden font-medium text-[var(--brand-text)] hover:underline mr-1 cursor-pointer"
                >
                  ← Queue
                </button>
              )}
              <Badge variant="neutral" className="capitalize">
                {target.targetType}
              </Badge>
              {target.journeyTitle && <span>{target.journeyTitle}</span>}
              {target.sectionTitle && (
                <>
                  <span aria-hidden="true">/</span>
                  <span>{target.sectionTitle}</span>
                </>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-[var(--text-main)] break-words">
              {target.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {target.journeyId && (
              <LinkButton href={`/journeys/${target.journeyId}`} variant="secondary" size="sm">
                Open Journey
              </LinkButton>
            )}
            <Button variant="ghost" size="sm" onClick={() => void loadTargetWorkspace()}>
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </Button>
          </div>
        </div>

        <Tabs
          variant="underline"
          ariaLabel="Revision workspace modes"
          value={activeTab}
          onChange={(id) => setActiveTab(id)}
          items={[
            {
              id: 'flashcards',
              label: 'Flashcards',
              count: cards.length > 0 ? cards.length : undefined,
            },
            { id: 'quiz', label: 'Revision Quiz' },
            {
              id: 'history',
              label: 'History',
              count: history.length > 0 ? history.length : undefined,
            },
          ]}
        />
      </Card>

      {insufficientContextMsg && (
        <InlineAlert
          variant="warning"
          title="More topic context needed before generating revision material"
          message={insufficientContextMsg}
          action={
            target.journeyId ? (
              <LinkButton href={`/journeys/${target.journeyId}`} variant="secondary" size="sm">
                Add Study Notes in Journey
              </LinkButton>
            ) : undefined
          }
        />
      )}

      {errorMsg && (
        <InlineAlert
          variant="error"
          message={errorMsg}
          onDismiss={() => setErrorMsg(null)}
        />
      )}

      {completion && (
        <Card
          padding="md"
          className="border-[var(--status-success-border)] bg-[var(--status-success-bg)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-[var(--status-success-text)]">
              Revision session completed
            </h3>
            <p className="text-xs text-[var(--text-main)]">
              Outcome recorded as{' '}
              <span className="font-semibold capitalize">{completion.review.outcome}</span>
              {completion.review.score_percentage !== null
                ? ` (${Math.round(completion.review.score_percentage)}% performance)`
                : ''}
              . Your spaced-repetition schedule has been updated.
            </p>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleStartFreshSession()}
            className="shrink-0"
          >
            Practice Again
          </Button>
        </Card>
      )}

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

      {!isCompletedState && !isLoading && activeTab !== 'history' && (
        <Card padding="md" className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[var(--text-main)]">
              Complete revision session
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {hasFlashcardRatings || hasQuizSubmission
                ? `Signals captured: ${Object.keys(ratingsMap).length} flashcard rating(s)${
                    hasQuizSubmission ? ' + quiz score' : ''
                  }.`
                : 'Rate flashcards, submit the quiz, or select an overall recall rating to record this session.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!hasFlashcardRatings && !hasQuizSubmission && (
              <div
                role="group"
                aria-label="Overall recall outcome"
                className="flex items-center gap-1 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-1 border border-[var(--border-subtle)]"
              >
                {(['again', 'hard', 'good', 'easy'] as const).map((outcome) => (
                  <button
                    key={outcome}
                    type="button"
                    aria-pressed={selectedSelfOutcome === outcome}
                    onClick={() => setSelectedSelfOutcome(outcome)}
                    className={`px-2.5 py-1 rounded-[var(--radius-sm)] text-xs font-medium capitalize transition-colors cursor-pointer ${
                      selectedSelfOutcome === outcome
                        ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs font-semibold'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {outcome}
                  </button>
                ))}
              </div>
            )}

            <Button
              variant="primary"
              size="sm"
              isLoading={isCompleting}
              disabled={!canComplete}
              onClick={() => void handleCompleteSession()}
            >
              {isCompleting ? 'Completing...' : 'Complete Revision'}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
