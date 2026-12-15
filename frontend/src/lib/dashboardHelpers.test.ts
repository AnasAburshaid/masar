import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterJourneysByStatus,
  formatRecommendationType,
  getJourneyStatusCategory,
  pickSpotlightJourney,
  sortJourneysForDashboard,
} from './dashboardHelpers';
import { Journey } from '@/types/journey';
import { JourneyProgress } from '@/types/progress';

const makeJourney = (id: number, title: string, updated_at: string): Journey => ({
  id,
  user_id: 1,
  title,
  description: '',
  created_at: updated_at,
  updated_at,
});

const makeProgress = (
  journey_id: number,
  completed: number,
  total: number,
  is_complete = false
): JourneyProgress => ({
  journey_id,
  title: `Journey ${journey_id}`,
  completed_topics: completed,
  total_topics: total,
  percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
  is_complete,
  sections: [],
});

test('sortJourneysForDashboard puts in-progress journeys ahead of not-started and completed', () => {
  const journeys = [
    makeJourney(1, 'Completed One', '2026-12-10T10:00:00Z'),
    makeJourney(2, 'Queued One', '2026-12-12T10:00:00Z'),
    makeJourney(3, 'Active Low', '2026-12-11T10:00:00Z'),
    makeJourney(4, 'Active High', '2026-12-09T10:00:00Z'),
  ];
  const progressMap: Record<number, JourneyProgress> = {
    1: makeProgress(1, 5, 5, true),
    2: makeProgress(2, 0, 4, false),
    3: makeProgress(3, 1, 5, false),
    4: makeProgress(4, 3, 5, false),
  };

  const sorted = sortJourneysForDashboard(journeys, progressMap);
  assert.deepEqual(
    sorted.map((j) => j.id),
    [4, 3, 2, 1]
  );

  const spotlight = pickSpotlightJourney(sorted, progressMap);
  assert.equal(spotlight?.id, 4);
  assert.equal(getJourneyStatusCategory(progressMap[1]), 'completed');
  assert.equal(filterJourneysByStatus(sorted, progressMap, 'in_progress').length, 2);
});

test('formatRecommendationType formats enum and fallback snake_case values cleanly', () => {
  assert.equal(formatRecommendationType('review_refresher'), 'Refresher');
  assert.equal(formatRecommendationType('knowledge_gap'), 'Knowledge Gap');
  assert.equal(formatRecommendationType('custom_next_step'), 'Custom Next Step');
});
