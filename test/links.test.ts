import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseFen } from 'chessops/fen';
import { positionLinks } from '../src/links.ts';
import { materialKey } from '../src/present.ts';

const pawnFen = '4k3/8/8/8/3pP3/8/8/4K3 b - e3 0 1';
const compact = pawnFen.replaceAll(' ', '_');
const base = new URL('https://chess-egtb-production.up.railway.app');
const local = new URL('http://127.0.0.1:44348/ggegtb/');
const kings = parseFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1').unwrap();

test('all external sites receive the current FEN, including en passant', () => {
  const { external } = positionLinks(base, parseFen(pawnFen).unwrap(), true);
  assert.deepEqual(
    external.map((link) => link.label),
    ['Lichess', 'Syzygy', 'op1', 'ChessTB'],
  );
  assert.equal(
    external[0].href,
    `https://lichess.org/analysis/standard/${compact}`,
  );
  const syzygy = new URL(external[1].href);
  const op1 = new URL(external[2].href);
  assert.equal(syzygy.origin, 'https://syzygy-tables.info');
  assert.equal(op1.origin, 'https://op1-tables.info');
  for (const url of [syzygy, op1]) {
    assert.equal(url.pathname, '/');
    assert.equal(url.searchParams.get('fen'), compact);
  }
  const chesstb = new URL(external[3].href);
  assert.equal(chesstb.origin, 'https://chesstb-explorer.hf.space');
  assert.equal(new URLSearchParams(chesstb.hash.slice(1)).get('fen'), compact);
});

test('material keys sort pieces in KQRBNP order and start with the side to move', () => {
  const white = parseFen('4k3/p7/8/8/8/2NN4/1P6/RBBQK2R w - - 0 1').unwrap();
  assert.equal(materialKey(white), 'KQRRBBNNP_KP');
  assert.equal(materialKey({ ...white, turn: 'black' }), 'KP_KQRRBBNNP');
});

test('raw links share the configured API origin and path; table names stay canonical', () => {
  const setup = parseFen('8/8/8/8/8/2K5/6P1/7k b - - 0 1').unwrap();
  const { query, stats } = positionLinks(local, setup, true, 'K_KPb');
  const queryUrl = new URL(query.href);
  assert.equal(queryUrl.origin, local.origin);
  assert.equal(queryUrl.pathname, '/ggegtb/query');
  assert.equal(
    queryUrl.searchParams.get('fen'),
    '8/8/8/8/8/2K5/6P1/7k_b_-_-_0_1',
  );
  assert.deepEqual(
    stats.map(({ label, href }) => [label, href]),
    [
      ['stats K_KPb', 'http://127.0.0.1:44348/ggegtb/stats?tables=K_KPb'],
      ['stats K_KP', 'http://127.0.0.1:44348/ggegtb/stats?tables=K_KP'],
    ],
  );
});

test('pawnless material and table selectors use a single link; no table means no stats yet', () => {
  assert.deepEqual(
    positionLinks(base, kings, true, 'K_K').stats.map((link) => link.label),
    ['stats K_K'],
  );
  assert.deepEqual(positionLinks(base, kings, true).stats, []);
});

test('invalid positions retain only their raw query link', () => {
  const { query, stats, external } = positionLinks(base, kings, false, 'K_K');
  assert.equal(
    new URL(query.href).searchParams.get('fen'),
    '4k3/8/8/8/8/8/8/4K3_w_-_-_0_1',
  );
  assert.deepEqual(external, []);
  assert.deepEqual(stats, []);
});
