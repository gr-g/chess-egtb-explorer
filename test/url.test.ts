import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  importLine,
  newLine,
  seek,
  setupFen,
  validateSetup,
} from '../src/line.ts';
import {
  defaultFen,
  defaultSetup,
  readFen,
  readMoves,
  readSetup,
  withFen,
  withLine,
} from '../src/url.ts';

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

test('shared line URLs contain the root and full UCI continuation regardless of cursor', () => {
  const url = new URL(
    'https://gr-g.github.io/chess-egtb-explorer/?api=http://localhost:44348#board',
  );
  const imported = importLine(defaultSetup(), ['e1e2', 'e8e7']);
  assert.ok('line' in imported);
  const shared = withLine(url, seek(imported.line, 1));
  assert.equal(readFen(shared), defaultFen);
  assert.deepEqual(readMoves(shared), ['e1e2', 'e8e7']);
  assert.equal(shared.searchParams.get('moves'), 'e1e2_e8e7');
  assert.equal(shared.pathname, url.pathname);
  assert.equal(shared.searchParams.get('api'), url.searchParams.get('api'));
  assert.equal(shared.hash, url.hash);
  assert.equal(withLine(shared, seek(imported.line, 2)).href, shared.href);
  assert.deepEqual(readMoves(url), []);
});

test('replacing a shared line with a single position removes its old moves', () => {
  const shared = new URL(
    'https://gr-g.github.io/chess-egtb-explorer/?moves=e1e2_e8e7',
  );
  assert.equal(withFen(shared, defaultFen).searchParams.has('moves'), false);
  assert.deepEqual(readMoves(withLine(shared, newLine(defaultSetup()))), []);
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
