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
  return h(
    'div.spares.cg-wrap',
    { attrs: { inert: ctrl.editorLocked() } },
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
  text: string,
  action: () => void,
  attrs: Record<string, string | boolean> = {},
): VNode {
  return h(
    'button',
    { attrs: { type: 'button', ...attrs }, on: { click: action } },
    text,
  );
}

function toolbar(ctrl: Controller): VNode {
  const pressed = (value: boolean) => ({ 'aria-pressed': String(value) });
  return h('div.board-toolbar', { attrs: { inert: ctrl.editorLocked() } }, [
    button('Flip', () => ctrl.flip(), { title: 'Flip board (F)' }),
    h(
      'div.button-group',
      { attrs: { role: 'group', 'aria-label': 'Side to move' } },
      [
        button('White to move', () => ctrl.setTurn('white'), {
          ...pressed(ctrl.turn === 'white'),
          title: 'White to move (W)',
        }),
        button('Black to move', () => ctrl.setTurn('black'), {
          ...pressed(ctrl.turn === 'black'),
          title: 'Black to move (B)',
        }),
      ],
    ),
    h(
      'div.button-group',
      { attrs: { role: 'group', 'aria-label': 'Board mode' } },
      [
        button(
          'Play',
          () => ctrl.setMode('play'),
          pressed(ctrl.mode === 'play'),
        ),
        button(
          'Edit',
          () => ctrl.setMode('edit'),
          pressed(ctrl.mode === 'edit'),
        ),
      ],
    ),
    button('Clear', () => ctrl.clear(), { title: 'Reset to the two kings' }),
  ]);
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
      h('div.button-group', [
        button('⏮', () => ctrl.first(), {
          'aria-label': 'First position',
          title: 'First position (Home)',
          disabled: cursor === 0,
        }),
        button('◀', () => ctrl.step(-1), {
          'aria-label': 'Previous position',
          title: 'Previous position (←)',
          disabled: cursor === 0,
        }),
        button('▶', () => ctrl.step(1), {
          'aria-label': 'Next position',
          title: 'Next position (→)',
          disabled: cursor === moves.length,
        }),
        button('⏭', () => ctrl.last(), {
          'aria-label': 'Last position',
          title: 'Last position (End)',
          disabled: cursor === moves.length,
        }),
      ]),
      h('ol.move-line', items),
    ],
  );
}

function fenForm(ctrl: Controller): VNode {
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
  return h('div#editor', [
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
                ctrl.clear();
              },
            },
          },
          'gg-EGTB Explorer',
        ),
      ]),
      h('p', 'Chess endgame tablebase · Depth to conversion'),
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
    fenForm(ctrl),
    h(
      'p.status',
      { attrs: { role: 'status' } },
      [ctrl.notice, ctrl.positionIssue].filter(Boolean).join(' ') || 'Ready',
    ),
  ]);
}
