import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type {
  Dests,
  Key,
  MouchEvent,
  Piece,
} from '@lichess-org/chessground/types';
import { makeBoardFen, parseBoardFen } from 'chessops/fen';
import type { Setup } from 'chessops/setup';
import type { Color, NormalMove, Role } from 'chessops/types';
import { isNormal } from 'chessops/types';
import { makeSquare, opposite, parseSquare, parseUci } from 'chessops/util';
import type { ApiClient } from './api.ts';
import {
  currentSetup,
  importLine,
  newLine,
  playMove,
  seek,
  setupFen,
  validateSetup,
} from './line.ts';
import { Probe } from './probe.ts';
import type { ProbeResult } from './probe.ts';
import { Statistics, statisticsScope } from './statistics.ts';
import type { Tab } from './tabs.ts';
import {
  defaultSetup,
  readFen,
  readMoves,
  readSetup,
  withLine,
} from './url.ts';

export const promotionRoles = ['queen', 'rook', 'bishop', 'knight'] as const;
export type Mode = 'play' | 'edit';

export class Controller {
  line = newLine(defaultSetup());
  orientation: Color = 'white';
  mode: Mode = 'edit';
  tab: Tab = 'moves';
  pending?: { move: NormalMove; color: Color };
  fenDraft = setupFen(this.line.root);
  fenError = false;
  notice = '';
  readonly probe: Probe;
  readonly statistics: Statistics;
  private ground?: Api;
  private boardElement?: HTMLElement;
  private readonly redraw: () => void;

  constructor(api: ApiClient, redraw: () => void) {
    this.redraw = redraw;
    this.statistics = new Statistics(api, redraw);
    this.probe = new Probe(api, () => {
      this.syncStatistics();
      this.redraw();
    });
  }

  get turn(): Color {
    return this.line.cursor % 2
      ? opposite(this.line.root.turn)
      : this.line.root.turn;
  }

  start(): void {
    const url = new URL(location.href);
    const fen = readFen(url);
    const moves = readMoves(url);
    if (fen !== null && this.loadFen(fen, { moves })) return;
    if (moves.length)
      this.notice = 'Shared line not loaded: a valid starting FEN is required.';
    this.syncPosition();
    if (fen !== null) {
      this.fenDraft = fen;
      this.fenError = true;
      this.redraw();
    }
  }

  attach(element: HTMLElement): void {
    this.boardElement = element;
    this.ground = Chessground(element, {
      fen: makeBoardFen(currentSetup(this.line).board),
      autoCastle: false,
      premovable: { enabled: false },
      ranksPosition: 'left',
    });
    this.syncBoard();
  }

  detach(): void {
    this.ground?.destroy();
    this.ground = undefined;
    this.boardElement = undefined;
  }

  editorLocked(): boolean {
    return this.pending !== undefined;
  }

  setDraft(fen: string): void {
    if (this.editorLocked()) return;
    this.fenDraft = fen;
    this.fenError = false;
    this.redraw();
  }

  applyFen(): void {
    if (this.editorLocked()) return;
    if (this.loadFen(this.fenDraft)) return;
    this.fenError = true;
    this.redraw();
  }

  clear(): void {
    if (this.editorLocked()) return;
    this.mode = 'edit';
    this.reset(defaultSetup());
  }

  home(): void {
    if (this.editorLocked()) return;
    this.tab = 'moves';
    this.clear();
  }

  selectTab(tab: Tab): void {
    if (this.editorLocked() || this.tab === tab) return;
    this.tab = tab;
    this.ground?.setAutoShapes([]);
    this.syncStatistics();
    this.redraw();
  }

  flip(): void {
    if (this.editorLocked()) return;
    this.orientation = opposite(this.orientation);
    this.syncBoard();
    this.redraw();
  }

  setMode(mode: Mode, { focusBoard = false } = {}): void {
    if (this.editorLocked()) return;
    if (this.mode !== mode) {
      this.mode = mode;
      this.notice = '';
      this.syncBoard();
      this.redraw();
    }
    if (focusBoard) this.boardElement?.focus({ preventScroll: true });
  }

  toggleMode(): void {
    this.setMode(this.mode === 'play' ? 'edit' : 'play');
  }

  setTurn(turn: Color): void {
    if (this.editorLocked() || this.turn === turn) return;
    this.reset({ ...currentSetup(this.line), turn, epSquare: undefined });
  }

  goTo(cursor: number): void {
    if (this.editorLocked()) return;
    const line = seek(this.line, cursor);
    if (line.cursor === this.line.cursor) return;
    this.line = line;
    this.notice = '';
    this.syncPosition();
  }

  step(delta: number): void {
    this.goTo(this.line.cursor + delta);
  }

  first(): void {
    this.goTo(0);
  }

  last(): void {
    this.goTo(this.line.moves.length);
  }

  dragSpare(piece: Piece, event: MouchEvent): void {
    if (
      this.editorLocked() ||
      this.mode !== 'edit' ||
      (event.button !== undefined && event.button !== 0) ||
      (event.touches && event.touches.length !== 1)
    )
      return;
    event.preventDefault();
    this.ground?.dragNewPiece(piece, event, true);
  }

  choosePromotion(role: Role): void {
    const pending = this.pending;
    if (!pending || !promotionRoles.some((choice) => choice === role)) return;
    this.pending = undefined;
    this.play({ ...pending.move, promotion: role });
    this.boardElement?.focus();
  }

  cancelPromotion(): void {
    if (!this.pending) return;
    this.pending = undefined;
    this.syncBoard();
    this.redraw();
    this.boardElement?.focus();
  }

  play(move: NormalMove): boolean {
    if (this.editorLocked()) return false;
    const line = playMove(this.line, move);
    if (line === this.line) return false;
    this.line = line;
    this.notice = '';
    this.syncPosition();
    return true;
  }

  playProbeMove(result: ProbeResult, uci: string): boolean {
    if (!this.canUseResult(result)) return false;
    const move = parseUci(uci);
    if (!move || !isNormal(move) || !this.play(move)) return false;
    this.boardElement?.focus({ preventScroll: true });
    return true;
  }

  playTopMove(): boolean {
    const state = this.probe.state;
    if (state.kind !== 'ready' || !state.result.response.moves.length)
      return false;
    return this.playProbeMove(state.result, state.result.response.moves[0].uci);
  }

  highlightProbeMove(result: ProbeResult, uci?: string): void {
    if (!this.canUseResult(result)) return;
    const move = uci ? parseUci(uci) : undefined;
    this.ground?.setAutoShapes(
      move && isNormal(move)
        ? [
            {
              orig: makeSquare(move.from),
              dest: makeSquare(move.to),
              brush: 'green',
            },
          ]
        : [],
    );
  }

  private canUseResult(result: ProbeResult): boolean {
    const state = this.probe.state;
    return (
      !this.editorLocked() &&
      this.tab === 'moves' &&
      state.kind === 'ready' &&
      state.result === result
    );
  }

  openRecord(epd: string): boolean {
    if (this.editorLocked() || !this.loadFen(epd, { showMoves: true }))
      return false;
    this.boardElement?.focus();
    return true;
  }

  private syncStatistics(): void {
    const state = this.probe.state;
    this.statistics.select(
      this.tab === 'statistics'
        ? statisticsScope(
            currentSetup(this.line),
            state.kind === 'ready' ? state.result.response.table : undefined,
          )
        : undefined,
    );
  }

  private loadFen(
    fen: string,
    {
      showMoves = false,
      moves = [],
    }: { showMoves?: boolean; moves?: readonly string[] } = {},
  ): boolean {
    const parsed = readSetup(fen);
    if (!parsed) return false;
    if (showMoves) this.tab = 'moves';
    this.mode = 'position' in validateSetup(parsed.setup) ? 'play' : 'edit';
    const imported = moves.length
      ? importLine(parsed.setup, moves)
      : { line: newLine(parsed.setup) };
    this.line = 'line' in imported ? imported.line : newLine(parsed.setup);
    this.notice = [
      parsed.strippedCastling ? 'Castling rights removed.' : '',
      'error' in imported ? `Shared line not loaded: ${imported.error}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    this.syncPosition();
    return true;
  }

  private reset(setup: Setup, notice = ''): void {
    this.line = newLine(setup);
    this.notice = notice;
    this.syncPosition();
  }

  private syncPosition(): void {
    const setup = currentSetup(this.line);
    const validation = validateSetup(setup);
    const fen = setupFen(setup);
    this.fenDraft = fen;
    this.fenError = false;
    const url = withLine(new URL(location.href), this.line);
    if (url.href !== location.href) history.replaceState(null, '', url);
    this.syncBoard(setup, validation);
    const pieceCount = setup.board.occupied.size();
    if ('error' in validation)
      this.probe.skip('invalid', `Invalid position: ${validation.error}`);
    else if (pieceCount > 8)
      this.probe.skip(
        'not_covered',
        'Not covered: the tablebase supports up to 8 pieces.',
      );
    else this.probe.update({ fen, turn: setup.turn, pieceCount });
  }

  private syncBoard(
    setup = currentSetup(this.line),
    validation = validateSetup(setup),
  ): void {
    if (!this.ground) return;
    const position = 'position' in validation ? validation.position : undefined;
    const mode = this.mode;
    const editing = mode === 'edit';
    const dests: Dests = new Map();
    if (!editing && position) {
      for (const [from, targets] of position.allDests()) {
        if (targets.nonEmpty())
          dests.set(makeSquare(from), Array.from(targets, makeSquare));
      }
    }
    const last = this.line.moves[this.line.cursor - 1];
    const line = this.line;
    this.ground.cancelMove();
    this.ground.set({
      fen: makeBoardFen(setup.board),
      orientation: this.orientation,
      turnColor: setup.turn,
      check: position?.isCheck() ?? false,
      lastMove: last ? [makeSquare(last.from), makeSquare(last.to)] : undefined,
      movable: {
        free: editing,
        color: editing ? 'both' : position?.turn,
        dests,
        showDests: !editing,
      },
      draggable: { enabled: true, deleteOnDropOff: editing },
      selectable: { enabled: true },
      drawable: { autoShapes: [] },
      events: {
        // Chessground schedules these callbacks after mutating its board.
        move: (orig, dest) => {
          if (this.line === line && this.mode === mode) this.onMove(orig, dest);
        },
        dropNewPiece: (piece, dest) => {
          if (editing && this.line === line && this.mode === mode)
            this.onDrop(piece, dest);
        },
        change: () => {
          if (editing && this.line === line && this.mode === mode)
            this.onBoardChange();
        },
      },
    });
  }

  private onMove(orig: Key, dest: Key): void {
    if (this.editorLocked() || orig === 'a0' || dest === 'a0') return;
    const setup = currentSetup(this.line);
    const from = parseSquare(orig);
    const to = parseSquare(dest);
    const piece = setup.board.get(from);
    if (!piece) {
      this.syncBoard();
      return;
    }
    if (this.mode === 'play') {
      const validated = validateSetup(setup);
      if ('position' in validated) {
        const move = { from, to };
        if (piece.role === 'pawn' && (to < 8 || to >= 56)) {
          if (validated.position.isLegal({ ...move, promotion: 'queen' })) {
            this.pending = { move, color: piece.color };
            this.ground?.set({
              movable: { color: undefined },
              draggable: { enabled: false },
              selectable: { enabled: false },
              drawable: { autoShapes: [] },
            });
            this.redraw();
            return;
          }
        } else if (validated.position.isLegal(move)) {
          this.play(move);
          return;
        }
      }
      this.syncBoard();
      return;
    }
    // An edit only changes the two requested squares, even for pawn drags.
    const board = setup.board.clone();
    board.take(from);
    board.set(to, piece);
    this.commitEdit({ ...setup, board });
  }

  private onDrop(piece: Piece, dest: Key): void {
    if (this.editorLocked() || dest === 'a0') return;
    const setup = currentSetup(this.line);
    const board = setup.board.clone();
    if (piece.role === 'king') {
      for (const square of board.pieces(piece.color, 'king'))
        board.take(square);
    }
    board.set(parseSquare(dest), piece);
    this.commitEdit({ ...setup, board });
  }

  private onBoardChange(): void {
    if (this.editorLocked() || !this.ground) return;
    const setup = currentSetup(this.line);
    const fen = this.ground.getFen();
    if (fen === makeBoardFen(setup.board)) return;
    const parsed = parseBoardFen(fen);
    if (parsed.isOk) this.commitEdit({ ...setup, board: parsed.value });
  }

  private commitEdit(setup: Setup): void {
    this.reset({ ...setup, epSquare: undefined });
  }
}
