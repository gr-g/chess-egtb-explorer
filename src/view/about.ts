import { h } from 'snabbdom';
import type { VNode } from 'snabbdom';
import { dtcExplanation } from '../present.ts';

export function aboutView(sourceHref: string, queryHref: string): VNode {
  return h('section.about-content', [
    h('h2', 'About gg-EGTB'),
    h(
      'p',
      'gg-EGTB is a chess endgame tablebase. This explorer looks up the current position and its legal moves.',
    ),
    h('p', dtcExplanation),
    h(
      'p',
      'The public API has tables generated for up to six pieces, including kings and pawns. Positions with castling rights are not covered.',
    ),
    h(
      'p',
      'Use the results for analysis. A tablebase win does not guarantee a win under tournament draw rules.',
    ),
    h('ul', [
      h('li', [
        h(
          'a',
          { attrs: { href: sourceHref } },
          'Frontend source for this deployment',
        ),
      ]),
      h('li', [
        h(
          'a',
          { attrs: { href: 'https://github.com/gr-g/chess-egtb#readme' } },
          'Tablebase README',
        ),
      ]),
      h('li', [
        h(
          'a',
          {
            attrs: {
              href: queryHref,
              target: '_blank',
              rel: 'noopener noreferrer',
            },
          },
          'gg-EGTB API: current position JSON',
        ),
      ]),
    ]),
  ]);
}
