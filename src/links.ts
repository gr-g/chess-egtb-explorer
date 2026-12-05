import type { Setup } from 'chessops/setup';
import { apiEndpoint } from './api.ts';
import { setupFen } from './line.ts';

import { withFen } from './url.ts';

export type PositionLink = { label: string; href: string };

export function statsUrl(base: URL, selector: string): URL {
  const url = apiEndpoint(base, 'stats');
  url.searchParams.set('tables', selector);
  return url;
}

export function queryUrl(base: URL, fen: string): URL {
  return withFen(apiEndpoint(base, 'query'), fen);
}

export function positionLinks(
  base: URL,
  setup: Setup,
  valid: boolean,
): { external: PositionLink[]; query: PositionLink } {
  const fen = setupFen(setup);
  const query = {
    label: 'Raw JSON',
    href: queryUrl(base, fen).href,
  };
  if (!valid) return { external: [], query };

  const compact = encodeURIComponent(fen.replaceAll(' ', '_')).replaceAll(
    '%2F',
    '/',
  );
  const external = [
    {
      label: 'Lichess',
      href: `https://lichess.org/analysis/standard/${compact}`,
    },
    {
      label: 'Syzygy',
      href: withFen(new URL('https://syzygy-tables.info/'), fen).href,
    },
    {
      label: 'op1',
      href: withFen(new URL('https://op1-tables.info/'), fen).href,
    },
    {
      label: 'ChessTB',
      href: `https://chesstb-explorer.hf.space/#fen=${compact}`,
    },
  ];
  return { external, query };
}
