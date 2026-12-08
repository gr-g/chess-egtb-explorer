import { h } from 'snabbdom';
import type { VNode } from 'snabbdom';
import type { Setup } from 'chessops/setup';
import type { Controller } from '../ctrl.ts';
import { positionLinks } from '../links.ts';
import type { PositionLink } from '../links.ts';
import { dtcExplanation, groupMoves, presentOutcome } from '../present.ts';
import type { PresentedMove } from '../present.ts';
import type { ProbeResult, ProbeState } from '../probe.ts';
import { aboutView } from './about.ts';
import { statisticsView } from './statistics.ts';
import { tabView } from './tabs.ts';

function openLink(link: PositionLink): VNode {
  return h(
    'a',
    {
      attrs: {
        href: link.href,
        target: '_blank',
        rel: 'noopener noreferrer',
        title: link.label,
      },
    },
    link.label,
  );
}

function linkRow(label: string, icon: string, links: PositionLink[]): VNode {
  return h(
    'div.position-link-row',
    { attrs: { role: 'group', 'aria-label': label } },
    [
      h('span.link-icon', { attrs: { 'aria-hidden': 'true' } }, icon),
      h(
        'ul',
        links.map((link) => h('li', { key: link.href }, [openLink(link)])),
      ),
    ],
  );
}

function outcomeBox(
  ctrl: Controller,
  result: ProbeResult,
  dimmed: boolean,
  canOpenStats: boolean,
): VNode {
  const table = h('code', result.response.table);
  const outcome = presentOutcome(result.response, result.turn);
  const badgeColor = outcome.winner ?? 'draw';
  return h('fieldset.outcome-box.has-result', { class: { dimmed } }, [
    h('legend.outcome-legend', [
      h('span.outcome-legend-row', [
        h('span', 'Outcome'),
        h('span.outcome-table', [
          canOpenStats
            ? h(
                'button.link-button',
                {
                  attrs: {
                    type: 'button',
                    title: `Statistics for ${result.response.table}`,
                  },
                  on: {
                    click: () => {
                      ctrl.selectTab('statistics');
                      document
                        .querySelector<HTMLButtonElement>('#tab-statistics')
                        ?.focus();
                    },
                  },
                },
                [table],
              )
            : table,
          ` · ${result.pieceCount} pieces`,
        ]),
      ]),
    ]),
    h('div.outcome-summary', [
      h(`h2#outcome-title.badge.${badgeColor}`, outcome.heading),
      outcome.badge ? h(`span.badge.${badgeColor}`, outcome.badge) : null,
    ]),
    outcome.detail
      ? h(
          'p.outcome-detail',
          { attrs: { title: dtcExplanation } },
          outcome.detail,
        )
      : null,
  ]);
}

function moveRow(
  ctrl: Controller,
  result: ProbeResult,
  presented: PresentedMove,
  enabled: boolean,
  top: boolean,
): VNode {
  const { move, badge, tooltip, winner } = presented;
  const highlight = () => ctrl.highlightProbeMove(result, move.uci);
  const clear = () => ctrl.highlightProbeMove(result);
  const title = [tooltip, top && enabled ? 'Play top move (Space)' : '']
    .filter(Boolean)
    .join(' · ');
  return h('li', { key: move.uci }, [
    h(
      'button.probe-move',
      {
        attrs: { type: 'button', disabled: !enabled, title: title || false },
        on: enabled
          ? {
              mouseenter: highlight,
              mouseleave: clear,
              focus: highlight,
              blur: clear,
              click: () => ctrl.playProbeMove(result, move.uci),
            }
          : undefined,
      },
      [h('span', move.san), h(`span.badge.${winner ?? 'draw'}`, badge)],
    ),
  ]);
}

function moveGroups(
  ctrl: Controller,
  result: ProbeResult,
  enabled: boolean,
  dimmed: boolean,
): VNode {
  const groups = groupMoves(result.response.moves, result.turn);
  const top = groups[0]?.moves[0];
  return h('div.probe-result', { key: result.fen, class: { dimmed } }, [
    ...(groups.length ? [] : [h('p.tab-message', 'No legal moves.')]),
    ...groups.map((group) =>
      h(
        'fieldset.move-group',
        { key: group.title, attrs: { disabled: !enabled } },
        [
          h('legend', `${group.title} (${group.moves.length})`),
          h(
            'ul',
            group.moves.map((move) =>
              moveRow(ctrl, result, move, enabled, move === top),
            ),
          ),
        ],
      ),
    ),
  ]);
}

function messageBox(message: string, retry?: () => void): VNode {
  return h('fieldset.outcome-box', [
    h('legend', 'Outcome'),
    h('p.outcome-detail', message),
    retry
      ? h(
          'button',
          { attrs: { type: 'button' }, on: { click: retry } },
          'Retry',
        )
      : null,
  ]);
}

export function probeView(
  ctrl: Controller,
  apiBase: URL,
  setup: Setup,
  sourceHref = 'https://github.com/gr-g/chess-egtb-explorer',
): VNode {
  const state = ctrl.probe.state;
  const enabled = !ctrl.editorLocked();
  const invalid =
    (state.kind === 'skipped' && state.reason === 'invalid') ||
    (state.kind === 'error' &&
      (state.code === 'invalid_position' || state.code === 'invalid_fen'));
  const links = positionLinks(apiBase, setup, !invalid);
  const result =
    state.kind === 'ready'
      ? state.result
      : state.kind === 'pending'
        ? state.previous
        : undefined;
  const dimmed = state.kind === 'pending' && state.dimmed;
  const outcome = result
    ? outcomeBox(ctrl, result, dimmed, enabled && state.kind === 'ready')
    : messageBox(
        state.kind === 'error' || state.kind === 'skipped'
          ? state.message
          : statusText(state),
        state.kind === 'error' && state.retry && enabled
          ? () => ctrl.probe.retry()
          : undefined,
      );
  const positionNav = h(
    'nav.position-links',
    { attrs: { 'aria-label': 'Links for this position' } },
    [
      links.external.length
        ? linkRow('Analysis and tablebases', '↗', links.external)
        : null,
      linkRow('gg-EGTB JSON', '{ }', [links.query]),
    ],
  );
  return h(
    'div.probe-panel',
    {
      attrs: { inert: !enabled, 'aria-busy': String(state.kind === 'pending') },
    },
    [
      outcome,
      tabView(ctrl, {
        moves: [
          ...(result
            ? [
                moveGroups(
                  ctrl,
                  result,
                  enabled && state.kind === 'ready',
                  dimmed,
                ),
              ]
            : []),
          positionNav,
        ],
        statistics:
          ctrl.tab === 'statistics' ? statisticsView(ctrl, apiBase) : [],
        about: ctrl.tab === 'about' ? [aboutView(sourceHref)] : [],
      }),
    ],
  );
}

function statusText(state: ProbeState): string {
  switch (state.kind) {
    case 'ready':
      return `Ready · ${state.result.elapsedMs} ms`;
    case 'pending':
      return state.busy ? 'Server busy, retrying…' : 'Probing…';
    case 'skipped':
      return state.message;
    case 'error':
      return 'Probe failed';
    case 'idle':
      return 'Ready';
  }
}

export function probeStatus(ctrl: Controller): string {
  return [ctrl.notice, statusText(ctrl.probe.state)]
    .filter(Boolean)
    .join(' · ');
}
