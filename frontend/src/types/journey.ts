/**
 * Types and interfaces for Enriched Learning Journeys, Phases, Modules, Projects, Objectives, and Notes.
 */

import { ItemProgress, JourneyProgress, SectionProgress } from './progress';

export type LearningItemType = 'topic' | 'module' | 'project';
export type ProjectRequirementType = 'requirement' | 'deliverable';

export interface ProjectDetails {
  description: string;
  objectives: string[];
  deliverables: string[];
  technologies: string[];
}

export interface LearningObjective {
  id: number;
  topic_id: number;
  description: string;
  is_completed: boolean;
  order: number;
  created_at: string;
}

export interface ProjectRequirement {
  id: number;
  topic_id: number;
  description: string;
  requirement_type: ProjectRequirementType;
  is_completed: boolean;
  order: number;
  created_at: string;
}

export interface Journey {
  id: number;
  title: string;
  description: string;
  user_id?: number | null;
  goals?: string[];
  expected_outcomes?: string[];
  estimated_duration?: string;
  weekly_study_schedule?: string;
  target_skills?: string[];
  created_at?: string;
  updated_at?: string;
}

export interface JourneyCreatePayload {
  title: string;
  description: string;
  goals?: string[];
  expected_outcomes?: string[];
  estimated_duration?: string;
  weekly_study_schedule?: string;
  target_skills?: string[];
}

export interface JourneyUpdatePayload {
  title?: string;
  description?: string;
  goals?: string[];
  expected_outcomes?: string[];
  estimated_duration?: string;
  weekly_study_schedule?: string;
  target_skills?: string[];
}

export interface Section {
  id: number;
  journey_id: number;
  title: string;
  order?: number;
  duration?: string;
  why_it_matters?: string;
  learning_objectives?: string[];
  recommended_priorities?: string[];
  created_at?: string;
  updated_at?: string;
}

export interface SectionCreatePayload {
  journey_id: number;
  title: string;
  order?: number;
  duration?: string;
  why_it_matters?: string;
  learning_objectives?: string[];
  recommended_priorities?: string[];
}

export interface SectionUpdatePayload {
  title?: string;
  order?: number;
  duration?: string;
  why_it_matters?: string;
  learning_objectives?: string[];
  recommended_priorities?: string[];
}

export interface Topic {
  id: number;
  section_id: number;
  title: string;
  is_completed: boolean;
  item_type?: LearningItemType;
  order?: number;
  description?: string;
  project_details?: ProjectDetails | null;
  created_at?: string;
  updated_at?: string;
}

export interface TopicCreatePayload {
  section_id: number;
  title: string;
  is_completed?: boolean;
  item_type?: LearningItemType;
  order?: number;
  description?: string;
  project_details?: ProjectDetails | null;
}

export interface TopicUpdatePayload {
  title?: string;
  is_completed?: boolean;
  item_type?: LearningItemType;
  order?: number;
  description?: string;
  project_details?: ProjectDetails | null;
}

export interface Note {
  id: number;
  topic_id: number;
  content: string;
  created_at?: string;
  updated_at?: string;
}

export interface NoteCreatePayload {
  topic_id: number;
  content: string;
}

export interface NoteUpdatePayload {
  content: string;
}

export interface FullTopicItem extends Topic {
  progress: ItemProgress;
  objectives: LearningObjective[];
  requirements: ProjectRequirement[];
  notes: Note[];
}

export interface FullSection extends Section {
  progress: SectionProgress;
  modules_count: number;
  projects_count: number;
  completed_modules_count: number;
  completed_projects_count: number;
  items: FullTopicItem[];
}

export interface FullJourney extends Journey {
  progress: JourneyProgress;
  sections: FullSection[];
}
