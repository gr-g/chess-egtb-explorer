import { h } from 'snabbdom';
import type { VNode } from 'snabbdom';
import type { Color } from 'chessops/types';
import { opposite } from 'chessops/util';
import type { DtcRecord, StatsTotals } from '../api.ts';
import type { Controller } from '../ctrl.ts';
import { setupFen } from '../line.ts';
import { statsUrl } from '../links.ts';
import type { StatsEntry } from '../statistics.ts';
import { readSetup, withFen } from '../url.ts';

const integers = new Intl.NumberFormat();
const decimals = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const percentages = new Intl.NumberFormat(undefined, {
  style: 'percent',
  maximumFractionDigits: 1,
});
const colorName = { white: 'White', black: 'Black' };

function formatBytes(bytes: number): string {
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let unit = 0;
  while (bytes >= 1024 && unit + 1 < units.length) {
    unit++;
    bytes /= 1024;
  }
  return `${decimals.format(bytes)} ${units[unit]}`;
}

function recordList(
  ctrl: Controller,
  entries: readonly DtcRecord[],
  showTable = false,
): VNode {
  return h(
    'ul.stats-records',
    entries.map((record) => {
      const parsed = readSetup(record.epd);
      const epd = h('code', record.epd);
      const position = parsed
        ? h(
            'a',
            {
              attrs: {
                href: withFen(new URL(location.href), setupFen(parsed.setup))
                  .href,
              },
              on: {
                click: (event: MouseEvent) => {
                  if (
                    event.ctrlKey ||
                    event.metaKey ||
                    event.shiftKey ||
                    event.altKey
                  )
                    return;
                  if (ctrl.openRecord(record.epd)) event.preventDefault();
                },
              },
            },
            epd,
          )
        : epd;
      const distance = `${integers.format(record.ply)} ${record.ply === 1 ? 'ply' : 'plies'}`;
      return h('li', { key: record.epd }, [
        showTable && record.table
          ? h('span', [h('span.badge', record.table), ' ', position])
          : position,
        h('span.stats-distance', distance),
      ]);
    }),
  );
}

function outcomeCounts(totals: StatsTotals, turn: Color): VNode {
  const counts = [
    { label: `${colorName[turn]} wins`, count: totals.win, color: turn },
    { label: 'Draws', count: totals.draw, color: 'draw' },
    {
      label: `${colorName[opposite(turn)]} wins`,
      count: totals.loss,
      color: opposite(turn),
    },
  ];
  return h(
    'dl.stats-counts',
    counts.map(({ label, count, color }) =>
      h(`div.badge.${color}`, [
        h('dt', label),
        h('dd', [
          h('strong', integers.format(count)),
          totals.unique_positions
            ? ` (${percentages.format(count / totals.unique_positions)})`
            : '',
        ]),
      ]),
    ),
  );
}

function positionTotals(ctrl: Controller, totals: StatsTotals): VNode[] {
  return [
    h('p.stats-metadata', [
      `${integers.format(totals.unique_positions)} unique positions · `,
      h(
        'span',
        { attrs: { title: `${integers.format(totals.bytes)} bytes` } },
        formatBytes(totals.bytes),
      ),
      ` · ${integers.format(totals.num_frames)} ${totals.num_frames === 1 ? 'frame' : 'frames'}`,
    ]),
    outcomeCounts(totals, ctrl.turn),

    ...(totals.longest_dtc_win.length
      ? [h('h3', 'Longest wins'), recordList(ctrl, totals.longest_dtc_win)]
      : []),
    ...(totals.longest_dtc_loss.length
      ? [h('h3', 'Longest losses'), recordList(ctrl, totals.longest_dtc_loss)]
      : []),
  ];
}

function entriesView(
  ctrl: Controller,
  selector: string,
  entry: StatsEntry | undefined,
  recordsOnly: boolean,
): VNode[] {
  if (!entry || entry.kind === 'loading') {
    return [
      h(
        'p.tab-message',
        entry?.busy ? 'Server busy, retrying…' : 'Loading statistics…',
      ),
    ];
  }
  if (entry.kind === 'error') {
    return [
      h('p.tab-message', entry.message),
      ...(entry.retry
        ? [
            h(
              'button',
              {
                attrs: { type: 'button' },
                on: { click: () => ctrl.statistics.retry(selector) },
              },
              'Retry',
            ),
          ]
        : []),
    ];
  }
  const {
    totals,
    selected_tables: selected,
    available_tables: available,
  } = entry.response;
  if (!totals) {
    return [
      h(
        'p.tab-message',
        `Statistics are incomplete: ${integers.format(available)} of ${integers.format(selected)} tables available.`,
      ),
    ];
  }
  if (recordsOnly) {
    return totals.longest_dtc_win.length
      ? [recordList(ctrl, totals.longest_dtc_win, true)]
      : [h('p.tab-message', 'No winning positions.')];
  }
  return positionTotals(ctrl, totals);
}

export function statisticsView(ctrl: Controller, apiBase: URL): VNode[] {
  const { scope } = ctrl.statistics;
  if (!scope) {
    const pending = ctrl.probe.state.kind === 'pending';
    return [
      h(
        'p.tab-message',
        pending
          ? 'Waiting for the current table…'
          : 'Probe an available position to see its statistics.',
      ),
    ];
  }
  const recordsOnly = scope.kind === 'records';
  return [
    ...(recordsOnly
      ? [h('h2.stats-heading', 'Longest wins by piece count')]
      : []),
    ...scope.selectors.map((selector, index) => {
      const title = recordsOnly
        ? `${selector} pieces`
        : `${index === 0 ? 'Table' : 'Material'} ${selector}`;
      const entry = ctrl.statistics.entry(selector);
      return h(
        'fieldset.stats-box',
        {
          key: selector,
          attrs: { 'aria-busy': String(entry?.kind === 'loading') },
        },
        [
          h('legend', title),
          ...entriesView(ctrl, selector, entry, recordsOnly),
          h(
            'a.stats-raw',
            {
              attrs: {
                href: statsUrl(apiBase, selector).href,
                target: '_blank',
                rel: 'noopener noreferrer',
                'aria-label': `Raw JSON: ${title}`,
              },
            },
            'Raw JSON',
          ),
        ],
      );
    }),
  ];
}
