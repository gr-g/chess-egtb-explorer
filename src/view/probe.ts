import { h } from 'snabbdom';
import type { VNode } from 'snabbdom';
import type { Controller } from '../ctrl.ts';
import { currentSetup } from '../line.ts';
import { positionLinks } from '../links.ts';
import type { PositionLink } from '../links.ts';
import { dtcExplanation, groupMoves, presentOutcome } from '../present.ts';
import type { PresentedMove } from '../present.ts';
import type { ProbeResult, ProbeState } from '../probe.ts';

function openLink(
  link: PositionLink,
  content: string | VNode = link.label,
): VNode {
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
    content,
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

function outcomeBox(result: ProbeResult, tableStats?: PositionLink): VNode {
  const table = h('code', result.response.table);
  const outcome = presentOutcome(result.response, result.turn);
  return h(
    'section.outcome-box',
    { attrs: { 'aria-labelledby': 'outcome-title' } },
    [
      h('div.outcome-summary', [
        h(
          `h2#outcome-title.badge.${outcome.winner ?? 'draw'}`,
          outcome.heading,
        ),
        h('span.outcome-table', [
          tableStats ? openLink(tableStats, table) : table,
          ` · ${result.pieceCount} pieces`,
        ]),
      ]),
      h(
        'p.outcome-detail',
        { attrs: { title: dtcExplanation } },
        outcome.detail,
      ),
    ],
  );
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

function resultView(
  ctrl: Controller,
  result: ProbeResult,
  enabled: boolean,
  dimmed: boolean,
  tableStats?: PositionLink,
): VNode {
  const groups = groupMoves(result.response.moves, result.turn);
  const top = groups[0]?.moves[0];
  return h('div.probe-result', { class: { dimmed } }, [
    outcomeBox(result, tableStats),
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
  return h(
    'section.outcome-box',
    { attrs: { 'aria-labelledby': 'outcome-title' } },
    [
      h('h2#outcome-title', 'Outcome'),
      h('p.outcome-detail', message),
      retry
        ? h(
            'button',
            { attrs: { type: 'button' }, on: { click: retry } },
            'Retry',
          )
        : null,
    ],
  );
}

export function probeView(ctrl: Controller, apiBase: URL): VNode {
  const state = ctrl.probe.state;
  const enabled = !ctrl.editorLocked();
  const invalid =
    (state.kind === 'skipped' && state.reason === 'invalid') ||
    (state.kind === 'error' &&
      (state.code === 'invalid_position' || state.code === 'invalid_fen'));
  const links = positionLinks(
    apiBase,
    currentSetup(ctrl.line),
    !invalid,
    state.kind === 'ready' ? state.result.response.table : undefined,
  );
  let content: VNode;
  switch (state.kind) {
    case 'ready':
      content = resultView(ctrl, state.result, enabled, false, links.stats[0]);
      break;
    case 'pending':
      content = state.previous
        ? resultView(ctrl, state.previous, false, state.dimmed)
        : messageBox(state.busy ? 'Server busy, retrying…' : 'Probing…');
      break;
    case 'error':
      content = messageBox(
        state.message,
        state.retry && enabled ? () => ctrl.probe.retry() : undefined,
      );
      break;
    case 'skipped':
      content = messageBox(state.message);
      break;
    case 'idle':
      content = messageBox('Waiting for a position.');
      break;
  }
  return h(
    'div.probe-panel',
    {
      attrs: { inert: !enabled, 'aria-busy': String(state.kind === 'pending') },
    },
    [
      content,
      h(
        'nav.position-links',
        { attrs: { 'aria-label': 'Links for this position' } },
        [
          links.external.length
            ? linkRow('Analysis and tablebases', '↗', links.external)
            : null,
          linkRow('gg-EGTB JSON', '{ }', [links.query, ...links.stats]),
        ],
      ),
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

export function probeStatus(ctrl: Controller): VNode {
  return h(
    'p.status',
    { attrs: { role: 'status' } },
    [ctrl.notice, statusText(ctrl.probe.state)].filter(Boolean).join(' · '),
  );
}
