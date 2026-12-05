import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';
import { ApiError } from '../src/api.ts';
import type { ApiClient, StatsResponse } from '../src/api.ts';
import { Statistics, statisticsScope } from '../src/statistics.ts';
import { defaultSetup, readSetup } from '../src/url.ts';

const response: StatsResponse = {
  selected_tables: 4,
  available_tables: 2,
  index_range: 50,
  totals: null,
};

test('the default FEN selects records, and position scopes deduplicate the table selector', () => {
  assert.deepEqual(statisticsScope(defaultSetup(), 'K_K'), {
    kind: 'records',
    selectors: ['3', '4', '5', '6'],
  });
  const position = readSetup('8/8/8/8/8/2K5/6P1/7k b - - 0 1')!.setup;
  assert.equal(statisticsScope(position), undefined);
  assert.deepEqual(statisticsScope(position, 'K_KPb'), {
    kind: 'position',
    selectors: ['K_KPb', 'K_KP'],
  });
  const kings = { ...defaultSetup(), turn: 'black' as const };
  assert.deepEqual(statisticsScope(kings, 'K_K'), {
    kind: 'position',
    selectors: ['K_K'],
  });
});

function fixture() {
  type Options = NonNullable<Parameters<ApiClient['stats']>[1]>;
  const calls: (Options & { selector: string } & ReturnType<
      typeof Promise.withResolvers<StatsResponse>
    >)[] = [];
  const statistics = new Statistics(
    {
      stats(selector, options) {
        const call = {
          ...Promise.withResolvers<StatsResponse>(),
          ...options,
          selector,
        };
        calls.push(call);
        return call.promise;
      },
    },
    () => {},
  );
  return { statistics, calls };
}

test('stats load in order and selecting the active scope does not start another request', async () => {
  const { statistics, calls } = fixture();
  const scope = statisticsScope(defaultSetup())!;
  statistics.select();
  assert.equal(calls.length, 0);
  statistics.select(scope);
  statistics.select({ ...scope, selectors: [...scope.selectors] });
  assert.deepEqual(
    calls.map((call) => call.selector),
    ['3'],
  );
  calls[0].resolve(response);
  await setImmediate();
  assert.deepEqual(statistics.entry('3'), { kind: 'ready', response });
  assert.deepEqual(
    calls.map((call) => call.selector),
    ['3', '4'],
  );
  statistics.select();
  assert.equal(calls[1].signal?.aborted, true);
  calls[1].resolve(response);
  await setImmediate();
  assert.equal(statistics.entry('4'), undefined);
  assert.equal(calls.length, 2);
});

test('a stale response or busy notification cannot affect a different selection', async () => {
  const { statistics, calls } = fixture();
  statistics.select({ kind: 'position', selectors: ['KPb_K', 'KP_K'] });
  statistics.select({ kind: 'position', selectors: ['K_KPb', 'K_KP'] });
  calls[0].onBusy?.();
  calls[0].resolve(response);
  await setImmediate();
  assert.equal(statistics.entry('KPb_K'), undefined);
  assert.deepEqual(statistics.entry('K_KPb'), { kind: 'loading', busy: false });
  assert.deepEqual(
    calls.map((call) => call.selector),
    ['KPb_K', 'K_KPb'],
  );
  statistics.select();
  calls[1].resolve(response);
});

test('retry loads only the failed active selector', async () => {
  const { statistics, calls } = fixture();
  statistics.select({ kind: 'position', selectors: ['KPb_K', 'KP_K'] });
  calls[0].reject(new ApiError('server_busy', 'Busy', true));
  await setImmediate();
  calls[1].resolve(response);
  await setImmediate();
  assert.deepEqual(statistics.entry('KPb_K'), {
    kind: 'error',
    message: 'The tablebase server is busy.',
    retry: true,
  });
  statistics.retry('KPb_K');
  statistics.retry('KP_K');
  assert.deepEqual(
    calls.map((call) => call.selector),
    ['KPb_K', 'KP_K', 'KPb_K'],
  );
  calls[2].resolve(response);
  await setImmediate();
  assert.deepEqual(statistics.entry('KPb_K'), { kind: 'ready', response });
});
