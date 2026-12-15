import test from 'node:test';
import assert from 'node:assert/strict';
import { journeyService } from './journeys';
import { sectionService } from './sections';
import { topicService } from './topics';
import { noteService } from './notes';
import { objectiveService } from './objectives';
import { requirementService } from './requirements';

test('journeyService CRUD requests format URLs and bodies correctly', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  let capturedMethod = '';
  let capturedUrl = '';

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedMethod = init?.method || 'GET';
    if (capturedMethod === 'DELETE') {
      return new Response(null, { status: 204 });
    }
    return new Response(JSON.stringify([{ id: 1, title: 'Python Backend', description: 'FastAPI' }]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const journeys = await journeyService.listJourneys();
  assert.equal(journeys.length, 1);
  assert.equal(journeys[0].title, 'Python Backend');
  assert.ok(capturedUrl.includes('/journeys'));

  await journeyService.deleteJourney(1);
  assert.equal(capturedMethod, 'DELETE');
  assert.ok(capturedUrl.includes('/journeys/1'));
});

test('sectionService sends proper journey_id and title', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  let capturedBody = '';

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    capturedBody = String(init?.body);
    return new Response(JSON.stringify({ id: 10, journey_id: 1, title: 'Async Section' }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const section = await sectionService.createSection({ journey_id: 1, title: 'Async Section' });
  assert.equal(section.id, 10);
  assert.equal(section.title, 'Async Section');
  assert.ok(capturedBody.includes('Async Section'));
});

test('topicService handles status toggling and creation', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  let capturedUrl = '';

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    capturedUrl = String(input);
    return new Response(JSON.stringify({ id: 25, section_id: 10, title: 'Event Loop', is_completed: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const topic = await topicService.markCompleted(25);
  assert.equal(topic.is_completed, true);
  assert.ok(capturedUrl.includes('/topics/25/complete'));
});

test('noteService CRUD attaches notes to topics', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  let capturedUrl = '';

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    capturedUrl = String(input);
    return new Response(JSON.stringify([{ id: 100, topic_id: 25, content: 'Coroutine note' }]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const notes = await noteService.listNotes(25);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].content, 'Coroutine note');
  assert.ok(capturedUrl.includes('/topics/25/notes'));
});

test('journeyService.getFullJourney and sectionService.getFullSection hit enriched endpoints', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const urls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    urls.push(url);
    if (url.includes('/journeys/7/full')) {
      return new Response(
        JSON.stringify({
          id: 7,
          title: 'Backend Path',
          description: 'Full overview',
          goals: ['Master APIs'],
          expected_outcomes: [],
          estimated_duration: '6 weeks',
          weekly_study_schedule: '8h/week',
          target_skills: ['Python'],
          progress: {
            journey_id: 7,
            title: 'Backend Path',
            completed_topics: 0,
            total_topics: 1,
            percentage: 0,
            detailed_percentage: 50,
            is_complete: false,
            sections: [],
          },
          sections: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        id: 12,
        journey_id: 7,
        title: 'Phase 1',
        modules_count: 1,
        projects_count: 0,
        completed_modules_count: 0,
        completed_projects_count: 0,
        progress: {
          section_id: 12,
          title: 'Phase 1',
          completed_topics: 0,
          total_topics: 1,
          percentage: 0,
          is_complete: false,
        },
        items: [],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const fullJourney = await journeyService.getFullJourney(7);
  assert.equal(fullJourney.estimated_duration, '6 weeks');
  assert.equal(fullJourney.progress.detailed_percentage, 50);

  const fullSection = await sectionService.getFullSection(12);
  assert.equal(fullSection.modules_count, 1);
  assert.ok(urls[0].includes('/journeys/7/full'));
  assert.ok(urls[1].includes('/sections/12/full'));
});

test('objectiveService and requirementService format topic & toggle endpoints properly', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push(`${init?.method || 'GET'} ${String(input)}`);
    return new Response(
      JSON.stringify({
        id: 3,
        topic_id: 9,
        description: 'Checklist item',
        requirement_type: 'requirement',
        is_completed: true,
        order: 1,
        created_at: '2026-12-16T00:00:00Z',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const obj = await objectiveService.toggle(3);
  assert.equal(obj.is_completed, true);
  const req = await requirementService.createForTopic(9, {
    description: 'Docker image',
    requirement_type: 'deliverable',
  });
  assert.equal(req.id, 3);
  assert.ok(calls[0].includes('PATCH') && calls[0].includes('/objectives/3/toggle'));
  assert.ok(calls[1].includes('POST') && calls[1].includes('/topics/9/requirements'));
});
