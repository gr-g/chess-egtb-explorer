# gg-EGTB Explorer

A static browser frontend for the [gg-EGTB chess endgame tablebase](https://github.com/gr-g/chess-egtb).
The board editor supports Play and Edit modes, spare pieces, promotions, a browsable move line, and shareable FEN URLs. The app probes the public gg-EGTB API for the position outcome and moves, grouped by win, draw, or loss for the side to move. The Statistics tab shows outcome counts and DTC record positions. On the default board it lists the longest wins for three through six pieces. See [the design](frontend_design.md) for details.

The app opens in Edit mode when no FEN is provided, and clicking the title returns to the same default position in Edit. In Play mode, click or drag to make a legal move and advance the line. Switch to Edit to place spare pieces, reposition pieces freely, or drag them off the board to remove them. **Clear** restores the two kings and switches to Edit. Use **←/→** or **Home/End** to navigate the line, **F** to flip, **E** to toggle modes, and **W/B** to set the side to move. Click a tablebase move to play it in either mode, or press **Space** on the Moves tab to play the top move. Click the table name in the outcome box to open Statistics, or use the links below the move list to open the position in another explorer or view the raw gg-EGTB JSON.

## Sharing a line

The address bar includes the whole move line as you play. To open a line from another app, pass its **starting FEN** (spaces replaced by `_`) as `fen` and its moves in [UCI notation](https://en.wikipedia.org/wiki/Universal_Chess_Interface#Move_format) separated by `_` as `moves`:

```text
https://gr-g.github.io/chess-egtb-explorer/?fen=8/8/8/8/8/2K5/6P1/7k_w_-_-_0_1&moves=g2g4_h1g2_g4g5
```

The line opens at its starting position. Use **←/→**, **Home/End**, or the move list to analyze each position. Use a suffix for promotion (for example, `e7e8q`). Castling is not supported. For a position-only link, omit `moves` and use the FEN shown below the board.

## Development

Use the Node.js version in [`.nvmrc`](.nvmrc), for example with `nvm install && nvm use`.

```sh
npm ci
npm run format:check
npm run typecheck
npm test
npm run build
python3 -m http.server --bind 127.0.0.1 --directory dist 8000
```

Open <http://127.0.0.1:8000/>. Run `npm run watch` in a separate terminal to rebuild JavaScript and CSS as you edit. Restart the watcher (or run a fresh build) after editing `index.html` or the notices. See the [board editor browser checklist](test/board-qa.md) for gesture and promotion checks.

The frontend uses the public API by default. To develop against `chess-egtb-server` locally, serve the frontend locally and open <http://127.0.0.1:8000/?api=http://127.0.0.1:44348>. The `api` override accepts only HTTP(S) loopback addresses.

## GitHub Pages

In the repository’s **Settings → Pages**, set **Source** to **GitHub Actions**. The [workflow](.github/workflows/pages.yml) checks and builds on pushes and pull requests, and deploys `dist/` on `main`.

After the first deploy, open <https://gr-g.github.io/chess-egtb-explorer/> and verify that the board and both kings render and that **Frontend source** links to the deployed commit. Production bundles use relative, content-hashed filenames so assets load under `/chess-egtb-explorer/` and updated pages don't reuse an older bundle from cache.

## License

The frontend’s own code is under the [Unlicense](LICENSE). The built site combines it with GPL-licensed libraries and is distributed under GPL-3.0-or-later. See [THIRD_PARTY.md](THIRD_PARTY.md) for bundled licenses and corresponding source. The site links to the frontend revision that built it.
