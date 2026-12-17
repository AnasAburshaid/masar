import type { Journey } from '@/types/journey';
import type { JourneyProgress } from '@/types/progress';
import {
  getJourneyStatusCategory,
  sortJourneysForDashboard,
  type JourneyFilter,
  type JourneyStatusCategory,
} from './dashboardHelpers';

export interface JourneyListSummary {
  total: number;
  active: number;
  completed: number;
  notStarted: number;
}

export interface JourneyProgressStats {
  totalTopics: number;
  completedTopics: number;
  percentage: number;
  phaseCount: number;
  category: JourneyStatusCategory;
}

/**
 * Normalize progress telemetry for a journey card using backend-reported values.
 */
export function getJourneyProgressStats(
  progress?: JourneyProgress
): JourneyProgressStats {
  const totalTopics = progress?.total_topics ?? 0;
  const completedTopics = progress?.completed_topics ?? 0;
  const rawPct =
    progress && typeof progress.detailed_percentage === 'number'
      ? progress.detailed_percentage
      : progress?.percentage ?? 0;
  const percentage = Math.max(0, Math.min(100, Math.round(rawPct)));
  const category = getJourneyStatusCategory(progress);

  return {
    totalTopics,
    completedTopics,
    percentage,
    phaseCount: progress?.sections?.length ?? 0,
    category,
  };
}

/**
 * Compute status breakdown counts across all user journeys.
 */
export function computeJourneyListSummary(
  journeys: Journey[],
  progressMap: Record<number, JourneyProgress>
): JourneyListSummary {
  let active = 0;
  let completed = 0;
  let notStarted = 0;

  for (const journey of journeys) {
    const category = getJourneyStatusCategory(progressMap[journey.id]);
    if (category === 'in_progress') active += 1;
    else if (category === 'completed') completed += 1;
    else notStarted += 1;
  }

  return {
    total: journeys.length,
    active,
    completed,
    notStarted,
  };
}

/**
 * Sort journeys (active first, then unstarted, then completed) and apply status + search filters.
 */
export function filterAndSearchJourneys(
  journeys: Journey[],
  progressMap: Record<number, JourneyProgress>,
  filter: JourneyFilter,
  query: string
): Journey[] {
  const sorted = sortJourneysForDashboard(journeys, progressMap);
  const normalizedQuery = query.trim().toLowerCase();

  return sorted.filter((journey) => {
    if (filter !== 'all') {
      const cat = getJourneyStatusCategory(progressMap[journey.id]);
      if (cat !== filter) return false;
    }

    if (!normalizedQuery) return true;

    const haystack = [
      journey.title,
      journey.description ?? '',
      ...(journey.target_skills ?? []),
      journey.estimated_duration ?? '',
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}
