import { apiClient } from './client';
import type { Assessment, AttemptSubmitPayload } from '@/types/assessment';
import type {
  CompleteRevisionSessionPayload,
  Flashcard,
  FlashcardGeneratePayload,
  ReviewRecord,
  RevisionDueItem,
  RevisionQuizGeneratePayload,
  RevisionSession,
  RevisionSessionCompletion,
  RevisionSessionQuizResult,
  RevisionTargetType,
  SubmitFlashcardRatingsPayload,
} from '@/types/revision';

export const revisionService = {
  /**
   * List currently due revision items without exposing future review dates.
   */
  async listDue(journeyId?: number): Promise<RevisionDueItem[]> {
    const query = journeyId ? `?journey_id=${journeyId}` : '';
    return apiClient.get<RevisionDueItem[]>(`/revision/due${query}`);
  },

  /**
   * Retrieve persisted flashcards for a revision target.
   */
  async getFlashcards(targetType: RevisionTargetType, targetId: number): Promise<Flashcard[]> {
    return apiClient.get<Flashcard[]>(`/revision/targets/${targetType}/${targetId}/flashcards`);
  },

  /**
   * Generate (or reuse cached) flashcards for a completed target.
   */
  async generateFlashcards(
    targetType: RevisionTargetType,
    targetId: number,
    payload: FlashcardGeneratePayload = {}
  ): Promise<Flashcard[]> {
    return apiClient.post<Flashcard[]>(
      `/revision/targets/${targetType}/${targetId}/flashcards/generate`,
      payload
    );
  },

  /**
   * Retrieve the persisted short MCQ revision quiz for a target (answer keys withheld).
   */
  async getQuiz(targetType: RevisionTargetType, targetId: number): Promise<Assessment> {
    return apiClient.get<Assessment>(`/revision/targets/${targetType}/${targetId}/quiz`);
  },

  /**
   * Generate (or reuse cached) short MCQ revision quiz for a target.
   */
  async generateQuiz(
    targetType: RevisionTargetType,
    targetId: number,
    payload: RevisionQuizGeneratePayload = {}
  ): Promise<Assessment> {
    return apiClient.post<Assessment>(
      `/revision/targets/${targetType}/${targetId}/quiz/generate`,
      payload
    );
  },

  /**
   * Start (or resume an active) revision session for a target.
   */
  async startSession(
    targetType: RevisionTargetType,
    targetId: number
  ): Promise<RevisionSession> {
    return apiClient.post<RevisionSession>(
      `/revision/targets/${targetType}/${targetId}/sessions`
    );
  },

  /**
   * Retrieve a revision session by ID.
   */
  async getSession(sessionId: number): Promise<RevisionSession> {
    return apiClient.get<RevisionSession>(`/revision/sessions/${sessionId}`);
  },

  /**
   * Submit flashcard recall ratings inside an active revision session.
   */
  async submitFlashcardRatings(
    sessionId: number,
    payload: SubmitFlashcardRatingsPayload
  ): Promise<RevisionSession> {
    return apiClient.post<RevisionSession>(
      `/revision/sessions/${sessionId}/flashcards/rate`,
      payload
    );
  },

  /**
   * Submit MCQ revision quiz answers inside an active revision session.
   */
  async submitSessionQuiz(
    sessionId: number,
    payload: AttemptSubmitPayload
  ): Promise<RevisionSessionQuizResult> {
    return apiClient.post<RevisionSessionQuizResult>(
      `/revision/sessions/${sessionId}/quiz/submit`,
      payload
    );
  },

  /**
   * Complete an active revision session and recalculate schedule behind the scenes.
   */
  async completeSession(
    sessionId: number,
    payload: CompleteRevisionSessionPayload = {}
  ): Promise<RevisionSessionCompletion> {
    return apiClient.post<RevisionSessionCompletion>(
      `/revision/sessions/${sessionId}/complete`,
      payload
    );
  },

  /**
   * Retrieve past review history for a target without exposing future dates.
   */
  async getHistory(
    targetType: RevisionTargetType,
    targetId: number
  ): Promise<ReviewRecord[]> {
    return apiClient.get<ReviewRecord[]>(
      `/revision/targets/${targetType}/${targetId}/history`
    );
  },
};
