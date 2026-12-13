# gg-EGTB frontend design

This document describes the web frontend for probing gg-EGTB, modelled on
[syzygy-tables.info](https://syzygy-tables.info/) and
[op1-tables.info](https://op1-tables.info/), with a few ideas borrowed from
[ChessTB Explorer](https://chesstb-explorer.hf.space/), and backed by the
gg-EGTB API at `https://chess-egtb-production.up.railway.app/`.

- [1. Summary](#1-summary)
- [2. Survey of the reference projects](#2-survey-of-the-reference-projects)
- [3. Browser-only or backend?](#3-browser-only-or-backend)
- [4. Page layout](#4-page-layout)
- [5. Interaction design](#5-interaction-design)
- [6. Presenting outcomes and moves](#6-presenting-outcomes-and-moves)
- [7. Links](#7-links)
- [8. Visual style: "light Qt"](#8-visual-style-light-qt)
- [9. Architecture](#9-architecture)

## 1. Summary

- **Fully static, browser-only app** hosted on GitHub Pages, calling our API
  directly from the browser. This is the op1-tables.info model and it fits
  our API well.
- **Stack**: TypeScript, [chessground](https://github.com/lichess-org/chessground)
  (board), [chessops](https://github.com/niklasf/chessops) (rules, FEN, SAN),
  [snabbdom](https://github.com/snabbdom/snabbdom) (virtual DOM), and esbuild,
  following the op1-tables.info approach. There is no application framework.
- **License**: our own source is under the Unlicense, like the API repository.
  The built bundle includes GPL-3.0-or-later libraries and is therefore
  distributed as GPL-3.0-or-later.
- **Right column**: tabs for _Moves_, _Statistics_ and _About_.
- **Layout**: the syzygy-tables.info two-column layout. The board editor is
  on the left. On the right are an outcome box and up to three titled group
  boxes (winning, drawing and losing moves), followed by links.
- **Additions over syzygy/op1**: explicit Play/Edit modes, back/forward
  navigation along the played line (from ChessTB Explorer), DTC labels
  with conversion types, and links to sibling sites and to our JSON
  endpoints.
- **Removed from syzygy/op1**: swap colours, mirror and shift buttons.
- **Style**: light, close to syzygy-tables.info in structure, but drawn with
  desktop-toolkit idioms (Qt "Fusion" palette, bevelled push buttons,
  titled group boxes, a status bar) instead of flat web cards.

## 2. Survey of the reference projects

|             | syzygy-tables.info                                                                     | op1-tables.info                        | ChessTB Explorer                                                    |
| ----------- | -------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------- |
| Rendering   | Server-side HTML (Python/aiohttp); TS swaps in HTML fragments from `/?fen=…&xhr=probe` | Client-side (snabbdom); static `dist/` | Client-side (React/Vite), served by Flask                           |
| Data source | Lichess API, called by the Python server                                               | Lichess API, called by the browser     | Own Flask API                                                       |
| Hosting     | Own server                                                                             | GitHub Pages (Actions workflow)        | Hugging Face Space (Docker)                                         |
| Board       | chessground + spare pieces                                                             | chessground + spare pieces             | chessground + spare trays, promotion dialog                         |
| Modes       | Edit lock toggle (moves don't switch sides)                                            | Same                                   | Board lock (legal moves only)                                       |
| Navigation  | Browser history (`pushState` per position)                                             | Same                                   | Own move tree, ←/→, wheel, PGN panel, `#fen=` hash (`replaceState`) |
| Move list   | Grouped by WDL, badges coloured by the winning side                                    | Same, plus "Conversion" badges for DTC | Four metric tables                                                  |
| Size        | ~450 LOC TS + ~1800 LOC Python                                                         | ~1300 LOC TS                           | ~4500 LOC JS/JSX                                                    |
| License     | AGPL-3.0+                                                                              | AGPL-3.0+                              | GPL-3.0                                                             |

What we take. These are design ideas, reimplemented from scratch: the
reference sources are AGPL/GPL and are not copied.

- From **op1-tables.info**: the controller and snabbdom view architecture,
  chessground event hooks, spare-piece dragging, the "drop a king moves
  the existing king" rule, hover arrows,
  the space key to play the top move, and GitHub Pages deployment.
- From **syzygy-tables.info**: the light palette, the layout proportions
  and breakpoints, the status heading coloured by the winning side, and
  move badges coloured by the winning side.
- From **ChessTB Explorer**: back/forward along the played line, ←/→ keys,
  a promotion dialog, a compact clickable move line, a response cache so
  stepping back is instant, and the `#fen=` link format (for linking _to_
  it).

What we leave out: swap/mirror/shift buttons, PGN import/export, variations,
Chess960, settings panels, auto-play, and multi-metric tables. Some of these
could be added later.

## 3. Browser-only or backend?

**Browser-only frontend (static files on GitHub Pages).**

Everything the frontend needs is either computable in the browser or
provided by the JSON API:

| Need                                                      | Where it comes from                                       |
| --------------------------------------------------------- | --------------------------------------------------------- |
| Legal moves, move validation, SAN, FEN parsing/printing   | chessops (client)                                         |
| Outcome of the position and of every legal move, with SAN | `GET /query?fen=…`                                        |
| Material selector (e.g. `KP_K`)                           | Computed on the client, with the side to move on the left |
| Canonical table name (e.g. `KPb_K`)                       | `table` in the API response                               |
| Statistics, longest-DTC positions                         | `GET /stats?tables=…`                                     |

syzygy-tables.info needs a server because it renders HTML in Python and
serves its own files (checksums, PGNs, dependency graphs). We have no
equivalent need: our API already _is_ the backend. op1-tables.info shows
that the static model works for exactly this kind of site.

What a dedicated backend would add, and why it isn't worth it:

- **Per-position link previews** (Open Graph thumbnails, as on syzygy) and
  pre-rendered position pages. The static app serves the same HTML for every
  position; these features don't justify running a second service.
- **Hiding or caching the API.** Not needed. The API is public, and an
  in-memory client cache covers repeat probes.
- **Same-origin requests (no CORS).** A one-line header on the API is
  simpler than a proxy.

The other option is to have the Rust API server also serve the static
files (same origin, no CORS). This works, but it couples the frontend's
release cycle to the API deployment. With GitHub Pages hosting, the
frontend can still point at a local API for development (§9.5).

Practical constraints of the static model:

- The API must allow cross-origin `GET`s. The frontend must keep its
  requests _simple_: plain `GET` with no custom headers. That avoids ordinary
  CORS preflights; the API rejects `OPTIONS` with HTTP 405.
- The API limits concurrent work to 8 operations and returns
  `503 server_busy` when it is full. The client retries with backoff and
  does not prefetch.
- On GitHub Pages the app lives under a subpath
  (`https://gr-g.github.io/chess-egtb-explorer/`). Asset URLs are relative,
  and position links preserve the current path rather than pointing to `/?fen=…`.

## 4. Page layout

Two columns at viewport widths of 720 px or more, one column below. The
following sketch is illustrative.

```text
┌──────────────────────────────────────┬──────────────────────────────────────────┐
│ gg-EGTB - Chess Tablebase Explorer   │ ┌ Outcome ───────────────────┐┌ Table ─┐ │
│                                      │ │ [Win]     [Promotion in 9] ││ KPb_K  │ │
│                                      │ │                            ││        │ │
│ [⇅] [▶ Play | ✎ Edit]                │ │ White can force a promotion││        │ │
│ [♔ White | ♚ Black] [✕]              │ │ in 9 plies (5 moves).      ││        │ │
│                                      │ └────────────────────────────┘└────────┘ │
│                                      │                                          │
│   ♚ ♛ ♜ ♝ ♞ ♟        ← spare pieces  │ [ Moves ][ Statistics ][ About ]         │
│ ┌──────────────────────────────┐     │ ┌ Winning moves (2) ───────────────────┐ │
│ │                              │     │ │ g4                 [Promotion in 8]  │ │
│ │                              │     │ │ g3                 [Promotion in 10] │ │
│ │           board              │     │ └──────────────────────────────────────┘ │
│ │                              │     │ ┌ Drawing moves (3) ───────────────────┐ │
│ │                              │     │ │ Kb2                         [Draw]   │ │
│ └──────────────────────────────┘     │ │ Kc2                         [Draw]   │ │
│   ♔ ♕ ♖ ♗ ♘ ♙                        │ │ …                                    │ │
│                                      │ └──────────────────────────────────────┘ │
│ [⏮][◀][▶][⏭]  1. g4 Kh2 2. g5 …      │                                          │
│ FEN [8/8/8/… w - - 0 1] [Apply]      │ ↗ Lichess · Syzygy · op1 · ChessTB       │
│                                      │ { } Raw JSON                             │
├──────────────────────────────────────┴──────────────────────────────────────────┤
│ Ready · 42 ms                       Frontend source · Tablebase project · About │
└─────────────────────────────────────────────────────────────────────────────────┘
```

Left column, top to bottom:

1. Title (returns to the default position on the Moves tab; see §5.2).
2. **Board toolbar**: Flip and Play/Edit in one group; White/Black to move
   and Clear in another. The side-to-move buttons use king icons and hide
   their visible labels at phone widths.
3. Spare pieces for the colour at the top of the board, then the board, then
   spare pieces for the colour at the bottom. The trays are visible but
   disabled in Play mode.
4. **Navigation bar**: first/back/forward/last buttons and a compact,
   clickable SAN move line since the last edit (with the current move
   highlighted).
5. **FEN line edit** with an Apply button (Enter also applies). Unparseable
   text is flagged on the input; a parseable but illegal setup can be edited
   on the board (§5.2).

Right column:

1. **Outcome box**: always visible. It shows the result and a short
   explanation (§6.1). After a successful probe, a separate **Table** box
   to its right shows the table name, which opens Statistics.
2. **Tab bar**: _Moves_ (default), _Statistics_, _About_. Tabs are a
   deviation from syzygy's single scrolling page, but they keep the move
   lists at the top, which matters on short screens, and they fit the
   desktop-toolkit style. The active tab isn't part of the URL; links
   always open on _Moves_.
3. Inside _Moves_: up to three group boxes (winning, drawing, losing;
   empty ones are hidden), then the links (§7).

**Status bar** (bottom edge): probe status and notices on the left
(e.g. `Ready · 42 ms`, `Probing…`, `Castling rights removed.`, or
`Server busy, retrying…`); Frontend source, Tablebase project and About
on the right. It replaces op1's full-page spinner.

On narrow screens (one column) the order is: board column, outcome and
Table boxes, tabs. The board takes the available content width up to
560 px, with no minimum board width. At desktop widths the left column uses
`clamp(280px, min(42vw, 100vh - 260px), 560px)`, capped at half the grid's
width. The board width rounds down to a multiple of 8 px where CSS
`round()` is supported.

## 5. Interaction design

### 5.1 State model

```ts
type Mode = 'play' | 'edit';

interface Line {
  readonly root: Setup; // Starting setup after an edit or FEN load
  readonly moves: readonly NormalMove[];
  readonly sans: readonly string[];
  readonly cursor: number; // Number of moves applied, from 0 to moves.length
}
```

The current position is derived from `line`. Position changes either play a
move, seek within the line, or reset it:

- **play(move)**: if `moves[cursor]` equals the move, increment `cursor`
  (re-walk the existing line). Otherwise truncate at `cursor`, then append
  and increment.
- **reset(setup)**: start a new line with `root = setup`. Used for every
  edit: dragging in Edit mode, spare-piece drops, deletions, Clear, the
  side-to-move buttons when the side changes, and a successful FEN load.
- **seek(cursor)**: move the cursor without changing the stored moves.
  Edits are not undoable through the move line.

### 5.2 Play mode and Edit mode

| Action                                          | Play mode                           | Edit mode                                                |
| ----------------------------------------------- | ----------------------------------- | -------------------------------------------------------- |
| Click or drag a piece to a legal destination    | `play(move)`; side to move switches | Piece moves; **side to move unchanged** (`reset`)        |
| Relocate a piece outside its legal destinations | Not possible                        | Piece moves (`reset`)                                    |
| Drag a piece off the board                      | Not possible                        | Removed                                                  |
| Drop a spare piece                              | Not possible                        | Placed                                                   |
| Drop a spare king                               | Not possible                        | Replaces any existing king of that colour                |
| Pawn reaches last rank by a legal move          | Promotion picker (Q/R/B/N)          | Pawn stays a pawn (the position is invalid until edited) |
| Click a move in the lists                       | `play(move)`                        | `play(move)`; the mode is unchanged                      |
| White/Black to move buttons                     | `reset` if the side changes         | Same                                                     |
| Clear                                           | `reset` to default, switch to Edit  | `reset` to default, stay in Edit                         |

The default is `4k3/8/8/8/8/8/8/4K3 w - - 0 1`: only the kings, on e1
and e8, with White to move and no castling rights. First load without a
FEN, the title, and Clear all use this setup in Edit mode. The title and
Clear both start a new line and preserve the board orientation.

Applying invalid FEN text keeps the draft in the input with an error and
leaves the board, line, URL and probe unchanged. Variant-specific FEN data
is not accepted. A parseable standard-chess setup replaces the line: a
locally legal position enters Play, and a locally illegal setup enters Edit
for repair and is not probed. At startup, invalid shared FEN text is shown
with the same input error and the board falls back to the default setup.

Chessground uses free movement in Edit mode only. In Play mode the side to
move can click or drag a piece to a destination supplied by chessops; the
board shows destination dots and the controller checks legality before
committing a move. In Edit mode a drag changes only the requested squares
(even for pawn moves). The controller handles spare drops separately and
uses the board's `change` event to detect deletions.

**Promotion overlay.** Four square buttons aligned with the promotion file,
extending inward from the destination square in either orientation. While
the picker is open, board input and position-changing shortcuts are disabled.
Focus moves to the first choice and stays in the dialog. Selecting a piece
commits one legal move. Escape or a backdrop click cancels and restores the
board from the unchanged line without changing the URL or restarting the
probe. Focus returns to the board on close.

Castling rights are not supported by the tablebase. They are dropped when a
FEN is applied (with a status-bar notice), and `autoCastle` is off.
En passant squares produced by legal double pushes are kept. The API
ignores them unless an en passant capture is legal. Board and side-to-move
edits clear the en passant square; FEN loads retain the supplied square for
validation (a square rejected by chessops makes the setup invalid). Halfmove
and fullmove counters are normalized to `0 1`; the fifty-move rule does not
apply.

### 5.3 Keyboard and mouse

| Key        | Action                                          |
| ---------- | ----------------------------------------------- |
| ← / →      | Back / forward                                  |
| Home / End | Start / end of line                             |
| Space      | Play the top move while the Moves tab is active |
| F          | Flip board                                      |
| E          | Toggle Play/Edit                                |
| W / B      | White / Black to move                           |
| Esc        | Close the promotion picker                      |

Global shortcuts defer to focused controls: ignore input fields, leave Space
to focused buttons and links, and leave arrows and Home/End to the tab list.
While the promotion picker is open, Escape cancels it and the other global
shortcuts are disabled. Hovering or focusing a current move draws its
arrow on the board.

### 5.4 URL

A position link uses `?fen=<FEN with spaces as _>`, as accepted by
syzygy-tables.info and op1-tables.info. A line link adds `&moves=` with UCI
moves separated by underscores (including promotion suffixes such as
`e7e8q`). Its FEN describes the starting position. Opening a line shows
that position with the full move list loaded; only the position being
viewed is probed. If any move is invalid, the app discards the whole move
list and shows a notice rather than keeping a partial line.

The address uses `history.replaceState`. It keeps the entire line while
stepping through it and updates on a new move or branch. Editing or
loading a new FEN starts a fresh line. The FEN field and the external
position links always use the position under the cursor, not the start
of the line (the FEN field may contain an unapplied draft). The app does not
add a browser history entry for each move; use the line controls to step back.

### 5.5 Validation before probing

The client skips probes for invalid setups and positions with more than
8 pieces. Other failures are reported from the API or network:

| Condition                                                               | Feedback                                                                                                                                                        |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| chessops `IllegalSetup.Empty / Kings / OppositeCheck / PawnsOnBackrank` | "Invalid position" + specific reason (as op1)                                                                                                                   |
| Invalid en passant square                                               | "Invalid position: Invalid en passant square."                                                                                                                  |
| More than 8 pieces                                                      | "Not covered: the tablebase supports up to 8 pieces."                                                                                                           |
| API `invalid_fen` / `invalid_position`                                  | "Invalid FEN" / "Invalid position"                                                                                                                              |
| API `unsupported_position`                                              | Show the API's reason                                                                                                                                           |
| API `table_unavailable`                                                 | "Required tablebase data is unavailable."                                                                                                                       |
| HTTP 503 with API code `server_busy`                                    | Status bar "Server busy, retrying…"; retries after 0.5 s, 1 s and 2 s. If still busy, the outcome box says "The tablebase server is busy." with a Retry button. |
| Network error / unrecognized API error                                  | "Could not load tablebase data." Retry is available for network errors and HTTP 5xx.                                                                            |
| Invalid success response                                                | "The server returned an invalid tablebase response."                                                                                                            |

Unusual checks (e.g. triple check) are not rejected solely because the
position could not arise from normal play.

## 6. Presenting outcomes and moves

All API outcomes are from the perspective of the side to move _in the
position they describe_. For moves, that is the side to move _after_ the
move. So a winning move has `category: "loss"`. `dtc` is in plies,
positive for wins and negative for losses.

### 6.1 Outcome box

| Case                               | Heading                                       | Detail line                                                                                    |
| ---------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Win, `dtc = n`                     | **Win** (badge in the winning side's colour)  | "[Winning colour] can force checkmate / a capture / a promotion in _n_ plies (_⌈n/2⌉_ moves)." |
| Loss, `dtc = -n`                   | **Loss** (badge in the winning side's colour) | "[Winning colour] can force … in _n_ plies (_⌊n/2⌋_ moves)."                                   |
| Checkmate (`checkmate`, `dtc = 0`) | **Loss** + Checkmate                          | "[Winning colour] wins."                                                                       |
| Stalemate                          | **Draw** + Stalemate                          | "[Side that just moved] has stalemated [side to move]."                                        |
| Insufficient material              | **Draw** + Insufficient material              | "Checkmate is impossible."                                                                     |
| Draw                               | **Draw**                                      | "Neither side can force a win."                                                                |

The winner is the side to move for a win, and the opposite side for a
loss or checkmate. Nonterminal wins and losses with a known conversion
also get a distance badge (e.g. `Promotion in 9`). Without a DTC or
conversion type, the detail says the winner can force a win. "Moves"
counts the winning side's moves; DTC counts plies. The parenthetical is
omitted when it would say zero moves (an immediate conversion by the losing
side). When the losing side makes the conversion
(even DTC for a win, odd DTC for a loss), the detail specifies a capture of
one of the winner's own pieces or a promotion of the loser's pawn, and ends
with "to reach a winning position." The DTC tooltip explains that the winner
minimizes plies to a conversion that preserves the win, while the loser
maximizes them. At equal distance wins prefer checkmate, then capture,
then promotion; losses reverse that preference. The fifty-move rule is ignored.

The separate **Table** box shows the canonical table name (e.g. `KPb_K`)
without a piece count. The table name opens Statistics; at the default
FEN, that tab shows piece-count records instead (§6.3).

### 6.2 Move groups

Moves are split into three group boxes with titles and counts: "Winning
moves (2)", "Drawing moves (3)", "Losing moves (5)". The API already sorts
moves best-first for the side to move, so the client keeps the API order
inside each group. Decisive moves normally show the conversion type and
any applicable distance, not the group label. Badge colours follow
syzygy/op1: white if White wins after the move, black if Black wins, and
grey for draws.

Badge text, with `d = |dtc|` of the move's successor:

| Group   | Condition                      | Badge                                           |
| ------- | ------------------------------ | ----------------------------------------------- |
| Winning | `checkmate`                    | `Checkmate`                                     |
| Winning | `conversion`, SAN contains `x` | `Capture`                                       |
| Winning | `conversion`, otherwise        | `Promotion`                                     |
| Winning | otherwise                      | `Mate in d` / `Capture in d` / `Promotion in d` |
| Drawing | `stalemate`                    | `Stalemate`                                     |
| Drawing | `insufficient_material`        | `Insufficient material`                         |
| Drawing | otherwise                      | `Draw`                                          |
| Losing  | `conversion`, SAN contains `x` | `Capture`                                       |
| Losing  | `conversion`, otherwise        | `Promotion`                                     |
| Losing  | otherwise                      | `Mate in d` / `Capture in d` / `Promotion in d` |

For a decisive move that is neither checkmate nor an immediate conversion,
the badge falls back to `Win` or `Loss` if the successor lacks a DTC or
conversion type.

A capturing promotion is classed as a capture, as in the tablebase. For
winning and losing conversion moves, the successor's distance refers to
the next phase and goes in the tooltip instead ("Capture; then mate in
12 plies"). Checkmate is shown directly; drawing badges stay as above.

**Distance convention.** When a badge shows a distance, it is in plies
_after_ this move (the successor's `|dtc|`); say so in its tooltip. For a
best move that does not convert, that is one ply less than the outcome
box (9 plies in the box, "Promotion in 8" on the move). An immediate
capture or promotion instead starts a new phase.

The top enabled move gets a "Play top move (Space)" hint, alongside any
distance information in its tooltip. The shortcut plays the first move in
the API response.

### 6.3 Statistics tab

For a non-default position, Statistics waits for a successful probe, then
loads `/stats?tables=<table>` and `/stats?tables=<material>` in order while
the tab is active. It loads only one selector if they are identical, and
reuses cached responses. The response has `selected_tables`,
`available_tables`, `index_range`, and `totals`. An incomplete selection
can return HTTP 200 with `totals: null`; the tab shows how many tables
have stats rather than displaying missing totals as zero.

When `totals` is present, it supplies:

- `win`, `draw`, and `loss` counts and percentages over `unique_positions`
  (no percentages if there are no positions). The tab labels wins and
  losses by colour relative to the side to move in the current position.
- `longest_dtc_win` and `longest_dtc_loss`, arrays of `{ epd, ply, table }`.
  Each record shows the distance and links to its position if parseable.
- `bytes` and `num_frames`, shown alongside a link to the raw JSON.

At the default FEN (§5.2), _Statistics_ instead loads `/stats?tables=N`
for 3, 4, 5 and 6 pieces without waiting for a position probe. It shows only
the longest wins for each piece count, not aggregate outcome counts. Each
record shows a chip with its table name before the EPD if available.
Opening a record loads its position as a new line and switches to Moves.

### 6.4 About tab

A short description of DTC and conversion types, public API coverage (tables
generated for up to 6 pieces, including kings and pawns; no castling rights;
no fifty-move rule), and links to the frontend source, the tablebase README
and third-party licensing information.

## 7. Links

Position links use the current board FEN (spaces replaced by `_`), and
statistics links use a table, material, or piece-count selector:

| Link               | URL                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Frontend source    | `https://github.com/gr-g/chess-egtb-explorer`, with `/tree/<sha>` in deployment builds (status bar and About; §9.5) |
| Tablebase project  | `https://github.com/gr-g/chess-egtb` (status bar; About links to `#readme`)                                         |
| Licenses           | `THIRD_PARTY.md` at the deployed revision, or `HEAD` in local builds (About)                                        |
| Lichess analysis   | `https://lichess.org/analysis/standard/<fen>`                                                                       |
| syzygy-tables.info | `https://syzygy-tables.info/?fen=<fen>`                                                                             |
| op1-tables.info    | `https://op1-tables.info/?fen=<fen>`                                                                                |
| ChessTB Explorer   | `https://chesstb-explorer.hf.space/#fen=<fen>`                                                                      |
| API: this position | `<api>/query?fen=<fen>`                                                                                             |
| API: statistics    | `<api>/stats?tables=<selector>` for each section of the Statistics tab (table, material, or piece count)            |

The external links appear in one row under the move lists (↗ icon). The
position's Raw JSON link appears in a separate row (`{ }` icon). The
external position links are hidden for locally invalid setups and when the
API returns `invalid_fen` or `invalid_position`; the Raw JSON link remains
available. Each section of the Statistics tab has its own Raw JSON link.
External position and raw API links open in a new tab.

## 8. Visual style: "light Qt"

The goal is syzygy-tables.info's calm, light, information-first page,
rendered with the vocabulary of a classic desktop toolkit (Qt's Fusion
style) instead of today's flat cards. We use real CSS on real HTML
elements, with no images of widgets and no fake window chrome (title bars,
close buttons). The desktop feel comes from bevels, frames, group boxes
and a status bar.

### 8.1 Palette (Fusion light)

| Token                 | Value                            | Use                                                  |
| --------------------- | -------------------------------- | ---------------------------------------------------- |
| `--window`            | `#efefef`                        | Page background                                      |
| `--base`              | `#ffffff`                        | Inputs, list rows, board frame                       |
| `--alt-base`          | `#f7f7f7`                        | Alternating list rows                                |
| `--text`              | `#1e1e1e`                        | Text                                                 |
| `--text-disabled`     | `#757575`                        | Disabled / stale content                             |
| `--mid`               | `#b8b8b8`                        | Frame and button borders                             |
| `--dark`              | `#8f8f8f`                        | Pressed button borders                               |
| `--highlight`         | `#308cc6`                        | Focus ring                                           |
| `--selection`         | `#206996`                        | Selected or hovered rows; dark enough for white text |
| `--highlighted-text`  | `#ffffff`                        | Text on highlight                                    |
| `--draw-bg`           | `#757575`                        | Draw badges (syzygy)                                 |
| white/black win badge | `#fff`/`#000` with a 1 px border | As syzygy                                            |

Board: Lichess "brown" squares (`#f0d9b5` / `#b58863`) and cburnett pieces,
as on syzygy. The board sits in a 1 px sunken frame.

### 8.2 Widgets

- **Push buttons**: vertical gradient `#fdfdfd → #e7e7e7`, 1 px `--mid`
  border, 3 px radius, 1 px white inner highlight on top. Hover lightens
  the gradient. Pressed or checked buttons are _sunken_: an inset shadow,
  a darker gradient and a `--dark` border. Exclusive groups
  (White/Black, Play/Edit) are joined button strips, like `QButtonGroup`.
- **Tool buttons** (flip, clear, navigation): icon-only and flat until
  hovered, as in a `QToolBar`. Icons are small inline SVGs, which avoids
  the icon-font dependency of syzygy/op1.
- **Line edit** (FEN): white, 1 px inset border, a `--highlight` focus
  ring, and a red border when invalid.
- **Group boxes**: `<fieldset>` + `<legend>`, which map directly to
  `QGroupBox`, with the title set into the top frame line. Rows are
  `QListView`-like: alternating backgrounds, `--selection` background with
  white text on hover/focus, and the badge right-aligned.
- **Tabs**: `QTabWidget`-like raised tabs. The selected tab merges into
  the panel below it. Left/Right wraps inside the tab strip and Home/End
  selects the first/last tab.
- **Status bar**: a bottom strip with a top border, small text and
  separators between sections, as in `QStatusBar`.
- **Loading**: no spinner. Show `Probing…` immediately and keep the
  previous results visible to avoid layout jumps. Disable stale move
  buttons, hover/focus arrows, the Space shortcut, and the stale table-name link
  immediately. Dim stale content only after 150 ms to avoid flicker on
  fast probes. On a validation or probe failure, replace the stale result
  with the error state.
- **Typography**: `system-ui, "Segoe UI", "Noto Sans", Cantarell, sans-serif`
  at 13 px (Qt's ~9 pt default). Tabular numerals in badges. SAN in the
  UI font, FEN in a monospace font.

## 9. Architecture

### 9.1 Repository layout

```text
chess-egtb-explorer/
  LICENSE                 # Unlicense (our source)
  THIRD_PARTY.md          # bundled components, their licenses; bundle is GPL-3.0-or-later
  package.json            # chessground, chessops, snabbdom; dev: esbuild, typescript, prettier
  tsconfig.json
  src/
    main.ts               # bootstraps snabbdom patch loop
    ctrl.ts               # Controller: editor state, actions, Chessground wiring
    line.ts               # line model: playMove(), newLine(), seek(), currentSetup()
    api.ts                # typed client: query(), stats(), error mapping, retry, cache
    probe.ts              # active probe, stale result, retry, status and timing
    present.ts            # pure: outcome text, move grouping, badge labels, material key
    links.ts              # pure: external and API URLs
    statistics.ts         # statistics selectors, requests, and per-section state
    tabs.ts               # tab names and keyboard navigation
    url.ts                # FEN and line parsing and serialization
    keys.ts               # global keyboard shortcuts
    view/
      board.ts            # toolbar, spares, board, line navigation, FEN, promotion
      probe.ts            # outcome, move groups, position links, status text
      tabs.ts             # tab strip and panels
      statistics.ts       # statistics sections and record links
      about.ts            # description, coverage, project and license links
  css/
    style.css             # tokens + Qt-style widgets + layout
    # chessground's base, brown and cburnett CSS (from its npm package's
    # assets/) are imported by style.css and bundled by esbuild
  index.html              # HTML shell and status bar
  scripts/build.mjs       # esbuild and static files
  dist/                   # generated HTML, content-hashed bundles, and license notices
  .github/workflows/pages.yml
```

`line`, `present`, `links`, `url`, and `tabs` separate logic from the DOM.
`main.ts` assembles the two columns and updates the status bar; the view
modules render the controls and results.

### 9.2 Data flow

```mermaid
flowchart TD
    U[User input: board, buttons, keys, move list] --> C[Controller actions]
    C --> L[Line model: root, moves, cursor]
    L --> URL[Replace URL with root FEN and full move line]
    L --> P[Current setup]
    P --> G[Sync Chessground]
    P --> V{Valid for probing?}
    V -- no --> E[Client-side error message]
    V -- yes --> A[api.query with AbortController]
    A --> K{In cache?}
    K -- yes --> R[Probe result]
    K -- no --> N[fetch /query]
    N --> R
    R --> PR[present: outcome text, groups, badges]
    PR --> VW[snabbdom view redraw]
    E --> VW
```

Each position change cancels the previous query and its retry timer. Probe
and Statistics guard completion by request identity so an old result, error,
or retry cannot replace newer state. Statistics cancels pending work when
its scope changes or the user leaves the tab. The probe retains the previous
ready result only for the stale display described in §8.2.

### 9.3 API client

```ts
interface Outcome {
  checkmate: boolean;
  stalemate: boolean;
  insufficient_material: boolean;
  dtc: number | null;
  dtc_type: 'checkmate' | 'capture' | 'promotion' | null;
  category: 'win' | 'draw' | 'loss';
  table: string;
}
interface QueryResponse extends Outcome {
  moves: MoveInfo[];
}
interface MoveInfo extends Outcome {
  uci: string;
  san: string;
  conversion: boolean;
}
interface StatsResponse {
  selected_tables: number;
  available_tables: number;
  index_range: number;
  totals: StatsTotals | null;
}

interface StatsTotals {
  bytes: number;
  num_frames: number;
  unique_positions: number;
  win: number;
  draw: number;
  loss: number;
  longest_dtc_win: DtcRecord[];
  longest_dtc_loss: DtcRecord[];
}

interface DtcRecord {
  epd: string;
  ply: number;
}
```

The client validates successful JSON responses at runtime. Failures are
reported as `ApiError` (an `Error` with `code` and `retry` fields), except
aborted requests, which propagate cancellation. Fetch requests reject
redirects.

### 9.4 Caching

There are two in-memory LRU caches, each capped at 500 successful
responses. Queries are keyed by the first four FEN fields with normalized
whitespace; statistics are keyed by selector. The app does not prefetch
on hover.

### 9.5 Configuration and development

- `api.ts` defines the public API base. For development, serve the frontend
  locally and open it with `?api=http://127.0.0.1:44348` to use
  `chess-egtb-server`. The frontend accepts only HTTP(S) loopback overrides
  without credentials and preserves the query parameter as the line changes.
  Don't rely on a hosted HTTPS build reaching a local HTTP API.
- See the [development instructions](README.md#development) for the Node
  version, commands, and local server. `npm run watch` rebuilds JS and CSS
  with stable filenames; restart it or rebuild after changes to the HTML
  shell or notices. Production builds use content-hashed filenames and
  include the third-party notices and license texts.
- The build uses a valid `GITHUB_SHA` to link to the exact source revision;
  without it, the link points to the repository. CI checks formatting and
  types, runs the tests, and builds on pushes, pull requests, and manual runs.
  It deploys `dist/` to GitHub Pages only for non-PR runs on `main`.
