import { apiClient } from './client';
import { ProjectRequirement, ProjectRequirementType } from '@/types/journey';

export interface CreateRequirementPayload {
  description: string;
  requirement_type?: ProjectRequirementType;
  order?: number;
}

export interface UpdateRequirementPayload {
  description?: string;
  requirement_type?: ProjectRequirementType;
  order?: number;
  is_completed?: boolean;
}

export const requirementService = {
  async listByTopic(topicId: number): Promise<ProjectRequirement[]> {
    return apiClient.get<ProjectRequirement[]>(`/topics/${topicId}/requirements`);
  },

  async createForTopic(
    topicId: number,
    payload: CreateRequirementPayload
  ): Promise<ProjectRequirement> {
    return apiClient.post<ProjectRequirement>(`/topics/${topicId}/requirements`, payload);
  },

  async update(
    requirementId: number,
    payload: UpdateRequirementPayload
  ): Promise<ProjectRequirement> {
    return apiClient.patch<ProjectRequirement>(`/requirements/${requirementId}`, payload);
  },

  async toggle(requirementId: number): Promise<ProjectRequirement> {
    return apiClient.patch<ProjectRequirement>(`/requirements/${requirementId}/toggle`);
  },

  async delete(requirementId: number): Promise<void> {
    return apiClient.delete<void>(`/requirements/${requirementId}`);
  },
};
