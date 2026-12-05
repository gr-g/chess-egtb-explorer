import { Chess, IllegalSetup } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSan, makeSanAndPlay } from 'chessops/san';
import type { Setup } from 'chessops/setup';
import { isNormal, type NormalMove } from 'chessops/types';
import { moveEquals, parseUci } from 'chessops/util';

export interface Line {
  readonly root: Setup;
  readonly moves: readonly NormalMove[];
  readonly sans: readonly string[];
  readonly cursor: number;
}

export const newLine = (root: Setup): Line => ({
  root,
  moves: [],
  sans: [],
  cursor: 0,
});

export const seek = (line: Line, cursor: number): Line => ({
  ...line,
  cursor: Math.max(0, Math.min(cursor, line.moves.length)),
});

export const setupFen = (setup: Setup): string =>
  makeFen({ ...setup, halfmoves: 0, fullmoves: 1 });

export function currentSetup(line: Line): Setup {
  if (!line.cursor) return line.root;
  const position = Chess.fromSetup(line.root).unwrap();
  for (const move of line.moves.slice(0, line.cursor)) position.play(move);
  return { ...position.toSetup(), epSquare: position.epSquare };
}

const setupErrors: Record<string, string> = {
  [IllegalSetup.Empty]: 'The board is empty.',
  [IllegalSetup.Kings]: 'Each side needs exactly one king.',
  [IllegalSetup.OppositeCheck]: 'The side not to move is in check.',
  [IllegalSetup.PawnsOnBackrank]:
    'A pawn cannot be on the first or eighth rank.',
};

export function validateSetup(
  setup: Setup,
): { position: Chess } | { error: string } {
  return Chess.fromSetup(setup).unwrap(
    (position) =>
      position.epSquare === setup.epSquare
        ? { position }
        : { error: 'Invalid en passant square.' },
    (error) => ({
      error: setupErrors[error.message] ?? 'Unsupported position.',
    }),
  );
}

export function importLine(
  root: Setup,
  tokens: readonly string[],
): { line: Line } | { error: string } {
  const validated = validateSetup(root);
  if ('error' in validated) return { error: validated.error };
  const { position } = validated;
  const moves: NormalMove[] = [];
  const sans: string[] = [];
  for (const [i, token] of tokens.entries()) {
    const move = parseUci(token);
    const ply = i + 1;
    if (!move || !isNormal(move))
      return { error: `Move at ply ${ply} is not in UCI notation.` };
    if (!position.isLegal(move))
      return { error: `${token} is not legal at ply ${ply}.` };
    moves.push(move);
    sans.push(makeSanAndPlay(position, move));
  }
  return { line: { root, moves, sans, cursor: 0 } };
}

export function playMove(line: Line, move: NormalMove): Line {
  const next = line.moves[line.cursor];
  if (next && moveEquals(next, move)) return seek(line, line.cursor + 1);
  const validated = validateSetup(currentSetup(line));
  if (!('position' in validated) || !validated.position.isLegal(move))
    return line;
  return {
    root: line.root,
    moves: [...line.moves.slice(0, line.cursor), move],
    sans: [
      ...line.sans.slice(0, line.cursor),
      makeSan(validated.position, move),
    ],
    cursor: line.cursor + 1,
  };
}

export function moveLabel(line: Line, index: number): string {
  const ply = index + (line.root.turn === 'black' ? 1 : 0);
  const number = Math.floor(ply / 2) + 1;
  const prefix =
    ply % 2 === 0 ? `${number}. ` : index === 0 ? `${number}… ` : '';
  return prefix + line.sans[index];
}
