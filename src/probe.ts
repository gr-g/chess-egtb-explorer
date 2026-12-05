import type { Color } from 'chessops/types';
import { ApiError } from './api.ts';
import type { ApiClient, QueryResponse } from './api.ts';

export type ProbeTarget = { fen: string; turn: Color; pieceCount: number };
export type ProbeResult = ProbeTarget & {
  response: QueryResponse;
  elapsedMs: number;
};
export type ProbeState =
  | { kind: 'idle' }
  | { kind: 'skipped'; reason: 'invalid' | 'not_covered'; message: string }
  | { kind: 'pending'; previous?: ProbeResult; dimmed: boolean; busy: boolean }
  | { kind: 'ready'; result: ProbeResult }
  | { kind: 'error'; code?: string; message: string; retry: boolean };

export class Probe {
  state: ProbeState = { kind: 'idle' };
  private target?: ProbeTarget;
  private active?: AbortController;
  private dimTimer?: ReturnType<typeof setTimeout>;
  private readonly api: Pick<ApiClient, 'query'>;
  private readonly changed: () => void;

  constructor(api: Pick<ApiClient, 'query'>, changed: () => void) {
    this.api = api;
    this.changed = changed;
  }

  skip(reason: 'invalid' | 'not_covered', message: string): void {
    this.cancel();
    this.target = undefined;
    this.setState({ kind: 'skipped', reason, message });
  }

  retry(): void {
    if (this.state.kind === 'error' && this.state.retry && this.target) {
      this.update(this.target);
    }
  }

  update(target: ProbeTarget): void {
    const previous =
      this.state.kind === 'ready'
        ? this.state.result
        : this.state.kind === 'pending'
          ? this.state.previous
          : undefined;
    const dimmed = this.state.kind === 'pending' && this.state.dimmed;
    this.cancel();
    this.target = target;
    const active = new AbortController();
    this.active = active;
    const started = performance.now();
    this.setState({ kind: 'pending', previous, dimmed, busy: false });
    if (previous && !dimmed) {
      this.dimTimer = setTimeout(
        () => this.updatePending(active, { dimmed: true }),
        150,
      );
    }
    void this.run(active, target, started);
  }

  private cancel(): void {
    const active = this.active;
    this.finish();
    active?.abort();
  }

  private finish(): void {
    this.active = undefined;
    clearTimeout(this.dimTimer);
    this.dimTimer = undefined;
  }

  private setState(state: ProbeState): void {
    this.state = state;
    this.changed();
  }

  private updatePending(
    active: AbortController,
    patch: { dimmed?: boolean; busy?: boolean },
  ): void {
    if (this.active !== active || this.state.kind !== 'pending') return;
    this.setState({ ...this.state, ...patch });
  }

  private async run(
    active: AbortController,
    target: ProbeTarget,
    started: number,
  ): Promise<void> {
    let response: QueryResponse;
    try {
      response = await this.api.query(target.fen, {
        signal: active.signal,
        onBusy: () => this.updatePending(active, { busy: true }),
      });
    } catch (error) {
      if (this.active !== active) return;
      this.finish();
      const apiError = error instanceof ApiError ? error : undefined;
      this.setState({
        kind: 'error',
        code: apiError?.code,
        message: failureMessage(apiError),
        retry: apiError?.retry ?? true,
      });
      return;
    }
    if (this.active !== active) return;
    this.finish();
    this.setState({
      kind: 'ready',
      result: {
        ...target,
        response,
        elapsedMs: Math.round(performance.now() - started),
      },
    });
  }
}

function failureMessage(error?: ApiError): string {
  switch (error?.code) {
    case 'invalid_fen':
      return 'Invalid FEN.';
    case 'invalid_position':
      return 'Invalid position.';
    case 'unsupported_position':
      return error.message;
    case 'table_unavailable':
      return 'Required tablebase data is unavailable.';
    case 'server_busy':
      return 'The tablebase server is busy.';
    case 'invalid_response':
      return 'The server returned an invalid tablebase response.';
    default:
      return 'Could not load tablebase data.';
  }
}
