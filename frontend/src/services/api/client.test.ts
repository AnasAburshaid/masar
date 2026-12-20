import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClient } from './client';

test('ApiClient normalizes base URL correctly', () => {
  const client1 = new ApiClient('http://localhost:8000/');
  assert.ok(client1);

  const client2 = new ApiClient('http://localhost:8000');
  assert.ok(client2);
});

test('ApiClient formats query parameters properly in requests', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  let capturedUrl = '';
  let capturedHeaders: Headers | undefined;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedHeaders = init?.headers ? new Headers(init.headers) : undefined;
    return new Response(JSON.stringify({ status: 'ok' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const client = new ApiClient('http://localhost:8000');
  client.setTokenProvider(() => 'test-bearer-token');

  const result = await client.get<{ status: string }>('/health', {
    params: { env: 'testing', count: 5 },
  });

  assert.deepEqual(result, { status: 'ok' });
  assert.ok(capturedUrl.includes('/health?env=testing&count=5'));
  assert.equal(capturedHeaders?.get('Authorization'), 'Bearer test-bearer-token');
  assert.equal(capturedHeaders?.get('Accept'), 'application/json');
});

test('ApiClient maps 401 response to ApiError', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  globalThis.fetch = (async () => {
    return new Response(JSON.stringify({ detail: 'Invalid credentials.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const client = new ApiClient('http://localhost:8000');

  await assert.rejects(
    async () => {
      await client.post('/auth/login', { email: 'wrong@test.com', password: 'bad' });
    },
    (err: unknown) => {
      const isApiError = err instanceof Error && 'status' in err && (err as { status: number }).status === 401;
      return isApiError;
    }
  );
});

test('ApiClient passes FormData untouched in post without application/json Content-Type', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  let capturedBody: unknown = null;
  let capturedHeaders: Headers | undefined;

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    capturedBody = init?.body;
    capturedHeaders = init?.headers ? new Headers(init.headers) : undefined;
    return new Response(JSON.stringify({ id: 1 }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const client = new ApiClient('http://localhost:8000');
  const formData = new FormData();
  formData.append('test', 'value');

  const res = await client.post<{ id: number }>('/upload', formData);
  assert.equal(res.id, 1);
  assert.ok(capturedBody instanceof FormData);
  assert.equal(capturedHeaders?.has('Content-Type'), false);
});

test('ApiClient aborts and maps stalled requests to structured 504 ApiError', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) => {
    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        const abortErr = new Error('The operation was aborted.');
        abortErr.name = 'AbortError';
        reject(abortErr);
      });
    });
  }) as typeof fetch;

  const client = new ApiClient('http://localhost:8000');

  await assert.rejects(
    async () => {
      await client.post('/conversations/8/messages', { content: 'hello' }, { timeoutMs: 20 });
    },
    (err: unknown) =>
      err instanceof Error &&
      'status' in err &&
      (err as { status: number }).status === 504 &&
      err.message.toLowerCase().includes('timed out')
  );
});

test('ApiClient coalesces concurrent GET requests, caches within TTL, invalidates on mutation, and isolates per token', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  let fetchCalls = 0;
  let activeToken = 'token-user-a';

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    fetchCalls += 1;
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (method === 'POST') {
      return new Response(JSON.stringify({ id: 99 }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ call: fetchCalls, url, user: activeToken }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const client = new ApiClient('http://localhost:8000', 10_000);
  client.setTokenProvider(() => activeToken);

  // Concurrent GETs coalesce into 1 network request
  const [r1, r2] = await Promise.all([
    client.get<{ call: number; user: string }>('/journeys'),
    client.get<{ call: number; user: string }>('/journeys'),
  ]);
  assert.equal(fetchCalls, 1);
  assert.equal(r1.call, 1);
  assert.equal(r2.call, 1);

  // Cached hit avoids network call
  const r3 = await client.get<{ call: number; user: string }>('/journeys');
  assert.equal(fetchCalls, 1);
  assert.equal(r3.call, 1);

  // Token switch isolates cache
  activeToken = 'token-user-b';
  const rUserB = await client.get<{ call: number; user: string }>('/journeys');
  assert.equal(fetchCalls, 2);
  assert.equal(rUserB.user, 'token-user-b');

  // Mutation invalidates cached journeys entries
  await client.post('/journeys', { title: 'New' });
  const rAfterPost = await client.get<{ call: number; user: string }>('/journeys');
  assert.equal(fetchCalls, 4);
  assert.equal(rAfterPost.call, 4);

  // forceRefresh bypasses cache
  const rForced = await client.get<{ call: number }>('/journeys', { forceRefresh: true });
  assert.equal(fetchCalls, 5);
  assert.equal(rForced.call, 5);
});

