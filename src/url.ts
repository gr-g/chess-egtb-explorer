import { parseFen } from 'chessops/fen';
import type { Setup } from 'chessops/setup';
import { SquareSet } from 'chessops/squareSet';

export const defaultFen = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';
export const defaultSetup = (): Setup => parseFen(defaultFen).unwrap();

export const readFen = (url: URL): string | null =>
  url.searchParams.get('fen')?.replaceAll('_', ' ') ?? null;

export function withFen(url: URL, fen: string): URL {
  const next = new URL(url);
  next.searchParams.set('fen', fen.replaceAll(' ', '_'));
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
