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
import { currentSetup, setupFen } from './line.ts';
import { queryUrl } from './links.ts';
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
  const statusBar = document.querySelector<HTMLElement>('#status-bar');
  const status = document.querySelector('#status');
  const about = document.querySelector<HTMLButtonElement>('#status-about');
  const apiLink = document.querySelector<HTMLAnchorElement>('#status-api');
  const sourceHref =
    document.querySelector<HTMLAnchorElement>('#frontend-source')?.href;
  const ctrl = new Controller(api, () => {
    const setup = currentSetup(ctrl.line);
    rendered = patch(
      rendered,
      h('div#editor', [
        h('div.explorer-layout', [
          boardView(ctrl),
          probeView(ctrl, apiBase, setup, sourceHref),
        ]),
      ]),
    );
    const message = probeStatus(ctrl);
    if (status && status.textContent !== message) status.textContent = message;
    if (statusBar) statusBar.inert = ctrl.editorLocked();
    if (apiLink) apiLink.href = queryUrl(apiBase, setupFen(setup)).href;
  });
  if (about) {
    about.hidden = false;
    about.addEventListener('click', () => {
      if (ctrl.editorLocked()) return;
      ctrl.selectTab('about');
      document.querySelector<HTMLButtonElement>('#tab-about')?.focus();
    });
  }
  if (apiLink) {
    apiLink.textContent = `API: ${apiBase.host}`;
    apiLink.title = 'Raw API response for the current position';
    apiLink.hidden = false;
  }
  bindKeys(ctrl);
  ctrl.start();
}
