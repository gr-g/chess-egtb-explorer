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

type QueryOptions = { signal?: AbortSignal; onBusy?: () => void };

export class ApiClient {
  private readonly endpoint: URL;
  private readonly fetch: typeof fetch;
  private readonly cache = new Map<string, QueryResponse>();

  constructor(
    base: URL,
    fetcher: typeof fetch = (input, init) => fetch(input, init),
  ) {
    this.endpoint = apiEndpoint(base, 'query');
    this.fetch = fetcher;
  }

  async query(
    fen: string,
    { signal, onBusy }: QueryOptions = {},
  ): Promise<QueryResponse> {
    signal?.throwIfAborted();
    const key = fen.trim().split(/\s+/, 4).join(' ');
    const cached = this.cache.get(key);
    if (cached) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return cached;
    }

    const url = new URL(this.endpoint);
    url.searchParams.set('fen', key);
    for (let attempt = 0; ; attempt++) {
      const response = await this.request(url, signal);
      const body = await readBody(response, signal);
      signal?.throwIfAborted();
      if (response.ok) {
        if (!isQueryResponse(body)) {
          throw new ApiError(
            'invalid_response',
            'Invalid tablebase response',
            false,
          );
        }
        this.cache.delete(key);
        this.cache.set(key, body);
        if (this.cache.size > cacheLimit)
          this.cache.delete(this.cache.keys().next().value!);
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
