import { apiClient } from './client';
import { LearningObjective } from '@/types/journey';

export interface CreateObjectivePayload {
  description: string;
  order?: number;
}

export interface UpdateObjectivePayload {
  description?: string;
  order?: number;
  is_completed?: boolean;
}

export const objectiveService = {
  async listByTopic(topicId: number): Promise<LearningObjective[]> {
    return apiClient.get<LearningObjective[]>(`/topics/${topicId}/objectives`);
  },

  async createForTopic(
    topicId: number,
    payload: CreateObjectivePayload
  ): Promise<LearningObjective> {
    return apiClient.post<LearningObjective>(`/topics/${topicId}/objectives`, payload);
  },

  async update(
    objectiveId: number,
    payload: UpdateObjectivePayload
  ): Promise<LearningObjective> {
    return apiClient.patch<LearningObjective>(`/objectives/${objectiveId}`, payload);
  },

  async toggle(objectiveId: number): Promise<LearningObjective> {
    return apiClient.patch<LearningObjective>(`/objectives/${objectiveId}/toggle`);
  },

  async delete(objectiveId: number): Promise<void> {
    return apiClient.delete<void>(`/objectives/${objectiveId}`);
  },
};
