import type { Setup } from 'chessops/setup';
import { apiEndpoint } from './api.ts';
import { setupFen } from './line.ts';
import { materialKey } from './present.ts';
import { withFen } from './url.ts';

export type PositionLink = { label: string; href: string };

export function statsUrl(base: URL, selector: string): URL {
  const url = apiEndpoint(base, 'stats');
  url.searchParams.set('tables', selector);
  return url;
}

function statsLink(base: URL, selector: string): PositionLink {
  return { label: `stats ${selector}`, href: statsUrl(base, selector).href };
}

export function queryUrl(base: URL, fen: string): URL {
  return withFen(apiEndpoint(base, 'query'), fen);
}

export function positionLinks(
  base: URL,
  setup: Setup,
  valid: boolean,
  table?: string,
): {
  external: PositionLink[];
  query: PositionLink;
  stats: PositionLink[];
} {
  const fen = setupFen(setup);
  const query = {
    label: 'query',
    href: queryUrl(base, fen).href,
  };
  if (!valid) return { external: [], query, stats: [] };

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
  const stats = [];
  if (table) {
    stats.push(statsLink(base, table));
    const material = materialKey(setup);
    if (material !== table) stats.push(statsLink(base, material));
  }
  return { external, query, stats };
}
