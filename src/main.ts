import { Chessground } from '@lichess-org/chessground';
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { h, init } from 'snabbdom';

const defaultFen = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';
const position = Chess.fromSetup(parseFen(defaultFen).unwrap()).unwrap();
const mount = document.querySelector('#board');

if (mount) {
  const patch = init([]);
  patch(
    mount,
    h('div#board', [
      h('div.demo-board', {
        hook: {
          insert: ({ elm }) => {
            if (elm instanceof HTMLElement) {
              Chessground(elm, {
                fen: makeFen(position.toSetup()),
                viewOnly: true,
              });
            }
          },
        },
      }),
    ]),
  );
}
