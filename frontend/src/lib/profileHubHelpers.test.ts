import test from 'node:test';
import assert from 'node:assert/strict';
import type { LearningProfile, ProfileItem } from '../types/profile';
import {
  computeProfileCompleteness,
  filterAndSortProfileItems,
  formatDateRangeLabel,
  formatProfileDisplayName,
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

  const sections = getVisibleHubSections(items, 'overview', 2);
  const ids = sections.map((s) => s.id);
  assert.deepEqual(ids, ['overview', 'skills', 'projects', 'languages', 'documents', 'activity']);

  const skillsSection = sections.find((s) => s.id === 'skills');
  assert.equal(skillsSection?.count, 1);

  const docsSection = sections.find((s) => s.id === 'documents');
  assert.equal(docsSection?.count, 2);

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

test('filterAndSortProfileItems searches organization/tools/highlights, filters, and sorts cleanly', () => {
  const items = [
    makeItem({
      id: 1,
      name: 'Backend Intern',
      category: 'experience',
      organization: 'Acme Corp',
      tools_used: ['Oracle SQL'],
      highlights: ['Optimized reporting queries'],
      is_current: false,
      created_at: '2026-12-01T10:00:00Z',
    }),
    makeItem({
      id: 2,
      name: 'Platform Engineer',
      category: 'experience',
      organization: 'Northstar Labs',
      tools_used: ['Go', 'Kubernetes'],
      is_current: true,
      created_at: '2026-12-02T10:00:00Z',
    }),
    makeItem({
      id: 3,
      name: 'Alpha Cert',
      category: 'education',
      organization: 'AWS',
      start_date: '2025-01',
      end_date: '2025-03',
    }),
  ];

  assert.deepEqual(
    filterAndSortProfileItems(items, { query: 'oracle' }).map((i) => i.name),
    ['Backend Intern']
  );
  assert.deepEqual(
    filterAndSortProfileItems(items, { query: 'Northstar', currentOnly: true }).map((i) => i.name),
    ['Platform Engineer']
  );
  assert.deepEqual(
    filterAndSortProfileItems(items, { sortBy: 'name_asc' }).map((i) => i.name),
    ['Alpha Cert', 'Backend Intern', 'Platform Engineer']
  );
  assert.deepEqual(
    filterAndSortProfileItems(items, { sortBy: 'current_first' }).map((i) => i.id),
    [2, 3, 1]
  );
  assert.equal(formatDateRangeLabel(items[2]), '2025-01 - 2025-03');

  const sections = getVisibleHubSections(items, 'overview', 1, 3);
  assert.ok(sections.some((s) => s.id === 'education' && s.count === 1));
  assert.ok(sections.some((s) => s.id === 'activity' && s.count === 3));
  assert.deepEqual(
    filterAndSortProfileItems(items, { timeline: 'historical', sortBy: 'name_asc' }).map(
      (i) => i.name
    ),
    ['Alpha Cert', 'Backend Intern']
  );
  assert.deepEqual(
    filterAndSortProfileItems(items, { timeline: 'current' }).map((i) => i.name),
    ['Platform Engineer']
  );
});

test('formatProfileDisplayName prefers explicit name and formats email local part cleanly', () => {
  assert.equal(formatProfileDisplayName('amjad@example.com', 'Amjad Dev'), 'Amjad Dev');
  assert.equal(formatProfileDisplayName('john.doe@example.com'), 'John Doe');
  assert.equal(formatProfileDisplayName('shellqa@masar.test'), 'Shellqa');
  assert.equal(formatProfileDisplayName(null, ''), 'Developer Profile');
});
