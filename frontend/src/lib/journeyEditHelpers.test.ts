import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeReorderUpdates,
  getDestructiveConfirmMessage,
  parseCommaList,
  parseLinesToList,
} from './journeyEditHelpers';

test('parseLinesToList and parseCommaList trim and deduplicate case-insensitively', () => {
  assert.deepEqual(
    parseLinesToList('  Learn SQL  \n\nlearn sql\nBuild APIs  '),
    ['Learn SQL', 'Build APIs']
  );
  assert.deepEqual(
    parseCommaList(' Python, FastAPI , python , Docker '),
    ['Python', 'FastAPI', 'Docker']
  );
});

test('computeReorderUpdates swaps adjacent items and returns minimal 1-based updates', () => {
  const items = [
    { id: 10, order: 1 },
    { id: 20, order: 2 },
    { id: 30, order: 3 },
  ];

  // Move item 20 up -> order becomes [20 (1), 10 (2), 30 (3)]
  assert.deepEqual(computeReorderUpdates(items, 1, 'up'), [
    { id: 20, order: 1 },
    { id: 10, order: 2 },
  ]);

  // Move item 20 down -> order becomes [10 (1), 30 (2), 20 (3)]
  assert.deepEqual(computeReorderUpdates(items, 1, 'down'), [
    { id: 30, order: 2 },
    { id: 20, order: 3 },
  ]);

  // Out-of-bounds moves produce empty updates
  assert.deepEqual(computeReorderUpdates(items, 0, 'up'), []);
  assert.deepEqual(computeReorderUpdates(items, 2, 'down'), []);
});

test('getDestructiveConfirmMessage warns explicitly when completed progress is affected', () => {
  const withProgress = getDestructiveConfirmMessage('phase', 'Phase 1', 3, 'completed modules');
  assert.ok(withProgress.includes('3 completed modules'));
  assert.ok(withProgress.includes('recalculate overall progress'));

  const empty = getDestructiveConfirmMessage('phase', 'Phase 2', 0);
  assert.ok(!empty.includes('recalculate overall progress'));
});
