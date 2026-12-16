export type ProfileCategory =
  | 'skill'
  | 'technology'
  | 'language'
  | 'experience'
  | 'project'
  | 'education'
  | 'knowledge'
  | 'goal';

export type SkillLevel = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export type ProfileItemStatus = 'active' | 'in_progress' | 'completed' | 'paused';

export type ProfileSourceType = 'manual' | 'document' | 'conversation';

export interface ProfileItem {
  id: number;
  user_id: number;
  category: ProfileCategory;
  name: string;
  level?: SkillLevel | null;
  description?: string | null;
  duration?: string | null;
  tools_used?: string[];
  organization?: string | null;
  role?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  is_current?: boolean;
  highlights?: string[];
  status?: ProfileItemStatus | null;
  is_confirmed: boolean;
  source_type: ProfileSourceType;
  source_id?: number | null;
  created_at: string;
  updated_at?: string | null;
}

export interface LearningProfile {
  user_id: number;
  bio: string;
  confirmed_items: ProfileItem[];
  inferred_items: ProfileItem[];
  total_items: number;
}

export interface ProfileItemCreatePayload {
  name: string;
  category: ProfileCategory;
  level?: SkillLevel | null;
  description?: string | null;
  duration?: string | null;
  tools_used?: string[];
  organization?: string | null;
  role?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  is_current?: boolean;
  highlights?: string[];
  status?: ProfileItemStatus | null;
  is_confirmed?: boolean;
}

export interface ProfileItemUpdatePayload {
  name?: string;
  category?: ProfileCategory;
  level?: SkillLevel | null;
  description?: string | null;
  duration?: string | null;
  tools_used?: string[];
  organization?: string | null;
  role?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  is_current?: boolean;
  highlights?: string[];
  status?: ProfileItemStatus | null;
  is_confirmed?: boolean;
}

export interface ProfileBioUpdatePayload {
  bio: string;
}

export interface ProfileExtractionConflict {
  name: string;
  category: ProfileCategory;
  existing_summary: string;
  extracted_summary: string;
  reason: string;
}

export interface ProfileExtractionResponse {
  extracted_items: ProfileItem[];
  source_type: string;
  source_id: number;
  skipped_duplicates?: string[];
  ignored_unknown?: string[];
  potential_conflicts?: ProfileExtractionConflict[];
}

export type CompletenessStatus = 'complete' | 'partial' | 'missing';

export interface CompletenessSection {
  id: string;
  label: string;
  status: CompletenessStatus;
  summary: string;
  detail: string;
  action_label?: string | null;
  action_section?: string | null;
}

export interface ProfileCompletenessReport {
  score: number;
  strong_sections: number;
  partial_sections: number;
  missing_sections: number;
  total_sections: number;
  sections: CompletenessSection[];
}

export type MaintenanceKind = 'duplicate' | 'missing_details' | 'needs_update' | 'conflict';

export interface ProfileMaintenanceSuggestion {
  id: string;
  kind: MaintenanceKind;
  severity: 'info' | 'warning';
  title: string;
  description: string;
  item_ids: number[];
  recommended_action: string;
}

export interface ProfileTimelineSummary {
  current_count: number;
  historical_count: number;
  confirmed_count: number;
  pending_count: number;
}

export interface ProfileActivityItem {
  id?: number | null;
  user_id: number;
  event_type: string;
  description: string;
  category?: ProfileCategory | null;
  item_id?: number | null;
  document_id?: number | null;
  created_at: string;
}

export interface ProfileIntelligenceResponse {
  completeness: ProfileCompletenessReport;
  suggestions: ProfileMaintenanceSuggestion[];
  timeline: ProfileTimelineSummary;
  activities: ProfileActivityItem[];
}
