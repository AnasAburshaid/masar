import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAdjacentPhases,
  selectActivePhaseItem,
  sortObjectives,
  splitProjectRequirements,
} from './phaseWorkspaceHelpers';
import { FullTopicItem, LearningObjective, ProjectRequirement } from '@/types/journey';

const makeItem = (id: number, isCompleted: boolean): FullTopicItem => ({
  id,
  section_id: 1,
  title: `Item ${id}`,
  is_completed: isCompleted,
  item_type: 'module',
  order: id,
  progress: {
    topic_id: id,
    title: `Item ${id}`,
    item_type: 'module',
    completed_items: isCompleted ? 1 : 0,
    total_items: 1,
    percentage: isCompleted ? 100 : 0,
    is_complete: isCompleted,
  },
  objectives: [],
  requirements: [],
  notes: [],
});

test('selectActivePhaseItem prefers requested ID, then first incomplete item', () => {
  const items = [makeItem(1, true), makeItem(2, false), makeItem(3, false)];
  assert.equal(selectActivePhaseItem(items, 3)?.id, 3);
  assert.equal(selectActivePhaseItem(items, 999)?.id, 2);
  assert.equal(selectActivePhaseItem(items, null)?.id, 2);
  assert.equal(selectActivePhaseItem([], null), null);
});

test('splitProjectRequirements partitions requirements and deliverables in order', () => {
  const raw: ProjectRequirement[] = [
    { id: 2, topic_id: 10, description: 'Dockerfile', requirement_type: 'deliverable', is_completed: false, order: 2, created_at: '2026-12-16' },
    { id: 1, topic_id: 10, description: 'JWT auth', requirement_type: 'requirement', is_completed: true, order: 1, created_at: '2026-12-16' },
    { id: 3, topic_id: 10, description: 'Unit tests', requirement_type: 'requirement', is_completed: false, order: 2, created_at: '2026-12-16' },
  ];
  const { requirements, deliverables } = splitProjectRequirements(raw);
  assert.deepEqual(requirements.map((r) => r.description), ['JWT auth', 'Unit tests']);
  assert.deepEqual(deliverables.map((d) => d.description), ['Dockerfile']);
});

test('sortObjectives sorts by order then id', () => {
  const objs: LearningObjective[] = [
    { id: 5, topic_id: 1, description: 'B', is_completed: false, order: 2, created_at: '2026-12-16' },
    { id: 2, topic_id: 1, description: 'A', is_completed: true, order: 1, created_at: '2026-12-16' },
  ];
  assert.deepEqual(sortObjectives(objs).map((o) => o.description), ['A', 'B']);
});

test('getAdjacentPhases computes previous and next phase pointers cleanly', () => {
  const sections = [
    { id: 10, title: 'Phase 1' },
    { id: 20, title: 'Phase 2' },
    { id: 30, title: 'Phase 3' },
  ];
  const mid = getAdjacentPhases(sections, 20);
  assert.equal(mid.currentIndex, 1);
  assert.equal(mid.previous?.id, 10);
  assert.equal(mid.next?.id, 30);

  const first = getAdjacentPhases(sections, 10);
  assert.equal(first.previous, null);
  assert.equal(first.next?.id, 20);
});
