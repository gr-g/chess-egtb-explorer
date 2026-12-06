import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Color } from 'chessops/types';
import type { MoveInfo, Outcome } from '../src/api.ts';
import { dtcExplanation, groupMoves, presentOutcome } from '../src/present.ts';
import type { PresentedMove } from '../src/present.ts';

const draw: Outcome = {
  checkmate: false,
  stalemate: false,
  insufficient_material: false,
  dtc: null,
  dtc_type: null,
  category: 'draw',
  table: 'KPb_K',
};

function successor(overrides: Partial<MoveInfo>): MoveInfo {
  return { ...draw, uci: 'g2g4', san: 'g4', conversion: false, ...overrides };
}

const outcomeCases: {
  name: string;
  fields: Partial<Outcome>;
  turn: Color;
  expected: ReturnType<typeof presentOutcome>;
}[] = [
  {
    name: 'win rounds the winning side’s move count up',
    fields: { category: 'win', dtc: 9, dtc_type: 'promotion' },
    turn: 'white',
    expected: {
      heading: 'Win',
      detail: 'White can force a promotion in 9 plies (5 moves).',
      winner: 'white',
      badge: 'Promotion in 9',
    },
  },
  {
    name: 'win in one uses singular units and the side to move',
    fields: { category: 'win', dtc: 1, dtc_type: 'checkmate' },
    turn: 'black',
    expected: {
      heading: 'Win',
      detail: 'Black can force checkmate in 1 ply (1 move).',
      winner: 'black',
      badge: 'Mate in 1',
    },
  },
  {
    name: 'loss with a conversion by the winner keeps the shorter detail',
    fields: { category: 'loss', dtc: -4, dtc_type: 'capture' },
    turn: 'white',
    expected: {
      heading: 'Loss',
      detail: 'Black can force a capture in 4 plies (2 moves).',
      winner: 'black',
      badge: 'Capture in 4',
    },
  },
  {
    name: 'even win DTC identifies the captured piece as the winner’s own',
    fields: { category: 'win', dtc: 4, dtc_type: 'capture' },
    turn: 'white',
    expected: {
      heading: 'Win',
      detail:
        'White can force a capture of its own piece in 4 plies (2 moves) to reach a winning position.',
      winner: 'white',
      badge: 'Capture in 4',
    },
  },
  {
    name: 'even win DTC identifies the pawn as the loser’s',
    fields: { category: 'win', dtc: 4, dtc_type: 'promotion' },
    turn: 'white',
    expected: {
      heading: 'Win',
      detail:
        'White can force a promotion of a black pawn in 4 plies (2 moves) to reach a winning position.',
      winner: 'white',
      badge: 'Promotion in 4',
    },
  },
  {
    name: 'odd loss DTC counts only the winner’s moves before the loser converts',
    fields: { category: 'loss', dtc: -3, dtc_type: 'capture' },
    turn: 'white',
    expected: {
      heading: 'Loss',
      detail:
        'Black can force a capture of its own piece in 3 plies (1 move) to reach a winning position.',
      winner: 'black',
      badge: 'Capture in 3',
    },
  },
  {
    name: 'an immediate conversion by the loser omits the zero move count',
    fields: { category: 'loss', dtc: -1, dtc_type: 'promotion' },
    turn: 'white',
    expected: {
      heading: 'Loss',
      detail:
        'Black can force a promotion of a white pawn in 1 ply to reach a winning position.',
      winner: 'black',
      badge: 'Promotion in 1',
    },
  },
  {
    name: 'checkmate shows loss and checkmate badges with the winner color',
    fields: {
      category: 'loss',
      dtc: 0,
      dtc_type: 'checkmate',
      checkmate: true,
    },
    turn: 'black',
    expected: {
      heading: 'Loss',
      badge: 'Checkmate',
      detail: 'White wins.',
      winner: 'white',
    },
  },
  {
    name: 'stalemate',
    fields: { stalemate: true },
    turn: 'white',
    expected: {
      heading: 'Draw',
      badge: 'Stalemate',
      detail: 'Black has stalemated white.',
    },
  },
  {
    name: 'insufficient material',
    fields: { insufficient_material: true },
    turn: 'white',
    expected: {
      heading: 'Draw',
      badge: 'Insufficient material',
      detail: 'Checkmate is impossible.',
    },
  },
  {
    name: 'nonterminal draw',
    fields: {},
    turn: 'white',
    expected: { heading: 'Draw', detail: 'Neither side can force a win.' },
  },
];

for (const { name, fields, turn, expected } of outcomeCases) {
  test(`outcome: ${name}`, () => {
    assert.deepEqual(presentOutcome({ ...draw, ...fields }, turn), expected);
  });
}

const winning = { category: 'loss', dtc: -8, dtc_type: 'promotion' } as const;
const losing = { category: 'win', dtc: 5, dtc_type: 'capture' } as const;

const badgeCases: {
  group: string;
  fields: Partial<MoveInfo>;
  expected: Omit<PresentedMove, 'move'>;
}[] = [
  {
    group: 'Winning moves',
    fields: {
      ...winning,
      san: 'Qxh7#',
      checkmate: true,
      conversion: true,
      dtc: 0,
      dtc_type: 'checkmate',
    },
    expected: { badge: 'Checkmate', winner: 'white' },
  },
  {
    group: 'Winning moves',
    fields: {
      ...winning,
      san: 'axb8=Q+',
      conversion: true,
      dtc: -12,
      dtc_type: 'checkmate',
    },
    expected: {
      badge: 'Capture',
      tooltip: 'Capture; then mate in 12 plies',
      winner: 'white',
    },
  },
  {
    group: 'Winning moves',
    fields: {
      ...winning,
      san: 'a8=Q+',
      conversion: true,
      dtc: -2,
      dtc_type: 'capture',
    },
    expected: {
      badge: 'Promotion',
      tooltip: 'Promotion; then capture in 2 plies',
      winner: 'white',
    },
  },
  {
    group: 'Winning moves',
    fields: { ...winning, dtc_type: 'checkmate' },
    expected: {
      badge: 'Mate in 8',
      tooltip: 'Mate in 8 plies after this move',
      winner: 'white',
    },
  },
  {
    group: 'Winning moves',
    fields: { ...winning, dtc_type: 'capture' },
    expected: {
      badge: 'Capture in 8',
      tooltip: 'Capture in 8 plies after this move',
      winner: 'white',
    },
  },
  {
    group: 'Winning moves',
    fields: winning,
    expected: {
      badge: 'Promotion in 8',
      tooltip: 'Promotion in 8 plies after this move',
      winner: 'white',
    },
  },
  {
    group: 'Drawing moves',
    fields: { stalemate: true },
    expected: { badge: 'Stalemate' },
  },
  {
    group: 'Drawing moves',
    fields: { insufficient_material: true, conversion: true, san: 'Kxg4' },
    expected: { badge: 'Insufficient material' },
  },
  {
    group: 'Drawing moves',
    fields: { conversion: true, san: 'a8=Q' },
    expected: { badge: 'Draw' },
  },
  {
    group: 'Losing moves',
    fields: {
      ...losing,
      san: 'Kxg4',
      conversion: true,
      dtc: 1,
      dtc_type: 'checkmate',
    },
    expected: {
      badge: 'Capture',
      tooltip: 'Capture; then mate in 1 ply',
      winner: 'black',
    },
  },
  {
    group: 'Losing moves',
    fields: { ...losing, san: 'a8=N', conversion: true },
    expected: {
      badge: 'Promotion',
      tooltip: 'Promotion; then capture in 5 plies',
      winner: 'black',
    },
  },
  {
    group: 'Losing moves',
    fields: { ...losing, dtc: 1, dtc_type: 'checkmate' },
    expected: {
      badge: 'Mate in 1',
      tooltip: 'Mate in 1 ply after this move',
      winner: 'black',
    },
  },
  {
    group: 'Losing moves',
    fields: losing,
    expected: {
      badge: 'Capture in 5',
      tooltip: 'Capture in 5 plies after this move',
      winner: 'black',
    },
  },
  {
    group: 'Losing moves',
    fields: { ...losing, dtc_type: 'promotion' },
    expected: {
      badge: 'Promotion in 5',
      tooltip: 'Promotion in 5 plies after this move',
      winner: 'black',
    },
  },
];

for (const { group, fields, expected } of badgeCases) {
  test(`${group}: ${expected.badge}`, () => {
    const move = successor(fields);
    assert.deepEqual(groupMoves([move], 'white'), [
      { title: group, moves: [{ move, ...expected }] },
    ]);
  });
}

test('groups invert successor WDL, keep API order, and color badges for the actual winner', () => {
  const slowWin = successor({ ...winning, dtc: -10, san: 'g3', uci: 'g2g3' });
  const quickWin = successor(winning);
  const drawMove = successor({ san: 'Kb2', uci: 'c3b2' });
  const loss = successor({ ...losing, san: 'Kd2', uci: 'c3d2' });
  const input = Object.freeze([loss, slowWin, drawMove, quickWin]);

  const groups = groupMoves(input, 'black');
  assert.deepEqual(
    groups.map((group) => group.title),
    ['Winning moves', 'Drawing moves', 'Losing moves'],
  );
  assert.deepEqual(
    groups.map((group) => group.moves.map((entry) => entry.move)),
    [[slowWin, quickWin], [drawMove], [loss]],
  );
  assert.deepEqual(
    groups.map((group) => group.moves.map((entry) => entry.winner)),
    [['black', 'black'], [undefined], ['white']],
  );
  assert.strictEqual(groups[0].moves[0].move, slowWin);
  assert.equal(
    groups[0].moves[0].tooltip,
    'Promotion in 10 plies after this move',
  );
  assert.equal(
    groups[0].moves[1].tooltip,
    'Promotion in 8 plies after this move',
  );
  assert.equal(groups[1].moves[0].tooltip, undefined);
  assert.equal(
    groups[2].moves[0].tooltip,
    'Capture in 5 plies after this move',
  );
  assert.deepEqual(groupMoves([], 'black'), []);
});

test('DTC explanation describes the distance, tie preferences, and fifty-move rule', () => {
  assert.match(dtcExplanation, /counts plies/);
  assert.match(dtcExplanation, /winner minimizes.*loser maximizes/);
  assert.match(
    dtcExplanation,
    /prefer checkmate, then capture, then promotion; losses reverse/,
  );
  assert.match(dtcExplanation, /fifty-move rule is ignored/);
});
