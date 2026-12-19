import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActionProposal } from '@/types/action';
import {
  extractAffectedTargets,
  formatProposalToolLabel,
  getProposalOutcomeSummary,
  parseJourneyPlan,
} from './proposalPresentation';

test('formatProposalToolLabel converts backend tool names into human labels', () => {
  assert.equal(formatProposalToolLabel('create_journey'), 'Create learning roadmap');
  assert.equal(formatProposalToolLabel('add_profile_item'), 'Add profile record');
  assert.equal(formatProposalToolLabel('custom_sync_task'), 'Custom Sync Task');
});

test('extractAffectedTargets summarizes affected entities without leaking raw schema IDs', () => {
  const targets = extractAffectedTargets([
    { tool: 'create_journey', parameters: { title: 'Backend Systems' } },
    { tool: 'add_profile_item', parameters: { name: 'PostgreSQL', category: 'technology' } },
  ]);
  assert.deepEqual(targets, ['Journey: Backend Systems', 'technology: PostgreSQL']);
});

test('getProposalOutcomeSummary distinguishes partial execution from complete success', () => {
  const partial: ActionProposal = {
    id: 1,
    conversation_id: 2,
    user_id: 3,
    title: 'Batch update',
    status: 'executed',
    has_destructive_actions: false,
    actions: [
      { tool: 'add_profile_item', parameters: { name: 'Go' } },
      { tool: 'add_profile_item', parameters: { name: 'Rust' } },
    ],
    results: [
      { action_index: 0, tool: 'add_profile_item', status: 'success' },
      { action_index: 1, tool: 'add_profile_item', status: 'failure', error: 'Duplicate' },
    ],
    created_at: '2026-12-20T00:00:00Z',
  };

  assert.deepEqual(getProposalOutcomeSummary(partial), {
    isPartial: true,
    succeededCount: 1,
    failedCount: 1,
  });
});

test('parseJourneyPlan extracts roadmap title, duration, phases, and topic count', () => {
  const plan = parseJourneyPlan(
    [
      {
        tool: 'create_journey',
        parameters: {
          title: 'Cloud Architecture',
          description: 'Master resilient distributed systems.',
          estimated_duration: '6 weeks',
          sections: [
            { title: 'Phase 1', topics: ['Load Balancing', 'Caching'] },
            { title: 'Phase 2', topics: ['Event Queues'] },
          ],
        },
      },
    ],
    { title: 'Cloud Architecture', status: 'pending', results: [] }
  );

  assert.ok(plan);
  assert.equal(plan.journeyTitle, 'Cloud Architecture');
  assert.equal(plan.duration, '6 weeks');
  assert.equal(plan.sections.length, 2);
  assert.equal(plan.totalTopics, 3);
});
