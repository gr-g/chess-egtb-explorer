import type { Setup } from 'chessops/setup';
import type { Color, Role } from 'chessops/types';
import { opposite, roleToChar } from 'chessops/util';
import type { Outcome, MoveInfo, QueryResponse } from './api.ts';

export type PresentedMove = {
  move: MoveInfo;
  badge: string;
  tooltip?: string;
  winner?: Color;
};

export type MoveGroup = { title: string; moves: PresentedMove[] };

export const dtcExplanation =
  'Depth to conversion (DTC) counts plies (half-moves) until checkmate, a capture, or a promotion. ' +
  'The winner minimizes the distance to a conversion that preserves the win, and the loser maximizes it. ' +
  'At equal distance, wins prefer checkmate, then capture, then promotion; losses reverse that preference. ' +
  'The fifty-move rule is ignored.';

const materialOrder: readonly Role[] = [
  'king',
  'queen',
  'rook',
  'bishop',
  'knight',
  'pawn',
];

export function materialKey(setup: Setup): string {
  return [setup.turn, opposite(setup.turn)]
    .map((color) =>
      materialOrder
        .map((role) =>
          roleToChar(role)
            .toUpperCase()
            .repeat(setup.board.pieces(color, role).size()),
        )
        .join(''),
    )
    .join('_');
}

const colorName: Record<Color, string> = { white: 'White', black: 'Black' };
const conversionLabels = {
  checkmate: { detail: 'checkmate', badge: 'Mate' },
  capture: { detail: 'a capture', badge: 'Capture' },
  promotion: { detail: 'a promotion', badge: 'Promotion' },
};

const plies = (distance: number): string =>
  `${distance} ${distance === 1 ? 'ply' : 'plies'}`;

export function presentOutcome(
  outcome: Outcome,
  turn: Color,
): { heading: string; detail?: string; winner?: Color; badge?: string } {
  if (outcome.checkmate) {
    const winner = opposite(turn);
    return {
      heading: 'Loss',
      badge: 'Checkmate',
      detail: `${colorName[winner]} wins.`,
      winner,
    };
  }
  if (outcome.category === 'draw') {
    if (outcome.stalemate)
      return {
        heading: 'Draw',
        badge: 'Stalemate',
        detail: `${colorName[opposite(turn)]} has stalemated ${turn}.`,
      };
    if (outcome.insufficient_material)
      return {
        heading: 'Draw',
        badge: 'Insufficient material',
        detail: 'Checkmate is impossible.',
      };
    return { heading: 'Draw', detail: 'Neither side can force a win.' };
  }

  const win = outcome.category === 'win';
  const heading = win ? 'Win' : 'Loss';
  const winner = win ? turn : opposite(turn);
  const prefix = `${colorName[winner]} can force`;
  if (outcome.dtc === null || outcome.dtc_type === null) {
    return { heading, detail: `${prefix} a win.`, winner };
  }

  const distance = Math.abs(outcome.dtc);
  const moves = win ? Math.ceil(distance / 2) : Math.floor(distance / 2);
  const count = moves ? ` (${moves} ${moves === 1 ? 'move' : 'moves'})` : '';
  const conversion = conversionLabels[outcome.dtc_type];
  const converter = distance % 2 === 1 ? turn : opposite(turn);
  let event = conversion.detail;
  let ending = '.';
  if (converter !== winner && outcome.dtc_type !== 'checkmate') {
    event =
      outcome.dtc_type === 'capture'
        ? 'a capture of its own piece'
        : `a promotion of a ${converter} pawn`;
    ending = ' to reach a winning position.';
  }
  return {
    heading,
    detail: `${prefix} ${event} in ${plies(distance)}${count}${ending}`,
    winner,
    badge: `${conversion.badge} in ${distance}`,
  };
}

function presentMove(move: MoveInfo, turn: Color): PresentedMove {
  if (move.category === 'draw') {
    const badge = move.stalemate
      ? 'Stalemate'
      : move.insufficient_material
        ? 'Insufficient material'
        : 'Draw';
    return { move, badge };
  }

  const winner = move.category === 'loss' ? turn : opposite(turn);
  if (move.checkmate) return { move, badge: 'Checkmate', winner };

  const next =
    move.dtc_type === null ? undefined : conversionLabels[move.dtc_type].badge;
  const distance = move.dtc === null ? undefined : Math.abs(move.dtc);
  if (move.conversion) {
    const badge = move.san.includes('x') ? 'Capture' : 'Promotion';
    if (next === undefined || distance === undefined)
      return { move, badge, winner };
    return {
      move,
      badge,
      winner,
      tooltip: `${badge}; then ${next.toLowerCase()} in ${plies(distance)}`,
    };
  }
  if (next === undefined || distance === undefined) {
    return { move, badge: move.category === 'loss' ? 'Win' : 'Loss', winner };
  }
  return {
    move,
    badge: `${next} in ${distance}`,
    tooltip: `${next} in ${plies(distance)} after this move`,
    winner,
  };
}

export function groupMoves(
  moves: readonly MoveInfo[],
  turn: Color,
): MoveGroup[] {
  const groups: Record<QueryResponse['category'], MoveGroup> = {
    win: { title: 'Winning moves', moves: [] },
    draw: { title: 'Drawing moves', moves: [] },
    loss: { title: 'Losing moves', moves: [] },
  };
  for (const move of moves) {
    // The API reports WDL for the opponent to move in the successor.
    const category =
      move.category === 'loss'
        ? 'win'
        : move.category === 'win'
          ? 'loss'
          : 'draw';
    groups[category].moves.push(presentMove(move, turn));
  }

  return [groups.win, groups.draw, groups.loss].filter(
    (group) => group.moves.length,
  );
}
