import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError } from '../src/api.ts';
import type { ApiClient, QueryResponse } from '../src/api.ts';
import { Probe } from '../src/probe.ts';
import type { ProbeTarget } from '../src/probe.ts';

const first: ProbeTarget = {
  fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1',
  turn: 'white',
  pieceCount: 2,
};
const second: ProbeTarget = {
  fen: '4k3/8/8/8/8/8/4K3/8 b - - 0 1',
  turn: 'black',
  pieceCount: 2,
};
const draw: QueryResponse = {
  category: 'draw',
  checkmate: false,
  stalemate: false,
  insufficient_material: true,
  dtc: null,
  dtc_type: null,
  table: 'K_K',
  moves: [],
};

function setup() {
  const calls: ({ fen: string } & ReturnType<
    typeof Promise.withResolvers<QueryResponse>
  > &
    NonNullable<Parameters<ApiClient['query']>[1]>)[] = [];
  const probe = new Probe(
    {
      query(fen, options) {
        const call = {
          fen,
          ...Promise.withResolvers<QueryResponse>(),
          ...options,
        };
        calls.push(call);
        return call.promise;
      },
    },
    () => {},
  );
  return { probe, calls };
}

test('a previous request cannot replace the current result or report a stale retry', async () => {
  const { probe, calls } = setup();
  probe.update(first);
  probe.update(second);
  assert.equal(calls[0].signal?.aborted, true);
  calls[0].onBusy?.();
  assert.deepEqual(probe.state, {
    kind: 'pending',
    previous: undefined,
    busy: false,
    dimmed: false,
  });
  calls[1].resolve(draw);
  await calls[1].promise;
  const current = probe.state;
  assert.equal(current.kind, 'ready');
  if (current.kind === 'ready') assert.equal(current.result.fen, second.fen);
  calls[0].resolve(draw);
  await calls[0].promise;
  assert.equal(probe.state, current);
});

test('a pending probe retains the previous result and dims it only after 150 ms', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { probe, calls } = setup();
  probe.update(first);
  calls[0].resolve(draw);
  await calls[0].promise;
  const ready = probe.state;
  assert.equal(ready.kind, 'ready');
  probe.update(second);
  assert.deepEqual(probe.state, {
    kind: 'pending',
    previous: 'result' in ready ? ready.result : undefined,
    busy: false,
    dimmed: false,
  });
  t.mock.timers.tick(149);
  assert.equal('dimmed' in probe.state && probe.state.dimmed, false);
  t.mock.timers.tick(1);
  assert.equal('dimmed' in probe.state && probe.state.dimmed, true);
  probe.skip('invalid', 'Invalid position');
  assert.equal(calls[1].signal?.aborted, true);
  calls[1].reject(new ApiError('server_busy', 'Server is busy', true));
  await assert.rejects(calls[1].promise);
  assert.deepEqual(probe.state, {
    kind: 'skipped',
    reason: 'invalid',
    message: 'Invalid position',
  });
});

test('Retry starts a new request for the failed FEN and refuses non-retryable failures', async () => {
  const { probe, calls } = setup();
  probe.update(first);
  calls[0].reject(new ApiError('network_error', 'Network error', true));
  await assert.rejects(calls[0].promise);
  assert.deepEqual(probe.state, {
    kind: 'error',
    code: 'network_error',
    message: 'Could not load tablebase data.',
    retry: true,
  });
  probe.retry();
  assert.equal(calls[1].fen, first.fen);
  calls[1].reject(new ApiError('table_unavailable', 'No table', false));
  await assert.rejects(calls[1].promise);
  assert.deepEqual(probe.state, {
    kind: 'error',
    code: 'table_unavailable',
    message: 'Required tablebase data is unavailable.',
    retry: false,
  });
  probe.retry();
  assert.equal(calls.length, 2);
});
