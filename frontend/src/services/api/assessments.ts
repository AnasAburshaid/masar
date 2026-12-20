import { apiClient } from './client';
import type {
  Assessment,
  AssessmentAttemptResult,
  AssessmentAttemptSummary,
  AssessmentGeneratePayload,
  AssessmentLibraryOverview,
  AttemptSubmitPayload,
} from '@/types/assessment';

export const assessmentService = {
  /**
   * Generate an AI-powered MCQ assessment for a topic (POST /topics/{topic_id}/assessments/generate).
   */
  async generateAssessment(
    topicId: number,
    payload: AssessmentGeneratePayload
  ): Promise<Assessment> {
    return apiClient.post<Assessment>(`/topics/${topicId}/assessments/generate`, payload);
  },

  /**
   * List assessments generated for a specific topic (GET /topics/{topic_id}/assessments).
   */
  async listTopicAssessments(topicId: number): Promise<Assessment[]> {
    return apiClient.get<Assessment[]>(`/topics/${topicId}/assessments`);
  },

  /**
   * List all assessments belonging to the authenticated user (GET /assessments).
   */
  async listUserAssessments(): Promise<Assessment[]> {
    return apiClient.get<Assessment[]>('/assessments');
  },

  /**
   * Retrieve enriched saved assessments and recent attempts in a single request (GET /assessments/library).
   */
  async getLibraryOverview(): Promise<AssessmentLibraryOverview> {
    return apiClient.get<AssessmentLibraryOverview>('/assessments/library');
  },

  /**
   * Retrieve a single assessment without exposing answer keys (GET /assessments/{id}).
   */
  async getAssessment(assessmentId: number): Promise<Assessment> {
    return apiClient.get<Assessment>(`/assessments/${assessmentId}`);
  },

  /**
   * Delete an assessment and its attempts (DELETE /assessments/{id}).
   */
  async deleteAssessment(assessmentId: number): Promise<void> {
    return apiClient.delete<void>(`/assessments/${assessmentId}`);
  },

  /**
   * Start a new in-progress attempt for an assessment (POST /assessments/{id}/attempts).
   */
  async startAttempt(assessmentId: number): Promise<AssessmentAttemptSummary> {
    return apiClient.post<AssessmentAttemptSummary>(`/assessments/${assessmentId}/attempts`);
  },

  /**
   * List attempt history for an assessment (GET /assessments/{id}/attempts).
   */
  async listAttempts(assessmentId: number): Promise<AssessmentAttemptSummary[]> {
    return apiClient.get<AssessmentAttemptSummary[]>(`/assessments/${assessmentId}/attempts`);
  },

  /**
   * Submit selected MCQ answers for server-side grading (POST /assessments/attempts/{id}/submit).
   */
  async submitAttempt(
    attemptId: number,
    payload: AttemptSubmitPayload
  ): Promise<AssessmentAttemptResult> {
    return apiClient.post<AssessmentAttemptResult>(
      `/assessments/attempts/${attemptId}/submit`,
      payload
    );
  },

  /**
   * Retrieve attempt details and scored feedback (GET /assessments/attempts/{id}).
   */
  async getAttemptResult(attemptId: number): Promise<AssessmentAttemptResult> {
    return apiClient.get<AssessmentAttemptResult>(`/assessments/attempts/${attemptId}`);
  },
};
