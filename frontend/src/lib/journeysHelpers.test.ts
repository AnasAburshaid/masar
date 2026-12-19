import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeJourneyListSummary,
  filterAndSearchJourneys,
  getJourneyProgressStats,
} from './journeysHelpers';
import type { Journey } from '@/types/journey';
import type { JourneyProgress } from '@/types/progress';

const makeJourney = (
  id: number,
  title: string,
  opts: Partial<Journey> = {}
): Journey => ({
  id,
  user_id: 1,
  title,
  description: opts.description ?? '',
  target_skills: opts.target_skills,
  estimated_duration: opts.estimated_duration,
  created_at: '2026-12-10T10:00:00Z',
  updated_at: '2026-12-16T10:00:00Z',
});

const makeProgress = (
  journey_id: number,
  completed_topics: number,
  total_topics: number,
  opts?: {
    detailed_percentage?: number;
    completed_subitems?: number;
    total_subitems?: number;
  }
): JourneyProgress => ({
  journey_id,
  title: `J${journey_id}`,
  completed_topics,
  total_topics,
  percentage: total_topics > 0 ? Math.round((completed_topics / total_topics) * 100) : 0,
  detailed_percentage: opts?.detailed_percentage,
  completed_subitems: opts?.completed_subitems,
  total_subitems: opts?.total_subitems,
  is_complete: total_topics > 0 && completed_topics >= total_topics,
  sections: [],
});

test('getJourneyProgressStats computes consistent topic completion and separate checklist completion', () => {
  // 27 of 45 topics completed = 60%, even if detailed_percentage from sub-items differs (17%)
  const stats = getJourneyProgressStats(
    makeProgress(1, 27, 45, {
      detailed_percentage: 17.0,
      completed_subitems: 10,
      total_subitems: 60,
    })
  );
  assert.equal(stats.percentage, 60);
  assert.equal(stats.completedTopics, 27);
  assert.equal(stats.totalTopics, 45);
  assert.equal(stats.checklistCompleted, 10);
  assert.equal(stats.checklistTotal, 60);
  assert.equal(stats.checklistPercentage, 17);
  assert.equal(stats.category, 'in_progress');
});

test('computeJourneyListSummary counts active, completed, and not-started journeys', () => {
  const journeys = [
    makeJourney(1, 'Backend Systems'),
    makeJourney(2, 'TypeScript Core'),
    makeJourney(3, 'Docker Basics'),
  ];
  const progressMap: Record<number, JourneyProgress> = {
    1: makeProgress(1, 3, 6),
    2: makeProgress(2, 4, 4),
    3: makeProgress(3, 0, 5),
  };

  const summary = computeJourneyListSummary(journeys, progressMap);
  assert.deepEqual(summary, {
    total: 3,
    active: 1,
    completed: 1,
    notStarted: 1,
  });
});

test('filterAndSearchJourneys filters by status and searches title, description, and skills', () => {
  const journeys = [
    makeJourney(1, 'Backend Systems', {
      description: 'REST APIs and PostgreSQL',
      target_skills: ['FastAPI', 'SQL'],
    }),
    makeJourney(2, 'Frontend Architecture', {
      description: 'React 19 and Next.js',
      target_skills: ['React', 'Tailwind'],
    }),
    makeJourney(3, 'Cloud Foundations', {
      description: 'Containers and networking',
      target_skills: ['Docker'],
    }),
  ];
  const progressMap: Record<number, JourneyProgress> = {
    1: makeProgress(1, 2, 4),
    2: makeProgress(2, 5, 5),
    3: makeProgress(3, 0, 3),
  };

  const bySkill = filterAndSearchJourneys(journeys, progressMap, 'all', 'tailwind');
  assert.deepEqual(bySkill.map((j) => j.id), [2]);

  const activeOnly = filterAndSearchJourneys(journeys, progressMap, 'in_progress', '');
  assert.deepEqual(activeOnly.map((j) => j.id), [1]);

  const emptyMatch = filterAndSearchJourneys(journeys, progressMap, 'completed', 'fastapi');
  assert.equal(emptyMatch.length, 0);
});
