import { h } from 'snabbdom';
import type { VNode } from 'snabbdom';
import type { Controller } from '../ctrl.ts';
import { tabs, tabForKey } from '../tabs.ts';
import type { Tab } from '../tabs.ts';

const labels: Record<Tab, string> = {
  moves: 'Moves',
  statistics: 'Statistics',
  about: 'About',
};

export function tabView(
  ctrl: Controller,
  contents: Record<Tab, VNode[]>,
): VNode {
  return h('div.tabs', [
    h(
      'div.tab-list',
      { attrs: { role: 'tablist', 'aria-label': 'Tablebase information' } },
      tabs.map((tab) =>
        h(
          `button#tab-${tab}`,
          {
            attrs: {
              type: 'button',
              role: 'tab',
              'aria-controls': `panel-${tab}`,
              'aria-selected': String(ctrl.tab === tab),
              tabindex: ctrl.tab === tab ? 0 : -1,
            },
            on: {
              click: () => ctrl.selectTab(tab),
              keydown: (event: KeyboardEvent) => {
                if (
                  event.altKey ||
                  event.ctrlKey ||
                  event.metaKey ||
                  event.shiftKey
                )
                  return;
                const next = tabForKey(tab, event.key);
                if (!next || !(event.currentTarget instanceof HTMLElement))
                  return;
                event.preventDefault();
                const list = event.currentTarget.parentElement;
                ctrl.selectTab(next);
                list?.querySelector<HTMLButtonElement>(`#tab-${next}`)?.focus();
              },
            },
          },
          labels[tab],
        ),
      ),
    ),
    ...tabs.map((tab) =>
      h(
        `div#panel-${tab}.tab-panel`,
        {
          attrs: {
            role: 'tabpanel',
            'aria-labelledby': `tab-${tab}`,
            hidden: ctrl.tab !== tab,
            tabindex: 0,
          },
        },
        ctrl.tab === tab ? contents[tab] : [],
      ),
    ),
  ]);
}
