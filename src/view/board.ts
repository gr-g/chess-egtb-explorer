import { h } from 'snabbdom';
import type { VNode } from 'snabbdom';
import type { Color, Role } from 'chessops/types';
import { opposite, squareFile, squareRank } from 'chessops/util';
import { promotionRoles } from '../ctrl.ts';
import type { Controller } from '../ctrl.ts';
import { moveLabel } from '../line.ts';

const roles: Role[] = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'];
const label = (text: string): string => text[0].toUpperCase() + text.slice(1);

function spares(ctrl: Controller, color: Color): VNode {
  const disabled = ctrl.mode !== 'edit';
  return h(
    'div.spares.cg-wrap',
    { class: { disabled }, attrs: { inert: disabled || ctrl.editorLocked() } },
    roles.map((role) => {
      const name = `${label(color)} ${role}`;
      const drag = (event: MouseEvent | TouchEvent) =>
        ctrl.dragSpare({ color, role }, event);
      return h(
        'span.spare',
        {
          key: role,
          attrs: {
            role: 'img',
            'aria-label': name,
            title: `Drag ${name.toLowerCase()} onto the board`,
          },
          on: { mousedown: drag, touchstart: drag },
        },
        [h(`piece.${color}.${role}`)],
      );
    }),
  );
}

// Board-relative placement follows the promotion picker in maia-local.
function promotion(ctrl: Controller): VNode | undefined {
  const pending = ctrl.pending;
  if (!pending) return;
  const { move, color } = pending;
  const whitePov = ctrl.orientation === 'white';
  const file = whitePov ? squareFile(move.to) : 7 - squareFile(move.to);
  const row = whitePov ? 7 - squareRank(move.to) : squareRank(move.to);
  return h(
    'div.promotion-overlay',
    {
      attrs: {
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': 'Choose a promotion piece',
      },
      on: {
        keydown: (event: KeyboardEvent) => {
          if (
            event.key !== 'Tab' ||
            !(event.currentTarget instanceof HTMLElement)
          )
            return;
          const choices = event.currentTarget.querySelectorAll('button');
          const first = choices[0];
          const last = choices[choices.length - 1];
          if (
            event.shiftKey
              ? document.activeElement === first
              : document.activeElement === last
          ) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
          }
        },
      },
    },
    [
      h('div.promotion-backdrop', {
        on: { click: () => ctrl.cancelPromotion() },
      }),
      h(
        'div.promotion-stack',
        {
          class: { 'from-bottom': row === 7 },
          attrs: { style: `left: ${file * 12.5}%` },
        },
        promotionRoles.map((role, index) =>
          h(
            'button.promotion-choice',
            {
              key: role,
              attrs: { type: 'button', 'aria-label': `Promote to ${role}` },
              on: { click: () => ctrl.choosePromotion(role) },
              hook:
                index === 0
                  ? {
                      insert: ({ elm }) => {
                        if (elm instanceof HTMLElement) elm.focus();
                      },
                    }
                  : undefined,
            },
            [h(`piece.${color}.${role}`)],
          ),
        ),
      ),
    ],
  );
}

function button(
  content: string | VNode[],
  action: (event: MouseEvent) => void,
  attrs: Record<string, string | boolean> = {},
): VNode {
  return h(
    'button',
    { attrs: { type: 'button', ...attrs }, on: { click: action } },
    content,
  );
}

const toolIcons = {
  flip: 'M6 3v13m-4-4 4 4 4-4M14 17V4m-4 4 4-4 4 4',
  play: 'M6 4l10 6-10 6z',
  edit: 'M4 12.5l9-9a1.4 1.4 0 0 1 2 0l1.5 1.5a1.4 1.4 0 0 1 0 2l-9 9L3 17zM11.5 5l3.5 3.5',
  clear: 'm5 5 10 10M15 5 5 15',
  first: 'M5 4v12m9-10-5 4 5 4',
  prev: 'm12 5-6 5 6 5',
  next: 'm8 5 6 5-6 5',
  last: 'M15 4v12m-9-10 5 4-5 4',
};

function toolIcon(icon: keyof typeof toolIcons): VNode {
  return h(
    'svg.tool-icon',
    {
      attrs: {
        viewBox: '0 0 20 20',
        'aria-hidden': 'true',
        focusable: 'false',
      },
    },
    [h('path', { attrs: { d: toolIcons[icon] } })],
  );
}

function toolButton(
  icon: keyof typeof toolIcons,
  label: string,
  title: string,
  action: () => void,
  disabled = false,
): VNode {
  return h(
    'button.tool-button',
    {
      attrs: { type: 'button', 'aria-label': label, title, disabled },
      on: { click: action },
    },
    [toolIcon(icon)],
  );
}

function toolbar(ctrl: Controller): VNode {
  const pressed = (value: boolean) => ({ 'aria-pressed': String(value) });
  return h('div.board-toolbar', { attrs: { inert: ctrl.editorLocked() } }, [
    h('div.button-group', [
      toolButton('flip', 'Flip', 'Flip board (F)', () => ctrl.flip()),
      h(
        'div.button-group.button-strip',
        { attrs: { role: 'group', 'aria-label': 'Board mode' } },
        (['play', 'edit'] as const).map((mode) =>
          button(
            [toolIcon(mode), h('span', label(mode))],
            (event) => ctrl.setMode(mode, { focusBoard: event.detail > 0 }),
            pressed(ctrl.mode === mode),
          ),
        ),
      ),
    ]),
    h('div.button-group', [
      h(
        'div.button-group.button-strip.turn-buttons',
        { attrs: { role: 'group', 'aria-label': 'Side to move' } },
        (['white', 'black'] as const).map((color) => {
          const name = `${label(color)} to move`;
          return button(
            [
              h(
                'span.turn-icon.cg-wrap',
                { attrs: { 'aria-hidden': 'true' } },
                [h(`piece.${color}.king`)],
              ),
              h('span.turn-label', name),
            ],
            () => ctrl.setTurn(color),
            {
              ...pressed(ctrl.turn === color),
              'aria-label': name,
              title: `${name} (${color[0].toUpperCase()})`,
            },
          );
        }),
      ),
      toolButton('clear', 'Clear', 'Clear board', () => ctrl.clear()),
    ]),
  ]);
}

function revealCurrentMove(list: HTMLElement, cursor: number): void {
  if (list.scrollWidth <= list.clientWidth) return;
  if (!cursor) {
    list.scrollLeft = 0;
    return;
  }
  const move = list.children[cursor - 1];
  if (!move) return;
  const bounds = list.getBoundingClientRect();
  const left = bounds.left + list.clientLeft;
  const right = left + list.clientWidth;
  const item = move.getBoundingClientRect();
  if (item.left < left) list.scrollLeft += item.left - left;
  else if (item.right > right) list.scrollLeft += item.right - right;
}

function navigation(ctrl: Controller): VNode {
  const { cursor, moves } = ctrl.line;
  const items = moves.map((_, i) =>
    h('li', { key: i }, [
      button(moveLabel(ctrl.line, i), () => ctrl.goTo(i + 1), {
        'aria-current': cursor === i + 1 ? 'step' : false,
      }),
    ]),
  );
  return h(
    'nav.board-navigation',
    { attrs: { 'aria-label': 'Move line', inert: ctrl.editorLocked() } },
    [
      h('div.button-group.navigation-tools', [
        toolButton(
          'first',
          'First position',
          'First position (Home)',
          () => ctrl.first(),
          cursor === 0,
        ),
        toolButton(
          'prev',
          'Previous position',
          'Previous position (←)',
          () => ctrl.step(-1),
          cursor === 0,
        ),
        toolButton(
          'next',
          'Next position',
          'Next position (→)',
          () => ctrl.step(1),
          cursor === moves.length,
        ),
        toolButton(
          'last',
          'Last position',
          'Last position (End)',
          () => ctrl.last(),
          cursor === moves.length,
        ),
      ]),
      h(
        'ol.move-line',
        {
          attrs: { 'data-cursor': String(cursor) },
          hook: {
            insert: ({ elm }) => {
              if (elm instanceof HTMLElement) revealCurrentMove(elm, cursor);
            },
            postpatch: (old, { elm }) => {
              if (
                elm instanceof HTMLElement &&
                old.data?.attrs?.['data-cursor'] !== String(cursor)
              )
                revealCurrentMove(elm, cursor);
            },
          },
        },
        items,
      ),
    ],
  );
}

export function fenForm(ctrl: Controller): VNode {
  return h(
    'form.fen-form',
    {
      attrs: { inert: ctrl.editorLocked() },
      on: {
        submit: (event: SubmitEvent) => {
          event.preventDefault();
          ctrl.applyFen();
        },
      },
    },
    [
      h('label', { attrs: { for: 'fen' } }, 'FEN'),
      h('input#fen', {
        attrs: {
          type: 'text',
          spellcheck: 'false',
          autocomplete: 'off',
          'aria-invalid': ctrl.fenError ? 'true' : false,
          'aria-describedby': ctrl.fenError ? 'fen-error' : false,
        },
        props: { value: ctrl.fenDraft },
        on: {
          input: (event: Event) => {
            if (event.target instanceof HTMLInputElement)
              ctrl.setDraft(event.target.value);
          },
        },
      }),
      h('button', { attrs: { type: 'submit' } }, 'Apply'),
      ctrl.fenError
        ? h(
            'span#fen-error',
            { attrs: { role: 'alert' } },
            'Invalid FEN. Enter a standard-chess position.',
          )
        : null,
    ],
  );
}

export function boardView(ctrl: Controller): VNode {
  const overlay = promotion(ctrl);
  return h('div.board-editor', [
    h('header', { attrs: { inert: ctrl.editorLocked() } }, [
      h('h1', [
        h(
          'a.title',
          {
            attrs: { href: './' },
            on: {
              click: (event: MouseEvent) => {
                if (
                  event.ctrlKey ||
                  event.metaKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                ctrl.home();
              },
            },
          },
          'gg-EGTB - Chess Tablebase Explorer',
        ),
      ]),
    ]),
    toolbar(ctrl),
    spares(ctrl, opposite(ctrl.orientation)),
    h('div.board-frame.cg-wrap', [
      h('div.board-surface.cg-wrap', {
        attrs: {
          role: 'group',
          'aria-label': 'Chess board',
          tabindex: 0,
          inert: ctrl.editorLocked(),
        },
        hook: {
          insert: ({ elm }) => {
            if (elm instanceof HTMLElement) ctrl.attach(elm);
          },
          destroy: () => ctrl.detach(),
        },
      }),
      ...(overlay ? [overlay] : []),
    ]),
    spares(ctrl, ctrl.orientation),
    navigation(ctrl),
  ]);
}
