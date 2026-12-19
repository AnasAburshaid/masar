import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getActiveNavDestination,
  getWorkspacePageTitle,
  isWorkspaceRoute,
} from './workspaceRoutes';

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

test('getActiveNavDestination maps every workspace route to exactly one sidebar destination', () => {
  assert.equal(getActiveNavDestination('/dashboard'), '/dashboard');
  assert.equal(getActiveNavDestination('/journeys'), '/journeys');
  assert.equal(getActiveNavDestination('/journeys/4/phases/9'), '/journeys');
  assert.equal(getActiveNavDestination('/topics/15'), '/journeys');
  assert.equal(getActiveNavDestination('/assessments'), '/assessments');
  assert.equal(getActiveNavDestination('/assessments/attempts/10'), '/assessments');
  assert.equal(getActiveNavDestination('/topics/9/assessment'), '/assessments');
  assert.equal(getActiveNavDestination('/revision'), '/revision');
  assert.equal(getActiveNavDestination('/chat'), '/chat');
  assert.equal(getActiveNavDestination('/profile'), '/profile');
});

test('getWorkspacePageTitle maps paths to clear header labels', () => {
  assert.equal(getWorkspacePageTitle('/dashboard'), 'Dashboard');
  assert.equal(getWorkspacePageTitle('/journeys/4'), 'Journeys');
  assert.equal(getWorkspacePageTitle('/assessments'), 'Assessments');
  assert.equal(getWorkspacePageTitle('/topics/9/assessment'), 'Assessments');
  assert.equal(getWorkspacePageTitle('/revision'), 'Revision Center');
  assert.equal(getWorkspacePageTitle('/chat'), 'AI Mentor');
  assert.equal(getWorkspacePageTitle('/profile'), 'Knowledge Profile');
  assert.equal(getWorkspacePageTitle('/topics/9'), 'Learning Topic');
});
