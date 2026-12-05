import { h } from 'snabbdom';
import type { VNode } from 'snabbdom';
import { dtcExplanation } from '../present.ts';

export function aboutView(sourceHref: string): VNode {
  const [repository, revision = 'HEAD'] = sourceHref.split('/tree/');
  const licensesHref = `${repository}/blob/${revision}/THIRD_PARTY.md`;
  return h('section.about-content', [
    h('h2', 'About gg-EGTB'),
    h(
      'p',
      'gg-EGTB is a chess endgame tablebase based on the depth to conversion (DTC) metric. This explorer looks up the current position and its legal moves in the tablebase.',
    ),
    h('p', dtcExplanation),
    h(
      'p',
      'The public API has tables generated for up to six pieces, including kings and pawns. Positions with castling rights are not covered.',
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
      h('li', [h('a', { attrs: { href: licensesHref } }, 'Licenses')]),
    ]),
  ]);
}
