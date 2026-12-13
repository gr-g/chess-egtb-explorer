export interface Outcome {
  checkmate: boolean;
  stalemate: boolean;
  insufficient_material: boolean;
  dtc: number | null;
  dtc_type: 'checkmate' | 'capture' | 'promotion' | null;
  category: 'win' | 'draw' | 'loss';
  table: string;
}

export interface MoveInfo extends Outcome {
  uci: string;
  san: string;
  conversion: boolean;
}

export interface QueryResponse extends Outcome {
  moves: MoveInfo[];
}

export interface StatsResponse {
  selected_tables: number;
  available_tables: number;
  index_range: number;
  totals: StatsTotals | null;
}

export interface StatsTotals {
  bytes: number;
  num_frames: number;
  unique_positions: number;
  win: number;
  draw: number;
  loss: number;

  longest_dtc_win: DtcRecord[];
  longest_dtc_loss: DtcRecord[];
}

export interface DtcRecord {
  epd: string;
  ply: number;
  table?: string;
}

export class ApiError extends Error {
  readonly code: string;
  readonly retry: boolean;

  constructor(code: string, message: string, retry: boolean) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.retry = retry;
  }
}

const productionBase = 'https://chess-egtb-production.up.railway.app';
const cacheLimit = 500;
const busyDelays = [500, 1000, 2000];

export function resolveApiBase(url: URL): URL {
  const override = url.searchParams.get('api');
  if (override && /^https?:\/\/[^/?#\\\s]+(?:[/?#]|$)/i.test(override)) {
    try {
      const base = new URL(override);
      const host = base.hostname;
      if (
        (host === 'localhost' ||
          host === 'localhost.' ||
          host === '[::1]' ||
          /^127(?:\.\d{1,3}){3}$/.test(host)) &&
        !base.username &&
        !base.password
      ) {
        base.search = '';
        base.hash = '';
        return base;
      }
    } catch {
      // An invalid override should not break probing against production.
    }
  }
  return new URL(productionBase);
}

export function apiEndpoint(base: URL, endpoint: 'query' | 'stats'): URL {
  const url = new URL(base);
  url.pathname = `${base.pathname.replace(/\/+$/, '')}/${endpoint}`;
  url.search = '';
  url.hash = '';
  return url;
}

type RequestOptions = { signal?: AbortSignal; onBusy?: () => void };

export class ApiClient {
  private readonly base: URL;
  private readonly fetch: typeof fetch;
  private readonly queryCache = new Map<string, QueryResponse>();
  private readonly statsCache = new Map<string, StatsResponse>();

  constructor(
    base: URL,
    fetcher: typeof fetch = (input, init) => fetch(input, init),
  ) {
    this.base = new URL(base);
    this.fetch = fetcher;
  }

  async query(
    fen: string,
    options: RequestOptions = {},
  ): Promise<QueryResponse> {
    options.signal?.throwIfAborted();
    const key = fen.trim().split(/\s+/, 4).join(' ');
    return this.load('query', key, this.queryCache, isQueryResponse, options);
  }

  async stats(
    selector: string,
    options: RequestOptions = {},
  ): Promise<StatsResponse> {
    options.signal?.throwIfAborted();
    return this.load(
      'stats',
      selector,
      this.statsCache,
      isStatsResponse,
      options,
    );
  }

  private async load<T>(
    endpoint: 'query' | 'stats',
    key: string,
    cache: Map<string, T>,
    isValid: (value: unknown) => value is T,
    { signal, onBusy }: RequestOptions,
  ): Promise<T> {
    const cached = cache.get(key);
    if (cached !== undefined) {
      cache.delete(key);
      cache.set(key, cached);
      return cached;
    }

    const url = apiEndpoint(this.base, endpoint);
    url.searchParams.set(endpoint === 'query' ? 'fen' : 'tables', key);
    for (let attempt = 0; ; attempt++) {
      const response = await this.request(url, signal);
      const body = await readBody(response, signal);
      signal?.throwIfAborted();
      if (response.ok) {
        if (!isValid(body)) {
          throw new ApiError(
            'invalid_response',
            'Invalid tablebase response',
            false,
          );
        }
        cache.delete(key);
        cache.set(key, body);
        if (cache.size > cacheLimit) cache.delete(cache.keys().next().value!);
        return body;
      }

      const error = responseError(response, body);
      const delay = busyDelays[attempt];
      if (
        response.status !== 503 ||
        error.code !== 'server_busy' ||
        delay === undefined
      ) {
        throw error;
      }
      onBusy?.();
      await wait(delay, signal);
    }
  }

  private async request(url: URL, signal?: AbortSignal): Promise<Response> {
    signal?.throwIfAborted();
    try {
      // A local override must not be able to redirect the request to an external host.
      return await this.fetch(url, {
        method: 'GET',
        signal,
        redirect: 'error',
      });
    } catch (error) {
      rethrowAbort(error, signal);
      throw networkError();
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOutcome(value: unknown): value is Outcome {
  if (!isRecord(value)) return false;
  const {
    checkmate,
    stalemate,
    insufficient_material,
    dtc,
    dtc_type,
    category,
    table,
  } = value;
  return (
    typeof checkmate === 'boolean' &&
    typeof stalemate === 'boolean' &&
    typeof insufficient_material === 'boolean' &&
    (dtc === null || Number.isInteger(dtc)) &&
    (dtc_type === null ||
      dtc_type === 'checkmate' ||
      dtc_type === 'capture' ||
      dtc_type === 'promotion') &&
    (category === 'win' || category === 'draw' || category === 'loss') &&
    typeof table === 'string' &&
    table.trim() !== ''
  );
}

function isMove(value: unknown): value is MoveInfo {
  return (
    isRecord(value) &&
    typeof value.uci === 'string' &&
    typeof value.san === 'string' &&
    typeof value.conversion === 'boolean' &&
    isOutcome(value)
  );
}

function isQueryResponse(value: unknown): value is QueryResponse {
  return (
    isRecord(value) &&
    Array.isArray(value.moves) &&
    value.moves.every(isMove) &&
    isOutcome(value)
  );
}

function isNonnegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isDtcRecord(value: unknown): value is DtcRecord {
  return (
    isRecord(value) &&
    typeof value.epd === 'string' &&
    isNonnegativeInteger(value.ply) &&
    (value.table === undefined ||
      (typeof value.table === 'string' && value.table.trim() !== ''))
  );
}

function isStatsTotals(value: unknown): value is StatsTotals {
  return (
    isRecord(value) &&
    isNonnegativeInteger(value.bytes) &&
    isNonnegativeInteger(value.num_frames) &&
    isNonnegativeInteger(value.unique_positions) &&
    isNonnegativeInteger(value.win) &&
    isNonnegativeInteger(value.draw) &&
    isNonnegativeInteger(value.loss) &&
    Array.isArray(value.longest_dtc_win) &&
    value.longest_dtc_win.every(isDtcRecord) &&
    Array.isArray(value.longest_dtc_loss) &&
    value.longest_dtc_loss.every(isDtcRecord)
  );
}

function isStatsResponse(value: unknown): value is StatsResponse {
  return (
    isRecord(value) &&
    isNonnegativeInteger(value.selected_tables) &&
    isNonnegativeInteger(value.available_tables) &&
    isNonnegativeInteger(value.index_range) &&
    (value.totals === null || isStatsTotals(value.totals))
  );
}

function networkError(): ApiError {
  return new ApiError('network_error', 'Could not load tablebase data', true);
}

function rethrowAbort(error: unknown, signal?: AbortSignal): void {
  signal?.throwIfAborted();
  if (error instanceof Error && error.name === 'AbortError') throw error;
}

async function readBody(
  response: Response,
  signal?: AbortSignal,
): Promise<unknown> {
  signal?.throwIfAborted();
  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    rethrowAbort(error, signal);
    if (response.ok && !(error instanceof SyntaxError)) throw networkError();
  }
  return body;
}

function responseError(response: Response, body: unknown): ApiError {
  const retry = response.status >= 500;
  if (isRecord(body) && isRecord(body.error)) {
    const { code, message } = body.error;
    if (typeof code === 'string' && typeof message === 'string') {
      return new ApiError(code, message, retry);
    }
  }
  return new ApiError(
    'http_error',
    `Could not load tablebase data (HTTP ${response.status})`,
    retry,
  );
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    function abort() {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener('abort', abort, { once: true });
  });
}
