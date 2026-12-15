import { Journey } from '@/types/journey';
import { JourneyProgress } from '@/types/progress';
import { RecommendationType } from '@/types/recommendation';

export type JourneyStatusCategory = 'completed' | 'in_progress' | 'not_started';
export type JourneyFilter = 'all' | JourneyStatusCategory;

export function getJourneyStatusCategory(progress?: JourneyProgress): JourneyStatusCategory {
  if (!progress || progress.total_topics === 0) {
    return progress && progress.is_complete ? 'completed' : 'not_started';
  }
  if (progress.is_complete || progress.completed_topics >= progress.total_topics) {
    return 'completed';
  }
  if (progress.completed_topics > 0) {
    return 'in_progress';
  }
  return 'not_started';
}

const STATUS_PRIORITY: Record<JourneyStatusCategory, number> = {
  in_progress: 0,
  not_started: 1,
  completed: 2,
};

/**
 * Sort journeys for dashboard visibility: active ("in_progress") first, then
 * unstarted, then completed — preserving higher completion % within active items.
 */
export function sortJourneysForDashboard(
  journeys: Journey[],
  progressMap: Record<number, JourneyProgress>
): Journey[] {
  return [...journeys].sort((a, b) => {
    const progA = progressMap[a.id];
    const progB = progressMap[b.id];
    const catA = getJourneyStatusCategory(progA);
    const catB = getJourneyStatusCategory(progB);

    const priorityDiff = STATUS_PRIORITY[catA] - STATUS_PRIORITY[catB];
    if (priorityDiff !== 0) return priorityDiff;

    const pctDiff = (progB?.percentage ?? 0) - (progA?.percentage ?? 0);
    if (pctDiff !== 0) return pctDiff;

    const tsB = Date.parse(b.updated_at || b.created_at || '') || 0;
    const tsA = Date.parse(a.updated_at || a.created_at || '') || 0;
    if (tsB !== tsA) return tsB - tsA;
    return b.id - a.id;
  });
}

export function filterJourneysByStatus(
  journeys: Journey[],
  progressMap: Record<number, JourneyProgress>,
  filter: JourneyFilter
): Journey[] {
  if (filter === 'all') return journeys;
  return journeys.filter((j) => getJourneyStatusCategory(progressMap[j.id]) === filter);
}

/**
 * Pick the highest-priority journey to surface in the "Continue Learning" spotlight.
 */
export function pickSpotlightJourney(
  sortedJourneys: Journey[],
  progressMap: Record<number, JourneyProgress>
): Journey | null {
  if (sortedJourneys.length === 0) return null;
  const active = sortedJourneys.find(
    (j) => getJourneyStatusCategory(progressMap[j.id]) === 'in_progress'
  );
  if (active) return active;

  const queued = sortedJourneys.find(
    (j) => getJourneyStatusCategory(progressMap[j.id]) === 'not_started'
  );
  return queued || sortedJourneys[0];
}

const RECOMMENDATION_LABELS: Record<RecommendationType, string> = {
  next_topic: 'Next Topic',
  knowledge_gap: 'Knowledge Gap',
  review_refresher: 'Refresher',
  prerequisite: 'Prerequisite',
  journey_update: 'Roadmap Update',
};

export function formatRecommendationType(type: RecommendationType | string): string {
  if (type in RECOMMENDATION_LABELS) {
    return RECOMMENDATION_LABELS[type as RecommendationType];
  }
  return type
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
