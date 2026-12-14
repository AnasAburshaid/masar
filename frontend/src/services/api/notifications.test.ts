import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationService } from './notifications';

test('notificationService lists, counts, and marks notifications read', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';

    if (method === 'GET' && url.endsWith('/notifications?unread_only=true')) {
      return new Response(
        JSON.stringify([
          {
            id: 4,
            notification_type: 'revision_due',
            title: 'Revision due: MVCC',
            message: 'Ready for review.',
            schedule_id: 11,
            target_type: 'topic',
            target_id: 8,
            is_read: false,
            read_at: null,
            created_at: '2026-12-14T00:00:00Z',
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'GET' && url.endsWith('/notifications/unread-count')) {
      return new Response(JSON.stringify({ unread_count: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (method === 'PATCH' && url.endsWith('/notifications/4/read')) {
      return new Response(
        JSON.stringify({
          id: 4,
          notification_type: 'revision_due',
          title: 'Revision due: MVCC',
          message: 'Ready for review.',
          schedule_id: 11,
          target_type: 'topic',
          target_id: 8,
          is_read: true,
          read_at: '2026-12-14T00:05:00Z',
          created_at: '2026-12-14T00:00:00Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'POST' && url.endsWith('/notifications/read-all')) {
      return new Response(JSON.stringify({ marked_count: 2 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ detail: 'Not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;

  const list = await notificationService.listNotifications(true);
  assert.equal(list.length, 1);
  assert.equal(list[0].target_id, 8);

  const count = await notificationService.getUnreadCount();
  assert.equal(count.unread_count, 1);

  const marked = await notificationService.markRead(4);
  assert.equal(marked.is_read, true);

  const readAll = await notificationService.markAllRead();
  assert.equal(readAll.marked_count, 2);
});
