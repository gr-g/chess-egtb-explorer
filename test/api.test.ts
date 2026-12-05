import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ApiClient,
  ApiError,
  resolveApiBase,
  type QueryResponse,
} from '../src/api.ts';

const base = new URL('http://localhost:44348');
const production = 'https://chess-egtb-production.up.railway.app/';
const fen = '8/8/8/8/8/2K5/6P1/7k w - -';
const result: QueryResponse = {
  checkmate: false,
  stalemate: false,
  insufficient_material: false,
  dtc: 9,
  dtc_type: 'promotion',
  category: 'win',
  table: 'KPb_K',
  moves: [
    {
      uci: 'g2g3',
      san: 'g3',
      conversion: false,
      checkmate: false,
      stalemate: false,
      insufficient_material: false,
      dtc: -8,
      dtc_type: 'promotion',
      category: 'loss',
      table: 'K_KPb',
    },
  ],
};

function apiFailure(status: number, code: string, message = code): Response {
  return Response.json({ error: { code, message } }, { status });
}

// Let fetch and JSON parsing settle without advancing the mocked retry timers.
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

function hasError(code: string, retry: boolean, message?: string) {
  return (error: unknown) =>
    error instanceof ApiError &&
    error.code === code &&
    error.retry === retry &&
    (message === undefined || error.message === message);
}

function resolveOverride(override: string): string {
  const page = new URL('https://gr-g.github.io/chess-egtb-explorer/');
  page.searchParams.set('api', override);
  return resolveApiBase(page).href;
}

test('API base defaults to production and only accepts HTTP(S) loopback overrides', () => {
  assert.equal(
    resolveApiBase(new URL('https://example.com/')).href,
    production,
  );
  assert.equal(
    resolveOverride('http://localhost:44348/dev?unused=yes#anchor'),
    `${base.href}dev`,
  );
  assert.equal(
    resolveOverride('https://127.2.3.4:44348'),
    'https://127.2.3.4:44348/',
  );
  assert.equal(resolveOverride('http://[::1]:44348'), 'http://[::1]:44348/');

  for (const override of [
    '',
    '//localhost:44348',
    'http:///localhost:44348',
    'http://localhost:bad-port',
    'ftp://localhost:44348',
    'https://example.com',
    'http://192.168.0.1:44348',
    'http://0.0.0.0:44348',
    'http://localhost.example.com:44348',
    'http://127.0.0.1.example.com:44348',
    'http://localhost@evil.example:44348',
    'http://user:password@localhost:44348',
  ]) {
    assert.equal(resolveOverride(override), production, override);
  }
});

test('queries use a plain GET and cache by the first four FEN fields', async () => {
  const calls: string[] = [];
  const client = new ApiClient(
    new URL('/dev?unused=yes#anchor', base),
    async (input, init) => {
      assert.equal(init?.method, 'GET');
      assert.equal(init?.headers, undefined);
      assert.equal(init?.redirect, 'error');
      const url = new URL(String(input));
      assert.equal(url.pathname, '/dev/query');
      assert.equal(url.hash, '');
      assert.equal(url.searchParams.size, 1);
      calls.push(url.searchParams.get('fen')!);
      return Response.json(result);
    },
  );

  assert.deepEqual(
    await client.query(`  ${fen.replaceAll(' ', '  ')} 0 1 `),
    result,
  );
  assert.deepEqual(await client.query(`${fen} 22 55`), result);
  const other = fen.replace(' - -', ' - e3');
  await client.query(other);
  assert.deepEqual(calls, [fen, other]);
});

test('the 500-entry cache evicts the least recently used query', async () => {
  const calls = new Map<string, number>();
  const client = new ApiClient(base, async (input) => {
    const key = new URL(String(input)).searchParams.get('fen')!;
    calls.set(key, (calls.get(key) ?? 0) + 1);
    return Response.json(result);
  });
  const key = (i: number) => `${i} w - -`;

  for (let i = 0; i < 500; i++) await client.query(key(i));
  await client.query(key(0));
  await client.query(key(500));
  await client.query(key(0));
  await client.query(key(1));
  assert.equal(calls.get(key(0)), 1);
  assert.equal(calls.get(key(1)), 2);
});

test('malformed successes, including a missing root or move table, are not cached', async () => {
  const { table: _rootTable, ...noRootTable } = result;
  const { table: _moveTable, ...noMoveTable } = result.moves[0];
  const responses = [
    new Response('not JSON'),
    Response.json(noRootTable),
    Response.json({ ...result, moves: [noMoveTable] }),
    Response.json({ ...result, moves: null }),
    Response.json({ ...result, category: 'unknown' }),
    Response.json(result),
  ];
  const client = new ApiClient(base, async () => {
    const response = responses.shift();
    assert.ok(response);
    return response;
  });

  for (let i = 0; i < 5; i++) {
    await assert.rejects(
      client.query(fen),
      hasError('invalid_response', false),
    );
  }
  assert.deepEqual(await client.query(fen), result);
  assert.deepEqual(await client.query(fen), result);
  assert.equal(responses.length, 0);
});

test('server errors preserve their envelope; network and other 5xx failures offer manual retry', async () => {
  let calls = 0;
  const client = new ApiClient(base, async () => {
    switch (++calls) {
      case 1:
        return apiFailure(422, 'unsupported_position', 'Too many pieces');
      case 2:
        return apiFailure(503, 'storage_unavailable');
      case 3:
        return apiFailure(500, 'server_busy');
      case 4:
        return new Response('Bad gateway', { status: 502 });
      case 5:
        throw new TypeError('fetch failed');
      default:
        return Response.json(result);
    }
  });
  const query = () =>
    client.query(fen, {
      onBusy: () => assert.fail('unexpected automatic retry'),
    });
  await assert.rejects(
    query(),
    hasError('unsupported_position', false, 'Too many pieces'),
  );
  await assert.rejects(query(), hasError('storage_unavailable', true));
  await assert.rejects(query(), hasError('server_busy', true));
  await assert.rejects(query(), hasError('http_error', true));
  await assert.rejects(query(), hasError('network_error', true));
  assert.deepEqual(await query(), result);
  assert.equal(calls, 6);
});

test('503 server_busy retries after 500, 1000, and 2000 ms, then offers manual retry', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let calls = 0;
  let busy = 0;
  const client = new ApiClient(base, async () => {
    calls++;
    return apiFailure(503, 'server_busy', 'Server is busy');
  });
  const rejected = assert.rejects(
    client.query(fen, { onBusy: () => busy++ }),
    hasError('server_busy', true, 'Server is busy'),
  );
  await settle();
  for (const [i, delay] of [500, 1000, 2000].entries()) {
    assert.equal(busy, i + 1);
    t.mock.timers.tick(delay - 1);
    await settle();
    assert.equal(calls, i + 1);
    t.mock.timers.tick(1);
    await settle();
    assert.equal(calls, i + 2);
  }
  await rejected;
  assert.equal(busy, 3);
});

test('a successful busy retry is cached', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let calls = 0;
  const client = new ApiClient(base, async () =>
    ++calls === 1 ? apiFailure(503, 'server_busy') : Response.json(result),
  );
  const pending = client.query(fen);
  await settle();
  t.mock.timers.tick(500);
  assert.deepEqual(await pending, result);
  assert.deepEqual(await client.query(fen), result);
  assert.equal(calls, 2);
});

test('abort cancels a busy backoff and pre-aborted queries do not fetch', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const controller = new AbortController();
  let calls = 0;
  const client = new ApiClient(base, async () => {
    calls++;
    return apiFailure(503, 'server_busy');
  });
  const rejected = assert.rejects(
    client.query(fen, { signal: controller.signal }),
    {
      name: 'AbortError',
    },
  );
  await settle();
  assert.equal(calls, 1);
  controller.abort();
  await rejected;
  t.mock.timers.tick(4000);
  await assert.rejects(client.query(fen, { signal: controller.signal }), {
    name: 'AbortError',
  });
  assert.equal(calls, 1);
});

test('abort is forwarded to fetch and preserves the reason rather than mapping it to an ApiError', async () => {
  const controller = new AbortController();
  const reason = new Error('position changed');
  const client = new ApiClient(base, (_input, init) => {
    assert.equal(init?.signal, controller.signal);
    return new Promise((_resolve, reject) => {
      controller.signal.addEventListener(
        'abort',
        () => reject(controller.signal.reason),
        { once: true },
      );
    });
  });
  const pending = client.query(fen, { signal: controller.signal });
  controller.abort(reason);
  await assert.rejects(pending, (error) => error === reason);
});
