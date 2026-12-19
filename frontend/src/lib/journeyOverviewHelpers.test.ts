import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPhaseStatuses,
  extractProjectHighlights,
  formatPhaseMixLabel,
  getChecklistCompletionPercentage,
  getEffectivePercentage,
  getPhaseSummaryText,
  getTopicCompletionPercentage,
} from './journeyOverviewHelpers';
import { FullSection } from '@/types/journey';

const makeSection = (
  id: number,
  order: number,
  isComplete: boolean,
  totalTopics: number,
  options?: {
    whyItMatters?: string;
    hasProject?: boolean;
    detailedPercentage?: number;
  }
): FullSection => ({
  id,
  journey_id: 1,
  title: `Phase ${order}`,
  order,
  duration: `Week ${order}`,
  why_it_matters: options?.whyItMatters ?? '',
  learning_objectives: [],
  recommended_priorities: [],
  modules_count: options?.hasProject ? Math.max(0, totalTopics - 1) : totalTopics,
  projects_count: options?.hasProject ? 1 : 0,
  completed_modules_count: 0,
  completed_projects_count: 0,
  progress: {
    section_id: id,
    title: `Phase ${order}`,
    completed_topics: isComplete ? totalTopics : 0,
    total_topics: totalTopics,
    percentage: isComplete && totalTopics > 0 ? 100 : 0,
    detailed_percentage: options?.detailedPercentage,
    is_complete: isComplete,
  },
  items: options?.hasProject
    ? [
        {
          id: id * 100 + 1,
          section_id: id,
          title: `Capstone ${id}`,
          is_completed: isComplete,
          item_type: 'project',
          order: 1,
          description: 'Build production API',
          project_details: {
            description: 'API project',
            objectives: ['Auth'],
            deliverables: ['Dockerfile'],
            technologies: ['Python', 'FastAPI'],
          },
          progress: {
            topic_id: id * 100 + 1,
            title: `Capstone ${id}`,
            item_type: 'project',
            completed_items: isComplete ? 2 : 1,
            total_items: 2,
            percentage: isComplete ? 100 : 50,
            is_complete: isComplete,
            uses_child_items: true,
          },
          objectives: [],
          requirements: [
            {
              id: 1,
              topic_id: id * 100 + 1,
              description: 'JWT auth',
              requirement_type: 'requirement',
              is_completed: true,
              order: 1,
              created_at: '2026-12-15T00:00:00Z',
            },
            {
              id: 2,
              topic_id: id * 100 + 1,
              description: 'Dockerfile',
              requirement_type: 'deliverable',
              is_completed: isComplete,
              order: 2,
              created_at: '2026-12-15T00:00:00Z',
            },
          ],
          notes: [],
        },
      ]
    : [],
});

test('classifyPhaseStatuses marks completed, first active current, and remaining upcoming', () => {
  const sections = [
    makeSection(1, 1, true, 3),
    makeSection(2, 2, false, 2),
    makeSection(3, 3, false, 4),
  ];
  const statuses = classifyPhaseStatuses(sections);
  assert.deepEqual(statuses, {
    1: 'completed',
    2: 'current',
    3: 'upcoming',
  });
});

test('getTopicCompletionPercentage and getChecklistCompletionPercentage distinguish topic vs checklist metrics cleanly', () => {
  assert.equal(
    getTopicCompletionPercentage({ completed_topics: 27, total_topics: 45, percentage: 60 }),
    60
  );
  assert.equal(
    getChecklistCompletionPercentage({ completed_subitems: 17, total_subitems: 100 }),
    17
  );
  assert.equal(getChecklistCompletionPercentage({ total_subitems: 0 }), null);
  assert.equal(
    getEffectivePercentage({ percentage: 60, detailed_percentage: 17 }),
    60
  );
  assert.equal(getEffectivePercentage({ percentage: 50 }), 50);
  assert.equal(getEffectivePercentage(null), 0);
});

test('formatPhaseMixLabel formats modules/projects vs legacy topics', () => {
  assert.equal(formatPhaseMixLabel(3, 1, 4), '3 modules / 1 project');
  assert.equal(formatPhaseMixLabel(1, 2, 3), '1 module / 2 projects');
  assert.equal(formatPhaseMixLabel(0, 0, 5), '5 topics');
  assert.equal(formatPhaseMixLabel(0, 0, 0), 'Empty phase');
});

test('extractProjectHighlights and getPhaseSummaryText extract rich phase metadata', () => {
  const sec1 = makeSection(10, 1, false, 2, {
    whyItMatters: 'Builds core reliability patterns.',
    hasProject: true,
  });
  const highlights = extractProjectHighlights([sec1]);
  assert.equal(highlights.length, 1);
  assert.equal(highlights[0].title, 'Capstone 10');
  assert.equal(highlights[0].deliverablesCount, 1);
  assert.equal(highlights[0].requirementsCompleted, 1);
  assert.equal(highlights[0].requirementsTotal, 2);
  assert.deepEqual(highlights[0].technologies, ['Python', 'FastAPI']);
  assert.equal(getPhaseSummaryText(sec1), 'Builds core reliability patterns.');
});
