import {
  attributesModule,
  classModule,
  eventListenersModule,
  init,
  propsModule,
} from 'snabbdom';
import type { VNode } from 'snabbdom';
import { Controller } from './ctrl.ts';
import { bindKeys } from './keys.ts';
import { boardView } from './view/board.ts';

const mount = document.querySelector('#editor');
if (mount) {
  const patch = init([
    attributesModule,
    classModule,
    eventListenersModule,
    propsModule,
  ]);
  let rendered: VNode | Element = mount;
  const ctrl = new Controller(() => {
    rendered = patch(rendered, boardView(ctrl));
  });
  bindKeys(ctrl);
  ctrl.start();
}
