# gg-EGTB Explorer

A static browser frontend for the [gg-EGTB chess endgame tablebase](https://github.com/gr-g/chess-egtb).
The first milestone is a read-only board showing the default king-vs-king position. It does not call the API yet.
See [the design](frontend_design.md) for the board editor, probing, and statistics plan.

## Development

Use the Node.js version in [`.nvmrc`](.nvmrc), for example with `nvm install && nvm use`.

```sh
npm ci
npm run format:check
npm run typecheck
npm run build
python3 -m http.server --bind 127.0.0.1 --directory dist 8000
```

Open <http://127.0.0.1:8000/>. Use `npm run watch-js` and `npm run watch-css` in separate terminals to rebuild bundles as you edit. Rerun `npm run build` after editing `index.html` or the notices.

## GitHub Pages

In the repository’s **Settings → Pages**, set **Source** to **GitHub Actions**. The [workflow](.github/workflows/pages.yml) checks and builds on pushes and pull requests, and deploys `dist/` on `main`.

After the first deploy, open <https://gr-g.github.io/chess-egtb-explorer/> and verify that the board and both kings render and that **Frontend source** links to the deployed commit. CSS and JavaScript use relative URLs so they load under `/chess-egtb-explorer/`.

## License

The frontend’s own code is under the [Unlicense](LICENSE). The built site combines it with GPL-licensed libraries and is distributed under GPL-3.0-or-later. See [THIRD_PARTY.md](THIRD_PARTY.md) for bundled licenses and corresponding source. The site links to the frontend revision that built it.
