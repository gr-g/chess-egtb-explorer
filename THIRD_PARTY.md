# Bundled components and corresponding source

The deployed site is distributed under **GPL-3.0-or-later**. The explorer’s own source is available under the [Unlicense](https://unlicense.org/). Use the **Frontend source** link on the deployed page to find the matching revision, including the build scripts, instructions, and `package-lock.json`.

| Component                                     | License                                                   | Corresponding source                                                                                                                                                                                  |
| --------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@lichess-org/chessground` (board and CSS)    | GPL-3.0-or-later                                          | [10.5.0 package, including `src/` and `assets/`](https://registry.npmjs.org/@lichess-org/chessground/-/chessground-10.5.0.tgz)                                                                        |
| Colin M. L. Burnett’s chess pieces (cburnett) | GPL-2.0-or-later, distributed here under GPL-3.0-or-later | [Original SVG set](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard_transparent); the bundled variants are in `assets/chessground.cburnett.css` in the Chessground package above |
| `chessops`                                    | GPL-3.0-or-later                                          | [0.15.2 package, including `src/`](https://registry.npmjs.org/chessops/-/chessops-0.15.2.tgz)                                                                                                         |
| `snabbdom`                                    | MIT                                                       | [3.6.4 source revision](https://github.com/snabbdom/snabbdom/tree/ffb5343ecbd412e5d848570b41e447294f089f35)                                                                                           |
| `@badrap/result` (via `chessops`)             | MIT                                                       | [0.3.1 package, including `src/`](https://registry.npmjs.org/@badrap/result/-/result-0.3.1.tgz)                                                                                                       |

The build copies the license texts and copyright notices from these packages and the explorer into `dist/licenses/`. The deployed site serves them under `./licenses/`.

esbuild (MIT), Prettier (MIT), and TypeScript (Apache-2.0) are build tools and are not bundled.
