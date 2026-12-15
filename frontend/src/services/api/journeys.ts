import { apiClient } from './client';
import {
  FullJourney,
  Journey,
  JourneyCreatePayload,
  JourneyUpdatePayload,
} from '@/types/journey';

export const journeyService = {
  /**
   * List all learning journeys owned by the authenticated user (GET /journeys).
   */
  async listJourneys(): Promise<Journey[]> {
    return apiClient.get<Journey[]>('/journeys');
  },

  /**
   * Retrieve a single learning journey by ID (GET /journeys/{id}).
   */
  async getJourney(journeyId: number): Promise<Journey> {
    return apiClient.get<Journey>(`/journeys/${journeyId}`);
  },

  /**
   * Retrieve complete enriched journey roadmap, phases, items, checklists, notes, and progress.
   */
  async getFullJourney(journeyId: number): Promise<FullJourney> {
    return apiClient.get<FullJourney>(`/journeys/${journeyId}/full`);
  },

  /**
   * Generate and persist a structured learning journey from an uploaded document.
   */
  async generateFromDocument(
    documentId: number,
    extraInstructions = ''
  ): Promise<FullJourney> {
    return apiClient.post<FullJourney>(`/journeys/from-document/${documentId}`, {
      extra_instructions: extraInstructions,
    });
  },

  /**
   * Create a new learning journey (POST /journeys).
   */
  async createJourney(payload: JourneyCreatePayload): Promise<Journey> {
    return apiClient.post<Journey>('/journeys', payload);
  },

  /**
   * Update an existing learning journey (PUT /journeys/{id}).
   */
  async updateJourney(journeyId: number, payload: JourneyUpdatePayload): Promise<Journey> {
    return apiClient.put<Journey>(`/journeys/${journeyId}`, payload);
  },

  /**
   * Delete a learning journey (DELETE /journeys/{id}).
   */
  async deleteJourney(journeyId: number): Promise<void> {
    return apiClient.delete<void>(`/journeys/${journeyId}`);
  },
};
