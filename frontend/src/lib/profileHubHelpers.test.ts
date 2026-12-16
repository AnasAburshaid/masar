import test from 'node:test';
import assert from 'node:assert/strict';
import type { LearningProfile, ProfileItem } from '../types/profile';
import {
  computeProfileCompleteness,
  getItemsForHubSection,
  getRecentProfileActivity,
  getTopSkillsHighlight,
  getVisibleHubSections,
} from './profileHubHelpers';

function makeItem(overrides: Partial<ProfileItem> & { id: number; name: string }): ProfileItem {
  return {
    user_id: 1,
    category: 'skill',
    level: 'intermediate',
    is_confirmed: true,
    source_type: 'manual',
    created_at: '2026-12-01T10:00:00Z',
    updated_at: null,
    ...overrides,
  };
}

test('getVisibleHubSections hides empty categories unless explicitly active', () => {
  const items = [
    makeItem({ id: 1, name: 'Python', category: 'language' }),
    makeItem({ id: 2, name: 'FastAPI', category: 'technology' }),
    makeItem({ id: 3, name: 'Masar Platform', category: 'project' }),
  ];

  const sections = getVisibleHubSections(items, 'overview');
  const ids = sections.map((s) => s.id);
  assert.deepEqual(ids, ['overview', 'skills', 'projects', 'languages']);

  const skillsSection = sections.find((s) => s.id === 'skills');
  assert.equal(skillsSection?.count, 1);

  // If user is currently viewing an empty section, keep it visible in navigation
  const withActiveEmpty = getVisibleHubSections(items, 'goals');
  assert.ok(withActiveEmpty.some((s) => s.id === 'goals' && s.count === 0));
});

test('getItemsForHubSection groups skill and technology under skills section', () => {
  const items = [
    makeItem({ id: 1, name: 'System Design', category: 'skill' }),
    makeItem({ id: 2, name: 'Docker', category: 'technology' }),
    makeItem({ id: 3, name: 'Backend Intern', category: 'experience' }),
  ];

  assert.deepEqual(
    getItemsForHubSection(items, 'skills').map((i) => i.name),
    ['System Design', 'Docker']
  );
  assert.deepEqual(
    getItemsForHubSection(items, 'experience').map((i) => i.name),
    ['Backend Intern']
  );
});

test('getTopSkillsHighlight orders expert and advanced skills first', () => {
  const items = [
    makeItem({ id: 1, name: 'Docker', category: 'technology', level: 'beginner' }),
    makeItem({ id: 2, name: 'APIs', category: 'skill', level: 'expert' }),
    makeItem({ id: 3, name: 'Redis', category: 'technology', level: 'advanced' }),
  ];

  assert.deepEqual(
    getTopSkillsHighlight(items, 2).map((i) => i.name),
    ['APIs', 'Redis']
  );
});

test('getRecentProfileActivity sorts by updated_at fallback created_at descending', () => {
  const items = [
    makeItem({ id: 1, name: 'Oldest', created_at: '2026-12-01T10:00:00Z' }),
    makeItem({
      id: 2,
      name: 'Updated Latest',
      created_at: '2026-11-01T10:00:00Z',
      updated_at: '2026-12-10T10:00:00Z',
    }),
    makeItem({ id: 3, name: 'Created Second', created_at: '2026-12-05T10:00:00Z' }),
  ];

  assert.deepEqual(
    getRecentProfileActivity(items, 2).map((i) => i.name),
    ['Updated Latest', 'Created Second']
  );
});

test('computeProfileCompleteness computes score and actionable attention areas', () => {
  const partial: LearningProfile = {
    user_id: 1,
    bio: '',
    confirmed_items: [makeItem({ id: 1, name: 'Python', category: 'skill' })],
    inferred_items: [makeItem({ id: 2, name: 'PostgreSQL', category: 'technology', is_confirmed: false })],
    total_items: 2,
  };

  const summary = computeProfileCompleteness(partial);
  assert.equal(summary.score, 20);
  assert.equal(summary.completedChecks, 1);
  assert.equal(summary.totalChecks, 5);
  assert.equal(summary.attentionItems[0]?.actionType, 'review');
  assert.ok(summary.attentionItems.some((a) => a.actionType === 'bio'));
});
