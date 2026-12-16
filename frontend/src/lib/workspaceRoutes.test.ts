import test from 'node:test';
import assert from 'node:assert/strict';
import { getWorkspacePageTitle, isWorkspaceRoute } from './workspaceRoutes';

test('isWorkspaceRoute identifies all authenticated AppLayout routes including assessments, revision, and topics', () => {
  assert.equal(isWorkspaceRoute('/dashboard'), true);
  assert.equal(isWorkspaceRoute('/journeys/5'), true);
  assert.equal(isWorkspaceRoute('/assessments'), true);
  assert.equal(isWorkspaceRoute('/assessments/attempts/10'), true);
  assert.equal(isWorkspaceRoute('/revision'), true);
  assert.equal(isWorkspaceRoute('/topics/12/assessment'), true);
  assert.equal(isWorkspaceRoute('/profile'), true);
  assert.equal(isWorkspaceRoute('/chat'), true);

  assert.equal(isWorkspaceRoute('/'), false);
  assert.equal(isWorkspaceRoute('/login'), false);
  assert.equal(isWorkspaceRoute('/register'), false);
  assert.equal(isWorkspaceRoute(''), false);
});

test('getWorkspacePageTitle maps paths to clear header labels', () => {
  assert.equal(getWorkspacePageTitle('/dashboard'), 'Dashboard');
  assert.equal(getWorkspacePageTitle('/journeys/4'), 'Journeys');
  assert.equal(getWorkspacePageTitle('/assessments'), 'Assessments');
  assert.equal(getWorkspacePageTitle('/topics/9/assessment'), 'Assessments');
  assert.equal(getWorkspacePageTitle('/revision'), 'Revision Center');
  assert.equal(getWorkspacePageTitle('/chat'), 'AI Mentor');
  assert.equal(getWorkspacePageTitle('/profile'), 'Knowledge Profile');
});
