import { parseFen } from 'chessops/fen';
import type { Setup } from 'chessops/setup';
import { SquareSet } from 'chessops/squareSet';
import { makeUci } from 'chessops/util';
import { setupFen, type Line } from './line.ts';

export const defaultFen = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';
export const defaultSetup = (): Setup => parseFen(defaultFen).unwrap();

export const readFen = (url: URL): string | null =>
  url.searchParams.get('fen')?.replaceAll('_', ' ') ?? null;

export function readMoves(url: URL): string[] {
  const moves = url.searchParams.get('moves');
  return moves ? moves.split('_') : [];
}

export function withFen(url: URL, fen: string): URL {
  const next = new URL(url);
  next.searchParams.set('fen', fen.replaceAll(' ', '_'));
  next.searchParams.delete('moves');
  return next;
}

export function withLine(url: URL, line: Line): URL {
  const next = withFen(url, setupFen(line.root));
  if (line.moves.length)
    next.searchParams.set('moves', line.moves.map(makeUci).join('_'));
  return next;
}

export function readSetup(
  fen: string,
): { setup: Setup; strippedCastling: boolean } | undefined {
  const result = parseFen(fen.trim());
  if (result.isErr) return;
  const parsed = result.value;
  if (
    parsed.pockets ||
    parsed.remainingChecks ||
    parsed.board.promoted.nonEmpty()
  )
    return;
  return {
    setup: {
      ...parsed,
      castlingRights: SquareSet.empty(),
      halfmoves: 0,
      fullmoves: 1,
    },
    strippedCastling: parsed.castlingRights.nonEmpty(),
  };
}
