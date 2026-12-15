export interface ItemProgress {
  topic_id: number;
  title: string;
  item_type: 'topic' | 'module' | 'project' | string;
  completed_items: number;
  total_items: number;
  percentage: number;
  is_complete: boolean;
  uses_child_items?: boolean;
}

export interface SectionProgress {
  section_id: number;
  title: string;
  completed_topics: number;
  total_topics: number;
  percentage: number;
  detailed_percentage?: number;
  completed_subitems?: number;
  total_subitems?: number;
  completed_modules?: number;
  total_modules?: number;
  completed_projects?: number;
  total_projects?: number;
  is_complete: boolean;
  items?: ItemProgress[];
}

export interface JourneyProgress {
  journey_id: number;
  title: string;
  completed_topics: number;
  total_topics: number;
  percentage: number;
  detailed_percentage?: number;
  completed_subitems?: number;
  total_subitems?: number;
  completed_modules?: number;
  total_modules?: number;
  completed_projects?: number;
  total_projects?: number;
  is_complete: boolean;
  sections: SectionProgress[];
}

export interface DashboardStats {
  totalJourneys: number;
  completedJourneys: number;
  inProgressJourneys: number;
  notStartedJourneys: number;
  totalTopics: number;
  completedTopics: number;
  inProgressTopics: number;
  overallPercentage: number;
}
