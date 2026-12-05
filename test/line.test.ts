import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNormal } from 'chessops/types';
import { parseUci } from 'chessops/util';
import {
  currentSetup,
  importLine,
  moveLabel,
  newLine,
  playMove,
  seek,
  setupFen,
  validateSetup,
} from '../src/line.ts';
import { defaultFen, defaultSetup, readSetup } from '../src/url.ts';

function move(uci: string) {
  const parsed = parseUci(uci);
  assert.ok(parsed && isNormal(parsed), uci);
  return parsed;
}

const lineAt = (fen: string) => newLine(readSetup(fen)!.setup);
const fenAt = (line: ReturnType<typeof newLine>) =>
  setupFen(currentSetup(line));

test('replaying the same move preserves the continuation; a different move replaces it', () => {
  const beginning = newLine(defaultSetup());
  const one = playMove(beginning, move('e1e2'));
  const two = playMove(one, move('e8e7'));
  assert.deepEqual(two.sans, ['Ke2', 'Ke7']);
  assert.equal(fenAt(seek(two, 1)), fenAt(one));
  assert.equal(fenAt(seek(two, -10)), defaultFen);
  assert.equal(seek(two, 10).cursor, 2);

  const back = seek(two, 0);
  const replayed = playMove(back, move('e1e2'));
  assert.equal(replayed.cursor, 1);
  assert.equal(replayed.moves, two.moves);
  assert.equal(fenAt(seek(replayed, 2)), fenAt(two));

  const branch = playMove(back, move('e1d2'));
  assert.deepEqual(branch.sans, ['Kd2']);
  assert.equal(branch.moves.length, 1);
  assert.equal(playMove(branch, move('d2d3')), branch);
});

test('a line starting with Black numbers its SAN correctly', () => {
  const start = lineAt(defaultFen.replace(' w ', ' b '));
  const line = playMove(playMove(start, move('e8e7')), move('e1e2'));
  assert.equal(moveLabel(line, 0), '1… Ke7');
  assert.equal(moveLabel(line, 1), '2. Ke2');
});

test('en passant rights and capture survive line navigation', () => {
  const start = lineAt('4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1');
  const push = playMove(start, move('e2e4'));
  assert.equal(fenAt(push), '4k3/8/8/8/3pP3/8/8/4K3 b - e3 0 1');
  const capture = playMove(push, move('d4e3'));
  assert.equal(fenAt(capture), '4k3/8/8/8/8/4p3/8/4K3 w - - 0 1');
  assert.equal(fenAt(seek(capture, 1)), fenAt(push));
  assert.equal(capture.sans[1], 'dxe3');
});

test('a capture promotion requires a piece and records the selected underpromotion', () => {
  const root = lineAt('1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(playMove(root, move('a7b8')), root);
  const promoted = playMove(root, move('a7b8n'));
  assert.equal(fenAt(promoted), '1N2k3/8/8/8/8/8/8/4K3 b - - 0 1');
  assert.deepEqual(promoted.sans, ['axb8=N']);
  assert.equal(fenAt(seek(promoted, 0)), fenAt(root));
});

test('imports the full example line with SAN and the cursor at the starting position', () => {
  const root = readSetup('8/8/8/8/8/2K5/6P1/7k w - - 0 1')!.setup;
  const imported = importLine(root, ['g2g4', 'h1g2', 'g4g5']);
  assert.ok('line' in imported);
  assert.equal(imported.line.cursor, 0);
  assert.equal(currentSetup(imported.line), root);
  assert.deepEqual(imported.line.sans, ['g4', 'Kg2', 'g5']);
  assert.equal(
    fenAt(seek(imported.line, 3)),
    '8/8/8/6P1/8/2K5/6k1/8 b - - 0 1',
  );
  assert.equal(playMove(imported.line, move('g2g4')).moves.length, 3);
  assert.deepEqual(playMove(imported.line, move('g2g3')).sans, ['g3']);
});

test('shared lines validate en passant and underpromotion', () => {
  const ep = importLine(readSetup('4k3/8/8/8/3pP3/8/8/4K3 b - e3 0 1')!.setup, [
    'd4e3',
  ]);
  assert.ok('line' in ep);
  assert.deepEqual(ep.line.sans, ['dxe3']);
  assert.equal(fenAt(seek(ep.line, 1)), '4k3/8/8/8/8/4p3/8/4K3 w - - 0 1');
  const promotion = importLine(
    readSetup('1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1')!.setup,
    ['a7b8n'],
  );
  assert.ok('line' in promotion);
  assert.deepEqual(promotion.line.sans, ['axb8=N']);
});

test('a bad shared move rejects the whole line and reports its ply', () => {
  assert.deepEqual(importLine(defaultSetup(), ['e1e2', 'Ke7']), {
    error: 'Move at ply 2 is not in UCI notation.',
  });
  assert.deepEqual(importLine(defaultSetup(), ['e1e2', 'e2e3']), {
    error: 'e2e3 is not legal at ply 2.',
  });
  const illegal = readSetup('8/8/8/8/8/8/8/4K3 w - - 0 1')!.setup;
  assert.deepEqual(importLine(illegal, ['e1e2']), {
    error: 'Each side needs exactly one king.',
  });
});

test('invalid but parseable roots stay available for editing', () => {
  const root = lineAt('8/8/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(currentSetup(root), root.root);
  assert.deepEqual(validateSetup(root.root), {
    error: 'Each side needs exactly one king.',
  });
  assert.equal(playMove(root, move('e1e2')), root);
});
