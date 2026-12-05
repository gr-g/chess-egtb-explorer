import {
  attributesModule,
  classModule,
  eventListenersModule,
  h,
  init,
  propsModule,
} from 'snabbdom';
import type { VNode } from 'snabbdom';
import { ApiClient, resolveApiBase } from './api.ts';
import { Controller } from './ctrl.ts';
import { bindKeys } from './keys.ts';
import { boardView } from './view/board.ts';
import { probeStatus, probeView } from './view/probe.ts';

const mount = document.querySelector('#editor');
if (mount) {
  const patch = init([
    attributesModule,
    classModule,
    eventListenersModule,
    propsModule,
  ]);
  let rendered: VNode | Element = mount;
  const apiBase = resolveApiBase(new URL(location.href));
  const api = new ApiClient(apiBase);
  const ctrl = new Controller(api, () => {
    rendered = patch(
      rendered,
      h('div#editor', [
        h('div.explorer-layout', [boardView(ctrl), probeView(ctrl, apiBase)]),
        probeStatus(ctrl),
      ]),
    );
  });
  bindKeys(ctrl);
  ctrl.start();
}
