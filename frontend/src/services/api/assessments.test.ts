import test from 'node:test';
import assert from 'node:assert/strict';
import { assessmentService } from './assessments';

test('assessmentService handles generation, retrieval, attempt start, submit, and history', async (t) => {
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

    if (method === 'POST' && url.endsWith('/topics/5/assessments/generate')) {
      return new Response(
        JSON.stringify({
          id: 10,
          topic_id: 5,
          user_id: 1,
          title: 'B-Tree Indexes Quiz',
          total_questions: 1,
          questions: [
            {
              id: 101,
              order_index: 0,
              prompt: 'Why use B-trees for range queries?',
              options: ['Sorted leaves', 'Random hashes', 'No disk I/O', 'Full table locks'],
              tested_concept: 'Range Scans',
              difficulty: 'medium',
            },
          ],
          created_at: '2026-12-12T10:00:00Z',
          updated_at: '2026-12-12T10:00:00Z',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'GET' && url.endsWith('/topics/5/assessments')) {
      return new Response(JSON.stringify([{ id: 10, topic_id: 5, title: 'B-Tree Indexes Quiz' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (method === 'GET' && url.endsWith('/assessments/10')) {
      return new Response(JSON.stringify({ id: 10, topic_id: 5, title: 'B-Tree Indexes Quiz' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (method === 'POST' && url.endsWith('/assessments/10/attempts')) {
      return new Response(
        JSON.stringify({
          id: 77,
          assessment_id: 10,
          user_id: 1,
          score: 0,
          total_questions: 1,
          percentage: 0,
          passed: false,
          status: 'in_progress',
          created_at: '2026-12-12T10:01:00Z',
          submitted_at: null,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'POST' && url.endsWith('/assessments/attempts/77/submit')) {
      return new Response(
        JSON.stringify({
          id: 77,
          assessment_id: 10,
          user_id: 1,
          score: 1,
          total_questions: 1,
          percentage: 100,
          passed: true,
          status: 'completed',
          created_at: '2026-12-12T10:01:00Z',
          submitted_at: '2026-12-12T10:02:00Z',
          results: [
            {
              question_id: 101,
              order_index: 0,
              prompt: 'Why use B-trees for range queries?',
              options: ['Sorted leaves', 'Random hashes', 'No disk I/O', 'Full table locks'],
              tested_concept: 'Range Scans',
              difficulty: 'medium',
              selected_option_index: 0,
              correct_option_index: 0,
              is_correct: true,
              explanation: 'Leaf nodes maintain sorted keys.',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'GET' && url.endsWith('/assessments/10/attempts')) {
      return new Response(
        JSON.stringify([{ id: 77, assessment_id: 10, status: 'completed', score: 1 }]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'GET' && url.endsWith('/assessments/library')) {
      return new Response(
        JSON.stringify({
          assessments: [
            {
              id: 10,
              topic_id: 5,
              topic_title: 'B-Tree Indexes',
              section_id: 2,
              section_title: 'Storage Internals',
              journey_id: 1,
              journey_title: 'PostgreSQL Internals',
              user_id: 1,
              title: 'B-Tree Indexes Quiz',
              total_questions: 1,
              completed_attempts_count: 1,
              latest_attempt: null,
              created_at: '2026-12-12T10:00:00Z',
              updated_at: '2026-12-12T10:00:00Z',
            },
          ],
          recent_attempts: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'DELETE' && url.endsWith('/assessments/10')) {
      return new Response(null, { status: 204 });
    }

    return new Response(JSON.stringify({ detail: 'Not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;

  const generated = await assessmentService.generateAssessment(5, {
    question_count: 1,
    difficulty: 'medium',
  });
  assert.equal(generated.id, 10);
  assert.equal(generated.questions.length, 1);

  const byTopic = await assessmentService.listTopicAssessments(5);
  assert.equal(byTopic.length, 1);

  const fetched = await assessmentService.getAssessment(10);
  assert.equal(fetched.title, 'B-Tree Indexes Quiz');

  const started = await assessmentService.startAttempt(10);
  assert.equal(started.id, 77);
  assert.equal(started.status, 'in_progress');

  const submitted = await assessmentService.submitAttempt(77, {
    answers: [{ question_id: 101, selected_option_index: 0 }],
  });
  assert.equal(submitted.status, 'completed');
  assert.equal(submitted.score, 1);
  assert.equal(submitted.passed, true);

  const attempts = await assessmentService.listAttempts(10);
  assert.equal(attempts.length, 1);

  const library = await assessmentService.getLibraryOverview();
  assert.equal(library.assessments.length, 1);
  assert.equal(library.assessments[0].topic_title, 'B-Tree Indexes');

  await assessmentService.deleteAssessment(10);

  assert.match(requests[0].body ?? '', /"question_count":1/);
  assert.match(requests[4].body ?? '', /"selected_option_index":0/);
});
