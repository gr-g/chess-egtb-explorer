import type { Setup } from 'chessops/setup';
import { ApiError } from './api.ts';
import type { ApiClient, StatsResponse } from './api.ts';
import { setupFen } from './line.ts';
import { materialKey } from './present.ts';
import { defaultFen } from './url.ts';

export type StatsScope = {
  kind: 'records' | 'position';
  selectors: readonly string[];
};
export type StatsEntry =
  | { kind: 'loading'; busy: boolean }
  | { kind: 'ready'; response: StatsResponse }
  | { kind: 'error'; message: string; retry: boolean };

export function statisticsScope(
  setup: Setup,
  table?: string,
): StatsScope | undefined {
  if (setupFen(setup) === defaultFen)
    return { kind: 'records', selectors: ['3', '4', '5', '6'] };
  if (!table) return;
  const material = materialKey(setup);
  return {
    kind: 'position',
    selectors: material === table ? [table] : [table, material],
  };
}

export class Statistics {
  scope?: StatsScope;
  private readonly entries = new Map<string, StatsEntry>();
  private active?: AbortController;
  private readonly api: Pick<ApiClient, 'stats'>;
  private readonly changed: () => void;

  constructor(api: Pick<ApiClient, 'stats'>, changed: () => void) {
    this.api = api;
    this.changed = changed;
  }

  entry(selector: string): StatsEntry | undefined {
    return this.entries.get(selector);
  }

  select(scope?: StatsScope): void {
    const current = this.scope;
    if (!current && !scope) return;
    if (
      current &&
      scope &&
      current.kind === scope.kind &&
      current.selectors.length === scope.selectors.length &&
      scope.selectors.every((selector, i) => selector === current.selectors[i])
    )
      return;
    const previous = this.active;
    this.active = undefined;
    previous?.abort();
    this.scope = scope;
    this.entries.clear();
    if (!scope) return;
    for (const selector of scope.selectors)
      this.entries.set(selector, { kind: 'loading', busy: false });
    const active = new AbortController();
    this.active = active;
    void this.loadInOrder(active, scope.selectors);
  }

  retry(selector: string): void {
    const active = this.active;
    const entry = this.entries.get(selector);
    if (!active || entry?.kind !== 'error' || !entry.retry) return;
    this.update(active, selector, { kind: 'loading', busy: false });
    void this.load(active, selector);
  }

  private async loadInOrder(
    active: AbortController,
    selectors: readonly string[],
  ): Promise<void> {
    for (const selector of selectors) {
      if (this.active !== active) break;
      await this.load(active, selector);
    }
  }

  private async load(active: AbortController, selector: string): Promise<void> {
    let response: StatsResponse;
    try {
      response = await this.api.stats(selector, {
        signal: active.signal,
        onBusy: () =>
          this.update(active, selector, { kind: 'loading', busy: true }),
      });
    } catch (error) {
      const apiError = error instanceof ApiError ? error : undefined;
      this.update(active, selector, {
        kind: 'error',
        message:
          apiError?.code === 'server_busy'
            ? 'The tablebase server is busy.'
            : 'Could not load statistics.',
        retry: apiError?.retry ?? true,
      });
      return;
    }
    this.update(active, selector, { kind: 'ready', response });
  }

  private update(
    active: AbortController,
    selector: string,
    entry: StatsEntry,
  ): void {
    if (this.active !== active) return;
    this.entries.set(selector, entry);
    this.changed();
  }
}
