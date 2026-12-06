# gg-EGTB frontend: design and implementation plan

Status: design agreed (see [§12](#12-decisions)). The API changes in §4.1 and
§4.2 are implemented in the sibling `chess-egtb` repository and verified
on Railway. This frontend lives in
`gr-g/chess-egtb-explorer` and will be served at
`https://gr-g.github.io/chess-egtb-explorer/`.

This document proposes a web frontend for probing gg-EGTB, modelled on
[syzygy-tables.info](https://syzygy-tables.info/) and
[op1-tables.info](https://op1-tables.info/), with a few ideas borrowed from
[ChessTB Explorer](https://chesstb-explorer.hf.space/), and backed by the
gg-EGTB API at `https://chess-egtb-production.up.railway.app/`.

- [1. Summary](#1-summary)
- [2. Survey of the reference projects](#2-survey-of-the-reference-projects)
- [3. Browser-only or backend?](#3-browser-only-or-backend)
- [4. Required API changes](#4-required-api-changes)
- [5. Page layout](#5-page-layout)
- [6. Interaction design](#6-interaction-design)
- [7. Presenting outcomes and moves](#7-presenting-outcomes-and-moves)
- [8. Links](#8-links)
- [9. Visual style: "light Qt"](#9-visual-style-light-qt)
- [10. Architecture](#10-architecture)
- [11. Implementation plan](#11-implementation-plan)
- [12. Decisions](#12-decisions)

## 1. Summary

- **Fully static, browser-only app** hosted on GitHub Pages, calling our API
  directly from the browser. This is the op1-tables.info model and it fits
  our API well. It requires two API changes, now implemented: an
  `Access-Control-Allow-Origin` header and the table name of the probed
  position in the response.
- **Stack**: TypeScript, [chessground](https://github.com/lichess-org/chessground)
  (board), [chessops](https://github.com/niklasf/chessops) (rules, FEN, SAN),
  [snabbdom](https://github.com/snabbdom/snabbdom) (virtual DOM), and esbuild,
  the same as op1-tables.info. No framework, no runtime dependencies beyond
  these.
- **License**: our own source is under the Unlicense, like the API repository.
  The built bundle includes GPL-3.0-or-later libraries and is therefore
  distributed as GPL-3.0-or-later. To keep this split, no code is copied
  from the AGPL reference sites (§12.1).
- **Right column**: tabs for *Moves*, *Statistics* and *About*.
- **Layout**: the syzygy-tables.info two-column layout. The board editor is
  on the left. On the right are an outcome box and up to three titled group
  boxes (winning, drawing and losing moves), followed by links.
- **Additions over syzygy/op1**: explicit Play/Edit modes with automatic
  switching to Edit, back/forward navigation along the played line (from
  ChessTB Explorer), DTC labels with conversion types, and links to
  sibling sites and to our JSON endpoints.
- **Removed from syzygy/op1**: swap colours, mirror and shift buttons.
- **Style**: light, close to syzygy-tables.info in structure, but drawn with
  desktop-toolkit idioms (Qt "Fusion" palette, bevelled push buttons,
  titled group boxes, a status bar) instead of flat web cards.

## 2. Survey of the reference projects

| | syzygy-tables.info | op1-tables.info | ChessTB Explorer |
|---|---|---|---|
| Rendering | Server-side HTML (Python/aiohttp); TS swaps in HTML fragments from `/?fen=…&xhr=probe` | Client-side (snabbdom); static `dist/` | Client-side (React/Vite), served by Flask |
| Data source | Lichess API, called by the Python server | Lichess API, called by the browser | Own Flask API |
| Hosting | Own server | GitHub Pages (Actions workflow) | Hugging Face Space (Docker) |
| Board | chessground + spare pieces | chessground + spare pieces | chessground + spare trays, promotion dialog |
| Modes | Edit lock toggle (moves don't switch sides) | Same | Board lock (legal moves only) |
| Navigation | Browser history (`pushState` per position) | Same | Own move tree, ←/→, wheel, PGN panel, `#fen=` hash (`replaceState`) |
| Move list | Grouped by WDL, badges coloured by the winning side | Same, plus "Conversion" badges for DTC | Four metric tables |
| Size | ~450 LOC TS + ~1800 LOC Python | ~1300 LOC TS | ~4500 LOC JS/JSX |
| License | AGPL-3.0+ | AGPL-3.0+ | GPL-3.0 |

What we take. These are design ideas, reimplemented from scratch: the
reference sources are AGPL/GPL and are not copied (§12.1).

- From **op1-tables.info**: the architecture (a controller class, a
  snabbdom `view` function, a promise-plus-settled-value helper for
  pending requests, chessground event hooks), the spare-piece drag
  behaviour, the "drop a king moves the existing king" rule, hover arrows,
  the space key to play the top move, and GitHub Pages deployment.
- From **syzygy-tables.info**: the light palette, the layout proportions
  and breakpoints, the status heading coloured by the winning side, and
  move badges coloured by the winning side.
- From **ChessTB Explorer**: back/forward along the played line, ←/→ keys,
  a promotion dialog, a compact clickable move line, a response cache so
  stepping back is instant, and the `#fen=` link format (for linking *to*
  it).

What we leave out: swap/mirror/shift buttons, PGN import/export, variations,
Chess960, settings panels, auto-play, and multi-metric tables. Some of these
could be added later (see §11, phase 7), but none are needed for a first
version.

## 3. Browser-only or backend?

**Recommendation: browser-only (static files on GitHub Pages).**

Everything the frontend needs is either computable in the browser or
provided by the JSON API:

| Need | Where it comes from |
|---|---|
| Legal moves, move validation, SAN, FEN parsing/printing | chessops (client) |
| Outcome of the position and of every legal move, with SAN | `GET /query?fen=…` |
| Material key (e.g. `KP_K`) | Trivial to compute on the client |
| Canonical table name (e.g. `KPb_K`) | `table` in the API response (§4) |
| Statistics, longest-DTC positions | `GET /stats?tables=…` |

syzygy-tables.info needs a server because it renders HTML in Python and
serves its own files (checksums, PGNs, dependency graphs). We have no
equivalent need: our API already *is* the backend. op1-tables.info shows
that the static model works for exactly this kind of site.

What a dedicated backend would add, and why it isn't worth it:

- **Per-position link previews** (OpenGraph thumbnails, as on syzygy) and
  SEO-friendly HTML. These are nice-to-have and can't be done with static
  hosting, but they don't justify running a second service.
- **Hiding or caching the API.** Not needed. The API is public, and browser
  caching plus an in-memory client cache cover repeat probes.
- **Same-origin requests (no CORS).** A one-line header on the API is
  simpler than a proxy.

The other option is to have the Rust API server also serve the static
files (same origin, no CORS). This works, but it couples the frontend's
release cycle to the API deployment. With GitHub Pages hosting, the
frontend can still point at a local API for development (§10.5).

Practical constraints of the static model:

- The API must allow cross-origin `GET`s (§4.1). The frontend must keep its
  requests *simple*: plain `GET` with no custom headers. Then browsers never
  send a CORS preflight, and the API's 405 response to `OPTIONS` doesn't
  matter.
- The API limits concurrent work to 8 operations and returns
  `503 server_busy` when it is full. The client must retry with backoff and
  must avoid speculative requests (no prefetch on hover by default).
- On GitHub Pages the app lives under a sub-path
  (`https://gr-g.github.io/chess-egtb-explorer/`), so all URLs must be
  relative. op1 uses an absolute `'/?fen='`, which would break here. A
  custom domain would remove this concern.

## 4. Required API changes

§4.1 and §4.2 are implemented in `../chess-egtb/src/bin/server.rs`, with
server tests and a README update. They take effect on Railway when a build
containing those changes is deployed. §4.3 is not implemented.

### 4.1 CORS header (implemented)

Every response carries `Access-Control-Allow-Origin: *`. With only simple
`GET` requests, this one header is enough. A few lines of `axum`
middleware avoid adding `tower-http`:

```rust
async fn allow_any_origin(request: Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    response.headers_mut().insert(
        header::ACCESS_CONTROL_ALLOW_ORIGIN,
        HeaderValue::from_static("*"),
    );
    response
}
```

The middleware also covers error responses (including the 404 fallback
and URI-too-long rejections). Without the header, the browser would hide
the JSON error body and the frontend couldn't show a meaningful message.

### 4.2 Table name in probe responses (implemented)

Every outcome in `/query` and `/outcome` has a `"table"` field (e.g.
`"KPb_K"`), computed with `TableId::from_position`. This includes each
move entry, which names its successor's table, so the frontend can show
where a capture or promotion leads. The frontend needs it for the
"stats for this table" link and the statistics view. Computing it on the
client would mean porting the pawn-file canonicalization from
`src/table_id.rs` (reflection rules, `o` markers), which is fragile
duplication. For example, a white pawn on g2 with white to move belongs
to `KPb_K`, not `KPg_K`.

The oriented material key (`KP_K`: side to move first, KQRBNP order) is
easy to compute on the client and doesn't need an API field.

### 4.3 Cache headers (optional)

Probe and stats results for a given table set never change, so
`Cache-Control: public, max-age=86400` (or longer) would let the browser
answer repeat probes without touching the server. Lower priority than the
client-side cache (§10.4).

## 5. Page layout

Two columns at ≥ 720 px wide (syzygy breakpoints), one column below.

```text
┌──────────────────────────────────────┬───────────────────────────────────────────┐
│ gg-EGTB                              │ ┌ Outcome ─────────────────────────────┐ │
│ Chess endgame tablebase · DTC        │ │ [Win]                     KPb_K   3♟ │ │
│                                      │ │ White can force a promotion          │ │
│ [⇅] │[White to move|Black to move]│  │ │ in 9 plies (5 moves).                │ │
│     │[ Play | Edit ]│ [✕ Clear]      │ └──────────────────────────────────────┘ │
│                                      │                                           │
│   ♚ ♛ ♜ ♝ ♞ ♟        ← spare pieces  │ [ Moves ][ Statistics ][ About ]          │
│ ┌──────────────────────────────┐     │ ┌ Winning moves (2) ───────────────────┐ │
│ │                              │     │ │ g4                 [Promotion in 8]  │ │
│ │                              │     │ │ g3                 [Promotion in 10] │ │
│ │           board              │     │ └──────────────────────────────────────┘ │
│ │                              │     │ ┌ Drawing moves (3) ───────────────────┐ │
│ │                              │     │ │ Kb2                         [Draw]   │ │
│ └──────────────────────────────┘     │ │ Kc2                         [Draw]   │ │
│   ♔ ♕ ♖ ♗ ♘ ♙                        │ │ …                                    │ │
│                                      │ └──────────────────────────────────────┘ │
│ [⏮][◀][▶][⏭]  1. g4 Kh2 2. g5 …     │                                           │
│ FEN [8/8/8/8/8/2K5/6P1/7k w - - 0 1 ][Apply] │ ↗ lichess · syzygy · op1 · ChessTB    │
│                                      │ { } query · stats KPb_K · stats KP_K     │
├──────────────────────────────────────┴───────────────────────────────────────────┤
│ Ready · 42 ms                            GitHub · About · API: chess-egtb-…app   │
└──────────────────────────────────────────────────────────────────────────────────┘
```

Left column, top to bottom:

1. Title (returns to the default position on the Moves tab; see §6.2).
2. **Board toolbar**: flip; White/Black to move (exclusive pair); Play/Edit
   (exclusive pair); Clear.
3. Spare pieces for the colour at the top of the board, then the board, then
   spare pieces for the colour at the bottom.
4. **Navigation bar**: first/back/forward/last buttons and a compact,
   clickable SAN move line since the last edit (horizontally scrollable,
   with the current move highlighted).
5. **FEN line edit** with an Apply button (Enter also applies). Unparseable
   text is flagged on the input; a parseable but illegal setup can be edited
   on the board (§6.2).

Right column:

1. **Outcome box**: always visible. It shows the result, a one-line
   explanation (§7.1), and the table name as a chip that links to its
   statistics.
2. **Tab bar**: *Moves* (default), *Statistics*, *About*. Tabs are a
   deviation from syzygy's single scrolling page, but they keep the move
   lists at the top, which matters on short screens, and they fit the
   desktop-toolkit style. The active tab isn't part of the URL; links
   always open on *Moves*.
3. Inside *Moves*: up to three group boxes (winning, drawing, losing;
   empty ones are hidden), then the links (§8).

**Status bar** (bottom edge): a transient message on the left
(`Ready · 42 ms`, `Probing…`, `Switched to Edit mode: Ng1–g5 is not a
legal move`, `Server busy, retrying…`), and persistent links on the right
(GitHub, About, API host). It replaces op1's full-page spinner and is the
main place for non-blocking feedback.

On narrow screens (one column) the order is: board column, outcome box,
tabs. The board takes the available content width up to 560 px, with no
minimum that can cause horizontal overflow. At desktop widths, use
`clamp(280px, min(42vw, 100vh - 260px), 560px)`, capped at the available
column width. Round down to a multiple of 8 px where practical.

## 6. Interaction design

### 6.1 State model

```ts
type Mode = 'play' | 'edit';

interface Line {
  root: Setup;      // position after the last edit / FEN load
  moves: Move[];    // moves played from root
  sans: string[];   // SAN for display
  cursor: number;   // 0..moves.length; current position = root + moves[0..cursor)
}
```

The current position is always derived from `line`, so there is exactly one
source of truth. Every user action maps to one of two operations:

- **play(move)**: if `moves[cursor]` equals the move, increment `cursor`
  (re-walk the existing line). Otherwise truncate at `cursor`, then append
  and increment. This matches ChessTB Explorer.
- **reset(setup)**: start a new line with `root = setup`. Used for every
  edit: dragging in Edit mode, spare-piece drops, deletions, Clear, the
  side-to-move buttons, and Apply FEN.

Back/forward only move `cursor`. Edits are not undoable through
back/forward. This keeps the model trivial and matches the explorer.
Undoable edits (snapshot history) are possible later, but the move line
display would then have to show non-move entries.

### 6.2 Play mode and Edit mode

| Action | Play mode | Edit mode |
|---|---|---|
| Drag a piece along a legal move | `play(move)`; side to move switches | Piece moves; **side to move unchanged** (`reset`) |
| Drag a piece along a non-legal move | Applied as an edit; **switch to Edit mode** with a status-bar notice | Piece moves (`reset`) |
| Drag a piece off the board | Removed; switch to Edit mode | Removed |
| Drop a spare piece | Placed; switch to Edit mode | Placed |
| Drop a king | Existing king of that colour is moved (syzygy/op1 rule) | Same |
| Pawn reaches last rank by a legal move | Promotion picker (Q/R/B/N) | Pawn stays a pawn (the position is invalid until edited) |
| Click a move in the lists | `play(move)` | `play(move)`; the mode is unchanged |
| White/Black to move buttons | `reset` with that side to move | Same |
| Clear | `reset` to default, stay in Play | `reset` to default, switch to Play |

The default is `4k3/8/8/8/8/8/8/4K3 w - - 0 1`: only the kings, on e1
and e8, with White to move and no castling rights. First load without a
FEN, the title, and Clear all use this setup. Clear starts a new line and
preserves the board orientation.

Applying a FEN that cannot be parsed keeps the draft in the input with an
error and leaves the board, line, URL and probe unchanged. A parseable
setup replaces the line: a locally legal position enters Play, and a
locally illegal setup enters Edit for repair and is not probed. Use the
same parsing rules at startup; for an unparseable shared FEN, show the
error and fall back to the default board.

Outside the promotion picker, Chessground uses `movable.free = true` so
non-legal drags are possible. In Play mode it also shows destination dots
(`showDests`). Legal-move detection happens in the `move` event, as on
syzygy/op1. The `change` event handles other user edits by comparing the
board with the current setup; controller-driven synchronization and a
pending promotion must not be interpreted as edits.

**Promotion overlay.** Follow `../maia-local/promotion.js`: four square
buttons aligned with the promotion file, extending inward from the
destination square in either orientation. The author has approved adapting
their overlay code here if useful. Render it from pending promotion state in the board view.
Freeze board input and position-changing shortcuts, focus the first
choice, and commit exactly one legal move only when a piece is selected.
Escape or a backdrop click cancels and resynchronizes Chessground with the
unchanged line, URL, and probe. Restore focus to the board on close.

Castling rights are not supported by the tablebase. They are dropped when a
FEN is applied (with a status-bar notice), and `autoCastle` is off.
En passant squares produced by legal double pushes are kept. The API
ignores them unless an en passant capture is legal. Board and side-to-move
edits clear the en passant square; FEN loads retain the supplied square for
validation. Halfmove and fullmove counters are irrelevant (no
fifty-move rule) and are normalized to `0 1`.

### 6.3 Keyboard and mouse

| Key | Action |
|---|---|
| ← / → | Back / forward |
| Home / End | Start / end of line |
| Space | Play the top move while the Moves tab is active |
| F | Flip board |
| E | Toggle Play/Edit |
| W / B | White / Black to move |
| Esc | Close the promotion picker |

Global shortcuts defer to focused controls: ignore text input, leave Space
to focused buttons and arrows to the tab list, and let an open promotion
picker handle its own keys. Hovering or focusing a current move draws its
arrow on the board. The mouse wheel over the board to step through the
line (an explorer feature) is optional.

### 6.4 URL

A position link uses `?fen=<FEN with spaces as _>`, as accepted by
syzygy-tables.info and op1-tables.info. A line link adds `&moves=` with UCI
moves separated by underscores (including promotion suffixes such as
`e7e8q`). Its FEN describes the **starting position**. Opening a line
shows that position with the full move list loaded; only the position
being viewed is probed. Reject an invalid line as a whole and show a
notice rather than analyzing a partial line.

The address uses `history.replaceState`. It keeps the entire line while
stepping through it and updates on a new move or branch. Editing or
loading a new FEN starts a fresh line. The FEN field and the external
position links always use the position under the cursor, not the start
of the line. The browser's Back leaves the page instead of walking the
move line.

### 6.5 Validation before probing

Positions that can't be probed are diagnosed on the client where possible,
without a request:

| Condition | Message (outcome box) |
|---|---|
| chessops `IllegalSetup.Empty / Kings / OppositeCheck / PawnsOnBackrank` | "Invalid position" + specific reason (as op1) |
| More than 8 pieces | "Not covered: the tablebase supports up to 8 pieces." |
| API `invalid_fen` / `invalid_position` | "Invalid FEN" / "Invalid position" |
| API `unsupported_position` | Show the API's reason |
| API `table_unavailable` | "Required tablebase data is unavailable." |
| API `server_busy` | Status bar "Server busy, retrying…", with automatic retry (backoff 0.5 s, 1 s, 2 s, then give up with a Retry button) |
| Network error / other 5xx | "Could not load tablebase data" + Retry button |

The public API's six-piece coverage is context (see About), not a rule for
skipping requests or explaining every missing table. `/query` needs data
for the root and all legal successors; a missing dependency can fail the
whole request.

Impossible checks (e.g. a triple check) are valid for the API, and chessops'
`validate()` doesn't reject them either, so the two are consistent.

## 7. Presenting outcomes and moves

All API outcomes are from the perspective of the side to move *in the
position they describe*. For moves, that is the side to move *after* the
move. So a winning move has `category: "loss"`. `dtc` is in plies,
positive for wins and negative for losses.

### 7.1 Outcome box

| Case | Heading | Detail line |
|---|---|---|
| Win, `dtc = n` | **Win** (badge in the winning side's colour) | "[Winning colour] can force checkmate / a capture / a promotion in *n* plies (*⌈n/2⌉* moves)." |
| Loss, `dtc = -n` | **Loss** | "[Winning colour] can force … in *n* plies (*⌊n/2⌋* moves)." |
| Checkmate (`checkmate`, `dtc = 0`) | **Loss** + Checkmate | "[Winning colour] wins." |
| Stalemate | **Draw** + Stalemate | "[Side that just moved] has stalemated [side to move]." |
| Insufficient material | **Draw** + Insufficient material | "Checkmate is impossible." |
| Draw | **Draw** | "Neither side can force a win." |

The winner is the side to move for a win, and the opposite side for a
loss or checkmate. "Moves" counts the winning side's moves; DTC counts
plies. Omit the parenthetical when it would say zero moves (an immediate
conversion by the losing side). When the losing side makes the conversion
(even DTC for a win, odd DTC for a loss), the detail specifies a capture of
one of the winner's own pieces or a promotion of the loser's pawn, and ends
with "to reach a winning position." The DTC tooltip explains that the winner
minimizes plies to a conversion that preserves the win, while the loser
maximizes them. At equal distance wins prefer checkmate, then capture,
then promotion; losses reverse that preference. The fifty-move rule is ignored.

The right side of the box shows the table chip (`KPb_K`, from §4.2) and
the piece count. The chip links to the table's statistics.

### 7.2 Move groups

Moves are split into three group boxes with titles and counts: "Winning
moves (2)", "Drawing moves (3)", "Losing moves (5)". The API already sorts
moves best-first for the side to move, so the client keeps the API order
inside each group. Within a group, the "win" or "loss" is implied by the
group title, so badges show only the type and distance. Badge colours
follow syzygy/op1: a white badge if White wins after the move, a black
badge if Black wins, grey for draws.

Badge text, with `d = |dtc|` of the move's successor:

| Group | Condition | Badge |
|---|---|---|
| Winning | `checkmate` | `Checkmate` |
| Winning | `conversion`, SAN contains `x` | `Capture` |
| Winning | `conversion`, otherwise | `Promotion` |
| Winning | otherwise | `Mate in d` / `Capture in d` / `Promotion in d` |
| Drawing | `stalemate` | `Stalemate` |
| Drawing | `insufficient_material` | `Insufficient material` |
| Drawing | otherwise | `Draw` |
| Losing | `conversion`, SAN contains `x` | `Capture` |
| Losing | `conversion`, otherwise | `Promotion` |
| Losing | otherwise | `Mate in d` / `Capture in d` / `Promotion in d` |

A capturing promotion is classed as a capture, as in the tablebase. For
winning and losing conversion moves, the successor's distance refers to
the next phase and goes in the tooltip instead ("Capture; then mate in
12 plies"). Checkmate is shown directly; drawing badges stay as above.

**Distance convention.** When a badge shows a distance, it is in plies
*after* this move (the successor's `|dtc|`); say so in its tooltip. For a
best move that does not convert, that is one ply less than the outcome
box (9 plies in the box, "Promotion in 8" on the move). An immediate
capture or promotion instead starts a new phase.

The top move in the first non-empty group gets the tooltip "Play top move
(space)".

### 7.3 Statistics tab (phase 6)

Built from `/stats?tables=<table>` and `/stats?tables=<material>`, fetched
only for the active Statistics tab and then cached. Use one request if the
selectors are identical. The response has `selected_tables`,
`available_tables`, `index_range`, and `totals`. An incomplete selection
can return HTTP 200 with `totals: null`; show how many tables have stats
and do not render missing totals as zero.

When `totals` is present, it supplies:

- `win`, `draw`, and `loss` counts and percentages over `unique_positions`
  (no percentages if zero). In table and oriented-material views, map the
  two sides to White/Black relative to the current position.

- `longest_dtc_win` and `longest_dtc_loss`, arrays of `{ epd, ply }`.
  Show each record's distance and make its position clickable.
- `bytes` and `num_frames`, shown alongside a link to the raw JSON.

At the default FEN (§6.2), *Statistics* lists the longest wins for 3, 4, 5
and 6 pieces from `/stats?tables=N`. Read record distances from the
response. Use side-to-move / side-not-to-move labels where needed for
piece-count aggregates; these have no fixed White/Black mapping.

### 7.4 About tab

A short description of DTC and conversion types, coverage (up to 6 pieces
generated, no castling rights, no fifty-move rule), a disclaimer, and
links to the frontend source, the tablebase README, and the API.

## 8. Links

Position links use the current FEN (spaces replaced by `_`), and stats
links use the current table or material selector:

| Link | URL |
|---|---|
| Frontend source | Exact deployed revision in `https://github.com/gr-g/chess-egtb-explorer` (status bar and About; §12.1) |
| Tablebase project | `https://github.com/gr-g/chess-egtb` (About) |
| Lichess analysis | `https://lichess.org/analysis/standard/<fen>` |
| syzygy-tables.info | `https://syzygy-tables.info/?fen=<fen>` |
| op1-tables.info | `https://op1-tables.info/?fen=<fen>` |
| ChessTB Explorer | `https://chesstb-explorer.hf.space/#fen=<fen>` |
| API: this position | `<api>/query?fen=<fen>` |
| API: table stats | `<api>/stats?tables=<table>` (e.g. `KPb_K`) |
| API: material stats | `<api>/stats?tables=<material>` (e.g. `KP_K`); hidden when equal to the table name, i.e. for pawnless tables |

The external links appear as one row under the move lists (↗ icon). The
API links appear as a second row (`{ }` icon), as op1 does with its "JSON"
link. They open separately from the explorer to preserve the move line.
Links are hidden for invalid positions, except the API position link,
which is useful for seeing the error. Stats links only appear after a
successful probe of the current position. The outcome table chip opens
Statistics, where each section also links to its raw JSON.

## 9. Visual style: "light Qt"

The goal is syzygy-tables.info's calm, light, information-first page,
rendered with the vocabulary of a classic desktop toolkit (Qt's Fusion
style) instead of today's flat cards. We use real CSS on real HTML
elements, with no images of widgets and no fake window chrome (title bars,
close buttons). The desktop feel comes from bevels, frames, group boxes
and a status bar.

### 9.1 Palette (Fusion light)

| Token | Value | Use |
|---|---|---|
| `--window` | `#efefef` | Page background |
| `--base` | `#ffffff` | Inputs, list rows, board frame |
| `--alt-base` | `#f7f7f7` | Alternating list rows |
| `--text` | `#1e1e1e` | Text |
| `--text-disabled` | `#757575` | Disabled / stale content |
| `--mid` | `#b8b8b8` | Frame and button borders |
| `--dark` | `#8f8f8f` | Pressed button borders |
| `--highlight` | `#308cc6` | Focus ring |
| `--selection` | `#206996` | Selected or hovered rows; dark enough for white text |
| `--highlighted-text` | `#ffffff` | Text on highlight |
| `--draw-bg` | `#757575` | Draw badges (syzygy) |
| white/black win badge | `#fff`/`#000` with a 1 px border | As syzygy |

Board: Lichess "brown" squares (`#f0d9b5` / `#b58863`) and cburnett pieces,
as on syzygy. The board sits in a 1 px sunken frame.

### 9.2 Widgets

- **Push buttons**: vertical gradient `#fdfdfd → #e7e7e7`, 1 px `--mid`
  border, 3 px radius, 1 px white inner highlight on top. Hover lightens
  the gradient. Pressed or checked buttons are *sunken*: an inverted
  gradient, an inset shadow and a `--dark` border. Exclusive groups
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
  selects the first/last tab. Statistics and About get their full content
  in phase 6.
- **Status bar**: a bottom strip with a top border, small text and
  separators between sections, as in `QStatusBar`.
- **Loading**: no spinner. Show `Probing…` immediately and keep the
  previous results visible to avoid layout jumps. Disable stale move
  buttons, hover/focus arrows, the Space shortcut, and stale table links
  immediately. Dim stale content only after 150 ms to avoid flicker on
  fast probes. On a validation or probe failure, replace the stale result
  with the error state.
- **Typography**: `system-ui, "Segoe UI", "Noto Sans", Cantarell, sans-serif`
  at 13 px (Qt's ~9 pt default). Tabular numerals in badges. SAN in the
  UI font, FEN in a monospace font.

Dark mode isn't planned for the first version. The CSS uses tokens
throughout, so a Fusion-dark palette under `prefers-color-scheme` can be
added later.

## 10. Architecture

### 10.1 Repository layout

```text
chess-egtb-explorer/
  LICENSE                 # Unlicense (our source)
  THIRD_PARTY.md          # bundled components, their licenses; bundle is GPL-3.0-or-later
  package.json            # chessground, chessops, snabbdom; dev: esbuild, typescript, prettier
  tsconfig.json
  src/
    main.ts               # bootstraps snabbdom patch loop
    ctrl.ts               # Ctrl: state (line, mode, flipped, tab), actions, chessground wiring
    line.ts               # pure Line model: play/reset/back/forward/position()
    api.ts                # typed client: query(), stats(), error mapping, retry, cache
    probe.ts              # active probe, stale result, retry, status and timing
    present.ts            # pure: outcome text, move grouping, badge labels, material key
    links.ts              # pure: external and API URLs
    url.ts                # ?fen= read/write, relaxed FEN parsing
    keys.ts               # keyboard shortcuts: one keydown listener, ignores inputs
    view/
      layout.ts           # columns, status bar
      board.ts            # toolbar, spare pieces, chessground hook, nav bar, FEN form, promotion picker
      outcome.ts          # outcome box
      moves.ts            # group boxes
      stats.ts, about.ts  # tabs
  css/
    style.css             # tokens + Qt-style widgets + layout
    # chessground's base, brown and cburnett CSS (from its npm package's
    # assets/) are imported by style.css and bundled by esbuild
  index.html              # source HTML copied to dist with the deployed revision link
  scripts/build.mjs       # esbuild and static files
  dist/                   # generated HTML, content-hashed bundles, and license notices
  .github/workflows/pages.yml
```

The pure modules (`line`, `present`, `links`, `url`) contain all the
interesting logic and have no DOM dependencies, so they are easy to test.

### 10.2 Data flow

```mermaid
flowchart TD
    U[User input: board, buttons, keys, move list] --> C[Ctrl actions]
    C --> L[Line model: root, moves, cursor]
    L --> P[Current Setup]
    P --> G[chessground: fen, dests, lastMove, arrows]
    P --> URL[history.replaceState ?fen=]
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

Each position change cancels the previous query and its retry timer.
Guard completion by request identity so an old result, error, or retry
cannot replace the state for a newer position. Apply the same guard to
Statistics when the selected view changes. Keep a previous settled query
result only for the stale display described in §9.2. Aborting a browser
fetch does not free the server's operation permit before the work ends;
consider a short debounce for bursts of board edits if needed.

### 10.3 API client

```ts
interface Outcome {
  checkmate: boolean; stalemate: boolean; insufficient_material: boolean;
  dtc: number | null; dtc_type: 'checkmate' | 'capture' | 'promotion' | null;
  category: 'win' | 'draw' | 'loss';
  table: string;
}
interface QueryResponse extends Outcome { moves: MoveInfo[] }
interface MoveInfo extends Outcome { uci: string; san: string; conversion: boolean }
type ApiError = { code: string; message: string; retry: boolean };
```

Development can start before §4.2 is deployed, by running
`chess-egtb-server` locally (§10.5).

### 10.4 Caching

An in-memory LRU map (about 500 entries) from normalized FEN (the first 4
fields) to `QueryResponse` makes back/forward and repeated clicks instant
and avoids load on the API. There is no prefetching by default. Hover
prefetch (an explorer feature) would multiply server load against an
8-operation limit. Stats responses are cached per selector.

### 10.5 Configuration and development

- The API base is a build-time constant (`https://chess-egtb-production.up.railway.app`).
  For development, serve the frontend locally and open it with
  `?api=http://localhost:44348` to use `chess-egtb-server`. Only HTTP(S)
  loopback addresses are accepted. Preserve the override when updating `?fen=`. Do not rely on a hosted HTTPS build to
  reach a local HTTP API across browsers.
- `npm run watch` for JS and CSS, plus any static file server on `dist/`
  (e.g. `python3 -m http.server -d dist`). Production builds reference
  bundles by content-hashed filenames to avoid mixing releases in caches.
- CI: build on every push, and deploy `dist/` to GitHub Pages on `main`,
  using GitHub's standard `upload-pages-artifact` / `deploy-pages` actions.

## 11. Implementation plan

Each phase ends with something usable. After scaffolding, prioritize the
first end-to-end slice across phases 2 and 3: open a shared FEN, probe it,
play a returned move, and step back. Then flesh out the editor and probe
UI before moving on to links, polish, and statistics.

**Phase 0: API prerequisites** (`chess-egtb`)
1. ✅ CORS header middleware (§4.1); the server tests assert the header on
   every success and error response.
2. ✅ `table` field on `/query` and `/outcome` (§4.2); README response
   example and server tests updated.
3. Optional, not done: `Cache-Control` (§4.3).
4. ✅ Deployed to Railway; verify with
   `curl -D - 'https://chess-egtb-production.up.railway.app/query?fen=8/8/8/8/8/2K5/6P1/7k_w_-_-'`
   (expect `access-control-allow-origin: *` and `"table":"KPb_K"`).

**Phase 1: scaffold**
1. New repository `gr-g/chess-egtb-explorer`: `package.json`,
   `tsconfig.json`, Prettier, esbuild scripts, `dist/index.html`,
   `LICENSE` (Unlicense), `THIRD_PARTY.md`, README (§12.1).
2. GitHub Pages workflow. Deploy a "hello board" page to confirm that
   sub-path asset loading works.

**Phase 2: board editor**
1. `line.ts` and `url.ts` with unit tests.
2. Chessground with spare pieces, flip, Clear, side-to-move buttons, FEN
   form, and Play/Edit modes with automatic switching (§6.2).
3. Promotion picker.
4. Navigation bar (first/back/forward/last, move line) and keyboard
   shortcuts.

**Phase 3: probing**
1. `api.ts`: fetch, abort, LRU cache, retry on `server_busy`, error mapping
   (§6.5).
2. `present.ts` with unit tests for every row of the tables in §7.1 and
   §7.2.
3. Outcome box, three group boxes, hover arrows, click-to-play, space for
   the top move.
4. Status bar messages and timing.

**Phase 4: links**
1. `links.ts` with unit tests; external and API link rows (§8).

**Phase 5: style and responsiveness**
1. Qt-style widget CSS (§9), group boxes, tabs, stale-state rendering.
2. Breakpoints and board sizing; a pass with the keyboard only and on
   touch devices.

**Phase 6: statistics and landing page**
1. Statistics tab (§7.3): counts and longest positions.
2. Landing page with records per piece count, and the About tab.

**Phase 7: optional extras** (each independent)
- Reconsider a DTC histogram using `histogram_win` and `histogram_loss` from `/stats`.

- A best-move arrow toggle.
- Mouse-wheel stepping over the board.
- PGN export of the current line.
- A dark palette.
- Extra metrics in badges, if DTM is added to the tables (see the TODO
  list). `present.ts` should keep badge generation table-driven, so adding
  a metric means adding a row rather than restructuring.

**Testing**: unit tests on the pure modules with Node's built-in test
runner and a pinned Node version that supports TypeScript type stripping.
Test Chessground integration for promotion selection and cancellation,
including a flipped board and a capture promotion. Test request order with
an old response or retry completing after a position change. A manual QA
checklist covers badge and outcome cases, en passant, unavailable data,
castling rights in FEN, unparseable and illegal setups, Clear, keyboard
focus, and touch layout.

## 12. Decisions

### 12.1 License

The goal is the most permissive license our dependencies allow.

| Component | License | Bundled? |
|---|---|---|
| `@lichess-org/chessground` (JS and base CSS) | GPL-3.0-or-later | Yes |
| `chessops` | GPL-3.0-or-later | Yes |
| cburnett piece set | GPL-2.0-or-later | Yes (CSS data URIs) |
| `snabbdom`, `@badrap/result` | MIT | Yes |
| esbuild, TypeScript, Prettier | MIT / Apache-2.0 | No (build only) |

The GPL constrains the *combined work*, not each source file. Our own
source files can carry any GPL-compatible license, while the bundle
(the generated JS and CSS), which links chessground and chessops, is
distributed under GPL-3.0-or-later. So:

- **Our source code: the Unlicense**, the same as `chess-egtb`. It is
  GPL-compatible and as permissive as possible. Anyone can reuse our files
  under any terms, provided they don't combine them with the GPL
  libraries.
- **The built site: GPL-3.0-or-later**, as required by chessground and
  chessops. In practice this means the deployed bundle must come with its
  corresponding source. Link to the exact frontend revision used for each
  deployment, and make the matching source, build instructions and inputs
  (including the locked dependency versions and corresponding bundled
  dependency sources) available. Include the applicable license texts and
  notices; `THIRD_PARTY.md` lists the bundled components and the README
  explains the license split.
- **No code copied from syzygy-tables.info or op1-tables.info** (AGPL-3.0+),
  or ChessTB Explorer (GPL-3.0). Copying would carry those licenses onto
  the copied code. We reimplement their ideas, which licenses don't restrict. This includes keyboard handling (a small `keys.ts` of our own
  instead of op1's `mousetrap.ts`) and the board CSS (chessground's base
  CSS and cburnett pieces come from the npm packages, not from op1's or
  syzygy's copies). The author permits reuse of their own promotion overlay
  from `maia-local` (§6.2); this does not extend to third-party code.

The only way to make the *bundle* permissive would be to replace
chessground and chessops with MIT libraries (e.g. cm-chessboard and
chess.js). These are noticeably weaker for spare-piece editing and
position validation, and would mean far more code of our own, which goes
against the project's simplicity goal. We don't recommend it.

### 12.2 Other decisions

| Question | Decision |
|---|---|
| Repository name | `chess-egtb-explorer` (`https://github.com/gr-g/chess-egtb-explorer`, served at `https://gr-g.github.io/chess-egtb-explorer/`) |
| Distance convention in move badges | Distance after the move (successor's `\|dtc\|`), as on Lichess/syzygy/op1 (§7.2) |
| Tabs vs. one scrolling page | Tabs: *Moves*, *Statistics*, *About* (§5) |
| History | `replaceState` with our own back/forward (§6.4) |
| API changes | CORS header and `table` field: implemented in `chess-egtb` and verified on Railway (§4) |
| Default and Clear | Kings on e1 and e8, White to move, no castling rights (§6.2) |
| Promotion | Board-aligned overlay modeled on `maia-local`; cancel leaves the line unchanged (§6.2) |
