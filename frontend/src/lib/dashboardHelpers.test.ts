import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUpNextActions,
  deriveRecentLearningActivity,
  filterJourneysByStatus,
  formatRecommendationType,
  getJourneyStatusCategory,
  getNextLearningStep,
  pickSpotlightJourney,
  sortJourneysForDashboard,
} from './dashboardHelpers';
import { FullJourney, Journey } from '@/types/journey';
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

test('formatRecommendationType maps recommendation types cleanly', () => {
  assert.equal(formatRecommendationType('review_refresher'), 'Revision');
  assert.equal(formatRecommendationType('knowledge_gap'), 'Assessment');
  assert.equal(formatRecommendationType('next_topic'), 'Next topic');
  assert.equal(formatRecommendationType('custom_next_step'), 'Custom Next Step');
});

test('getNextLearningStep resolves first incomplete item and derives recent learning activity', () => {
  const journey = makeJourney(4, 'Backend Architecture', '2026-12-16T10:00:00Z');
  const fullJourney: FullJourney = {
    ...journey,
    progress: makeProgress(4, 1, 2),
    sections: [
      {
        id: 10,
        journey_id: 4,
        title: 'Phase 1: Core APIs',
        order: 1,
        progress: {
          section_id: 10,
          title: 'Phase 1: Core APIs',
          completed_topics: 1,
          total_topics: 2,
          percentage: 50,
          is_complete: false,
          items: [],
        },
        modules_count: 2,
        projects_count: 0,
        completed_modules_count: 1,
        completed_projects_count: 0,
        items: [
          {
            id: 101,
            section_id: 10,
            title: 'HTTP Fundamentals',
            is_completed: true,
            item_type: 'module',
            order: 1,
            updated_at: '2026-12-16T12:00:00Z',
            progress: {
              topic_id: 101,
              title: 'HTTP Fundamentals',
              item_type: 'module',
              is_complete: true,
              completed_items: 1,
              total_items: 1,
              percentage: 100,
            },
            objectives: [],
            requirements: [],
            notes: [],
          },
          {
            id: 102,
            section_id: 10,
            title: 'Auth Middleware',
            is_completed: false,
            item_type: 'module',
            order: 2,
            progress: {
              topic_id: 102,
              title: 'Auth Middleware',
              item_type: 'module',
              is_complete: false,
              completed_items: 0,
              total_items: 1,
              percentage: 0,
            },
            objectives: [],
            requirements: [],
            notes: [],
          },
        ],
      },
    ],
  };

  const next = getNextLearningStep(journey, fullJourney);
  assert.equal(next.sectionId, 10);
  assert.equal(next.itemId, 102);
  assert.equal(next.itemTitle, 'Auth Middleware');
  assert.equal(next.href, '/journeys/4/phases/10?item=102');

  const fallback = getNextLearningStep(journey, null);
  assert.equal(fallback.href, '/journeys/4');

  const events = deriveRecentLearningActivity([journey], fullJourney, 4);
  assert.equal(events.length, 2);
  assert.equal(events[0].title, 'HTTP Fundamentals');
  assert.equal(events[0].kind, 'completed_item');
});

test('buildUpNextActions eliminates duplicate primary next-topic action and distinguishes categories', () => {
  const actions = buildUpNextActions(
    {
      journeyId: 4,
      journeyTitle: 'Backend Architecture',
      sectionId: 10,
      sectionTitle: 'Phase 1: Core APIs',
      itemId: 102,
      itemTitle: 'Auth Middleware',
      itemType: 'module',
      href: '/journeys/4/phases/10?item=102',
    },
    {
      user_id: 1,
      total_completed_topics: 2,
      total_in_progress_topics: 1,
      active_journey_titles: ['Backend Architecture'],
      knowledge_gaps: [
        {
          topic_name: 'JWT Validation',
          description: 'Weak accuracy on token expiry questions',
          remedy: 'Review verification checks in Auth Middleware',
          related_journey_id: 4,
          related_journey_title: 'Backend Architecture',
        },
      ],
      recommendations: [
        // Duplicate of primary Continue Learning item — MUST be excluded!
        {
          title: "Study 'Auth Middleware' in Backend Architecture",
          reason: "This is the immediate next incomplete topic in section 'Phase 1: Core APIs'.",
          recommendation_type: 'next_topic',
          journey_id: 4,
          section_id: 10,
          action_payload: { topic_id: 102, title: 'Auth Middleware' },
          confidence: 0.95,
          created_at: '2026-12-16T10:00:00Z',
        },
        // Refresher recommendation
        {
          title: "Review and reinforce 'HTTP Fundamentals'",
          reason: 'Your personal study notes mention confused items.',
          recommendation_type: 'review_refresher',
          journey_id: 4,
          section_id: 10,
          action_payload: { topic_id: 101 },
          confidence: 0.9,
          created_at: '2026-12-16T10:00:00Z',
        },
        // Distinct next_topic in a DIFFERENT journey — kept, redundant boilerplate hidden
        {
          title: "Study 'Docker Compose' in DevOps Track",
          reason: "This is the immediate next incomplete topic in section 'Containers'.",
          recommendation_type: 'next_topic',
          journey_id: 9,
          section_id: 21,
          action_payload: { topic_id: 301, title: 'Docker Compose' },
          confidence: 0.85,
          created_at: '2026-12-16T10:00:00Z',
        },
      ],
      generated_at: '2026-12-16T10:00:00Z',
    },
    4
  );

  assert.equal(actions.length, 3);
  assert.equal(actions[0].category, 'assessment');
  assert.equal(actions[0].categoryLabel, 'Assessment');
  assert.equal(actions[1].category, 'revision');
  assert.equal(actions[1].categoryLabel, 'Revision');
  assert.ok(actions[1].subtitle?.includes('study notes'));
  assert.equal(actions[2].category, 'next_topic');
  assert.equal(actions[2].categoryLabel, 'Next topic');
  assert.equal(actions[2].subtitle, undefined);
});
