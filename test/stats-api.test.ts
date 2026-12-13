import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiClient, ApiError, type StatsTotals } from '../src/api.ts';

const base = new URL('http://localhost:44348/dev/?unused=yes#anchor');
const selector = 'KQ_K+KR_K &';
const totals: StatsTotals = {
  bytes: 0,
  num_frames: 0,
  unique_positions: 0,
  win: 0,
  draw: 0,
  loss: 0,

  longest_dtc_win: [
    { epd: '8/8/8/8/8/2K5/6P1/7k w - -', ply: 0, table: 'KPb_K' },
    { epd: '8/8/8/8/8/2K5/P7/7k w - -', ply: 0 },
  ],
  longest_dtc_loss: [],
};
const complete = {
  selected_tables: 1,
  available_tables: 1,
  index_range: 0,
  totals,
  extra: true,
};
const incomplete = { ...complete, available_tables: 0, totals: null };

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));
const busy = () =>
  Response.json(
    { error: { code: 'server_busy', message: 'Server is busy' } },
    { status: 503 },
  );

function hasError(code: string, retry: boolean, message?: string) {
  return (error: unknown) =>
    error instanceof ApiError &&
    error.code === code &&
    error.retry === retry &&
    (message === undefined || error.message === message);
}

test('stats uses a plain GET and caches complete and null totals by exact selector', async () => {
  const calls: string[] = [];
  const client = new ApiClient(base, async (input, init) => {
    assert.equal(init?.method, 'GET');
    assert.equal(init?.headers, undefined);
    assert.equal(init?.redirect, 'error');
    const url = new URL(String(input));
    assert.equal(url.origin, base.origin);
    assert.equal(url.pathname, '/dev/stats');
    assert.equal(url.hash, '');
    const key = url.searchParams.get('tables')!;
    assert.deepEqual([...url.searchParams], [['tables', key]]);
    calls.push(key);
    return Response.json(key === selector ? complete : incomplete);
  });

  const other = `${selector} `;
  assert.deepEqual(await client.stats(selector), complete);
  assert.deepEqual(await client.stats(other), incomplete);
  assert.deepEqual(await client.stats(selector), complete);
  assert.deepEqual(await client.stats(other), incomplete);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(client.stats(other, { signal: controller.signal }), {
    name: 'AbortError',
  });
  assert.deepEqual(calls, [selector, other]);
});

test('malformed stats responses are rejected and never cached', async () => {
  const withTotals = (fields: Record<string, unknown>) => ({
    ...complete,
    totals: { ...totals, ...fields },
  });
  const malformed = [
    null,
    { ...complete, selected_tables: '1' },
    { ...complete, available_tables: -1 },
    { ...complete, index_range: 0.5 },
    { ...complete, totals: undefined },
    { ...complete, totals: [] },
    withTotals({ bytes: undefined }),
    withTotals({ num_frames: '0' }),
    withTotals({ unique_positions: -1 }),
    withTotals({ win: null }),
    withTotals({ draw: 0.5 }),
    withTotals({ loss: false }),

    withTotals({ longest_dtc_win: {} }),
    withTotals({ longest_dtc_win: [{ epd: 12, ply: 0 }] }),
    withTotals({ longest_dtc_loss: [{ epd: 'position', ply: -1 }] }),
    withTotals({ longest_dtc_loss: [{ epd: 'position' }] }),
    withTotals({ longest_dtc_win: [{ epd: 'position', ply: 1, table: 12 }] }),
    withTotals({ longest_dtc_loss: [{ epd: 'position', ply: 1, table: ' ' }] }),
  ];
  const responses = [
    new Response('not JSON'),
    ...malformed.map((body) => Response.json(body)),
    Response.json(complete),
  ];
  const client = new ApiClient(base, async () => {
    const response = responses.shift();
    assert.ok(response);
    return response;
  });

  for (let i = 0; i <= malformed.length; i++) {
    await assert.rejects(
      client.stats(selector),
      hasError('invalid_response', false),
    );
  }
  assert.deepEqual(await client.stats(selector), complete);
  assert.deepEqual(await client.stats(selector), complete);
  assert.equal(responses.length, 0);
});

test('stats retries server_busy and caches the successful result', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let calls = 0;
  let notifications = 0;
  const client = new ApiClient(base, async () =>
    ++calls <= 3 ? busy() : Response.json(incomplete),
  );
  const pending = client.stats(selector, { onBusy: () => notifications++ });
  await settle();
  for (const [i, delay] of [500, 1000, 2000].entries()) {
    assert.equal(notifications, i + 1);
    t.mock.timers.tick(delay - 1);
    await settle();
    assert.equal(calls, i + 1);
    t.mock.timers.tick(1);
    await settle();
    assert.equal(calls, i + 2);
  }
  assert.deepEqual(await pending, incomplete);
  assert.deepEqual(await client.stats(selector), incomplete);
  assert.equal(calls, 4);
});

test('stats preserves HTTP and network errors without caching them', async () => {
  let calls = 0;
  const client = new ApiClient(base, async () => {
    switch (++calls) {
      case 1:
        return Response.json(
          { error: { code: 'invalid_selector', message: 'Unknown table' } },
          { status: 400 },
        );
      case 2:
        throw new TypeError('fetch failed');
      default:
        return Response.json(complete);
    }
  });
  await assert.rejects(
    client.stats(selector),
    hasError('invalid_selector', false, 'Unknown table'),
  );
  await assert.rejects(client.stats(selector), hasError('network_error', true));
  assert.deepEqual(await client.stats(selector), complete);
  assert.equal(calls, 3);
});

test('stats forwards the signal and cancels busy backoff with the abort reason', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const controller = new AbortController();
  const reason = new Error('selector changed');
  let calls = 0;
  let notifications = 0;
  const client = new ApiClient(base, async (_input, init) => {
    assert.equal(init?.signal, controller.signal);
    calls++;
    return busy();
  });
  const rejected = assert.rejects(
    client.stats(selector, {
      signal: controller.signal,
      onBusy: () => notifications++,
    }),
    (error) => error === reason,
  );
  await settle();
  assert.equal(notifications, 1);
  controller.abort(reason);
  await rejected;
  t.mock.timers.tick(4000);
  assert.equal(calls, 1);
});
