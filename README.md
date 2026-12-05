# gg-EGTB Explorer

A static browser frontend for the [gg-EGTB chess endgame tablebase](https://github.com/gr-g/chess-egtb).
The board editor supports Play and Edit modes, spare pieces, promotions, a browsable move line, and shareable FEN URLs. Probing and statistics are not implemented yet. See [the design](frontend_design.md) for the remaining phases.

In Play mode, a legal move advances the line. An illegal drag, spare-piece drop, or drag off the board switches to Edit. **Clear** restores the two kings. Use **←/→** or **Home/End** to navigate the line, **F** to flip, **E** to toggle modes, and **W/B** to set the side to move.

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

## GitHub Pages

In the repository’s **Settings → Pages**, set **Source** to **GitHub Actions**. The [workflow](.github/workflows/pages.yml) checks and builds on pushes and pull requests, and deploys `dist/` on `main`.

After the first deploy, open <https://gr-g.github.io/chess-egtb-explorer/> and verify that the board and both kings render and that **Frontend source** links to the deployed commit. Production bundles use relative, content-hashed filenames so assets load under `/chess-egtb-explorer/` and updated pages don't reuse an older bundle from cache.

## License

The frontend’s own code is under the [Unlicense](LICENSE). The built site combines it with GPL-licensed libraries and is distributed under GPL-3.0-or-later. See [THIRD_PARTY.md](THIRD_PARTY.md) for bundled licenses and corresponding source. The site links to the frontend revision that built it.
