import test from 'node:test';
import assert from 'node:assert/strict';
import { revisionService } from './revision';

test('revisionService handles due list, flashcards, quiz, session completion, and history', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const requests: Array<{ url: string; method: string; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';
    const body = typeof init?.body === 'string' ? init.body : undefined;
    requests.push({ url, method, body });

    if (method === 'GET' && url.includes('/revision/due')) {
      return new Response(
        JSON.stringify([
          {
            schedule_id: 11,
            journey_id: 3,
            target_type: 'topic',
            target_id: 8,
            target_title: 'MVCC',
            section_title: 'Transactions',
            journey_title: 'Databases',
            state: 'new',
            is_due: true,
            repetitions: 0,
            lapses: 0,
            last_reviewed_at: null,
            has_flashcards: true,
            has_quiz: true,
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'POST' && url.endsWith('/revision/targets/topic/8/flashcards/generate')) {
      return new Response(
        JSON.stringify([
          {
            id: 21,
            schedule_id: 11,
            topic_id: 8,
            front: 'How does MVCC work?',
            back: 'Snapshot tuple versions prevent reader-writer blocks.',
            created_at: '2026-12-14T00:00:00Z',
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'POST' && url.endsWith('/revision/targets/topic/8/sessions')) {
      return new Response(
        JSON.stringify({
          id: 55,
          schedule_id: 11,
          target_type: 'topic',
          target_id: 8,
          status: 'in_progress',
          flashcard_ratings: {},
          assessment_attempt_id: null,
          final_outcome: null,
          score_percentage: null,
          started_at: '2026-12-14T00:01:00Z',
          completed_at: null,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'POST' && url.endsWith('/revision/sessions/55/flashcards/rate')) {
      return new Response(
        JSON.stringify({
          id: 55,
          schedule_id: 11,
          target_type: 'topic',
          target_id: 8,
          status: 'in_progress',
          flashcard_ratings: { '21': 'good' },
          assessment_attempt_id: null,
          final_outcome: null,
          score_percentage: null,
          started_at: '2026-12-14T00:01:00Z',
          completed_at: null,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'POST' && url.endsWith('/revision/sessions/55/complete')) {
      return new Response(
        JSON.stringify({
          session: {
            id: 55,
            schedule_id: 11,
            target_type: 'topic',
            target_id: 8,
            status: 'completed',
            flashcard_ratings: { '21': 'good' },
            assessment_attempt_id: null,
            final_outcome: 'good',
            score_percentage: 66.67,
            started_at: '2026-12-14T00:01:00Z',
            completed_at: '2026-12-14T00:03:00Z',
          },
          review: {
            id: 90,
            schedule_id: 11,
            outcome: 'good',
            previous_state: 'new',
            new_state: 'review',
            score_percentage: 66.67,
            assessment_attempt_id: null,
            reviewed_at: '2026-12-14T00:03:00Z',
          },
          schedule: {
            schedule_id: 11,
            journey_id: 3,
            target_type: 'topic',
            target_id: 8,
            target_title: '',
            section_title: null,
            journey_title: '',
            state: 'review',
            is_due: false,
            repetitions: 1,
            lapses: 0,
            last_reviewed_at: '2026-12-14T00:03:00Z',
            has_flashcards: false,
            has_quiz: true,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'GET' && url.endsWith('/revision/targets/topic/8/history')) {
      return new Response(
        JSON.stringify([
          {
            id: 90,
            schedule_id: 11,
            outcome: 'good',
            previous_state: 'new',
            new_state: 'review',
            score_percentage: 66.67,
            assessment_attempt_id: null,
            reviewed_at: '2026-12-14T00:03:00Z',
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ detail: 'Not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;

  const due = await revisionService.listDue(3);
  assert.equal(due.length, 1);
  assert.equal(due[0].target_title, 'MVCC');
  assert.equal('next_review_at' in (due[0] as unknown as Record<string, unknown>), false);

  const cards = await revisionService.generateFlashcards('topic', 8, { flashcard_count: 1 });
  assert.equal(cards.length, 1);

  const session = await revisionService.startSession('topic', 8);
  assert.equal(session.id, 55);

  const rated = await revisionService.submitFlashcardRatings(55, {
    ratings: [{ flashcard_id: 21, outcome: 'good' }],
  });
  assert.equal(rated.flashcard_ratings[21], 'good');

  const completed = await revisionService.completeSession(55);
  assert.equal(completed.session.status, 'completed');
  assert.equal(completed.schedule.repetitions, 1);

  const history = await revisionService.getHistory('topic', 8);
  assert.equal(history.length, 1);

  assert.match(requests[0].url, /\/revision\/due\?journey_id=3$/);
  assert.match(requests[3].body ?? '', /"outcome":"good"/);
});
