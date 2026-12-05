import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setupFen, validateSetup } from '../src/line.ts';
import { defaultFen, readFen, readSetup, withFen } from '../src/url.ts';

test('links use underscores and preserve the Pages path, other parameters and fragment', () => {
  const url = new URL(
    'https://gr-g.github.io/chess-egtb-explorer/?api=http://localhost:44348#board',
  );
  const shared = withFen(url, defaultFen);
  assert.equal(readFen(url), null);
  assert.equal(shared.pathname, '/chess-egtb-explorer/');
  assert.equal(shared.searchParams.get('api'), 'http://localhost:44348');
  assert.equal(shared.hash, '#board');
  assert.equal(shared.searchParams.get('fen'), defaultFen.replaceAll(' ', '_'));
  assert.equal(readFen(shared), defaultFen);
});

test('FEN loading normalizes counters and strips castling rights, not en passant', () => {
  const { setup, strippedCastling } = readSetup(
    '4k2r/8/8/8/3pP3/8/8/4K2R_b_Kk_e3_43_85',
  )!;
  assert.equal(strippedCastling, true);
  assert.equal(setupFen(setup), '4k2r/8/8/8/3pP3/8/8/4K2R b - e3 0 1');
  assert.ok('position' in validateSetup(setup));
});

test('invalid EP is preserved for editing; malformed and variant FENs are not loaded', () => {
  const ep = readSetup(defaultFen.replace(' - - ', ' - e6 '))!;
  assert.match(setupFen(ep.setup), / e6 /);
  assert.deepEqual(validateSetup(ep.setup), {
    error: 'Invalid en passant square.',
  });
  assert.equal(readSetup('bad FEN'), undefined);
  assert.equal(readSetup('4k3/8/8/8/8/8/8/4K3[P] w - - 0 1'), undefined);
});
