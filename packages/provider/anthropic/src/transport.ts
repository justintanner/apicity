// AUTO-GENERATED from shared/provider-src/transport.ts; do not edit.
// Edit the canonical file and run `pnpm run gen:shared`.
import { guardHeaders } from "./guard-headers";

export interface ParsedErrorBody {
  message: string;
  code?: string;
}

export interface TransportErrorClass<E extends Error> {
  readonly name: string;
  new (message: string, status: number, body?: unknown, code?: string): E;
}

export interface TransportConfig<E extends Error> {
  baseUrl: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
  defaultHeaders: () => Record<string, string>;
  parseErrorBody: (
    status: number,
    body: unknown,
    text: string
  ) => ParsedErrorBody;
  errorClass: TransportErrorClass<E>;
  requestFailedPrefix?: string;
}

export interface TransportCallOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  baseUrl?: string;
  headers?: Record<string, string>;
}

export interface RawRequestOptions extends TransportCallOptions {
  method?: string;
  body?: BodyInit | null;
}

export interface RawResponseHandle {
  response: Response;
  release: () => void;
}

export interface Transport {
  postJson<T>(
    path: string,
    body: unknown,
    opts?: TransportCallOptions
  ): Promise<T>;
  getJson<T>(path: string, opts?: TransportCallOptions): Promise<T>;
  del<T>(path: string, opts?: TransportCallOptions): Promise<T>;
  emptyPost(path: string, opts?: TransportCallOptions): Promise<void>;
  postForm<T>(
    path: string,
    body: BodyInit,
    opts?: TransportCallOptions
  ): Promise<T>;
  getText(path: string, opts?: TransportCallOptions): Promise<string>;
  getBinary(path: string, opts?: TransportCallOptions): Promise<ArrayBuffer>;
  raw<T>(
    path: string,
    opts: RawRequestOptions,
    read: (res: Response) => Promise<T>
  ): Promise<T>;
  raw(path: string, opts?: RawRequestOptions): Promise<Response>;
  open(path: string, opts?: RawRequestOptions): Promise<RawResponseHandle>;
}

// Helper function to safely handle AbortSignal across different environments.
// Returns a cleanup callback that removes the listener from `signal`.
export function attachAbortHandler(
  signal: AbortSignal | undefined,
  controller: AbortController
): () => void {
  if (!signal) return () => {};

  if (signal.aborted) {
    controller.abort();
    return () => {};
  }

  // Handle both standard AbortSignal and node-fetch's AbortSignal
  if (typeof signal.addEventListener === "function") {
    const onAbort = (): void => controller.abort();
    signal.addEventListener("abort", onAbort, { once: true });
    return () => {
      if (typeof signal.removeEventListener === "function") {
        signal.removeEventListener("abort", onAbort);
      }
    };
  }

  return () => {};
}

function providerName(errorClassName: string): string {
  return errorClassName.endsWith("Error")
    ? errorClassName.slice(0, -"Error".length)
    : errorClassName;
}

function mergeHeaders(
  defaults: Record<string, string>,
  methodHeaders: Record<string, string>,
  callHeaders: Record<string, string> | undefined
): Record<string, string> {
  return {
    ...defaults,
    ...methodHeaders,
    ...(callHeaders ?? {}),
  };
}

function parseJson(text: string): unknown {
  if (text.length === 0) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function createTransport<E extends Error>(
  cfg: TransportConfig<E>
): Transport {
  const doFetch = guardHeaders(cfg.fetchImpl ?? fetch);
  const requestFailedPrefix =
    cfg.requestFailedPrefix ??
    `${providerName(cfg.errorClass.name)} request failed`;

  async function parseError(res: Response): Promise<E> {
    const text = await res.text();
    const body = parseJson(text);
    const parsed = cfg.parseErrorBody(res.status, body, text);
    return new cfg.errorClass(parsed.message, res.status, body, parsed.code);
  }

  async function openRaw(
    path: string,
    init: RequestInit,
    opts: TransportCallOptions = {}
  ): Promise<RawResponseHandle> {
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      opts.timeoutMs ?? cfg.timeoutMs
    );
    const release = attachAbortHandler(opts.signal, controller);

    try {
      const res = await doFetch(`${opts.baseUrl ?? cfg.baseUrl}${path}`, {
        ...init,
        headers: mergeHeaders(
          cfg.defaultHeaders(),
          (init.headers ?? {}) as Record<string, string>,
          opts.headers
        ),
        signal: controller.signal,
      });

      if (!res.ok) {
        throw await parseError(res);
      }

      return { response: res, release };
    } catch (error) {
      release();
      if (error instanceof cfg.errorClass) {
        throw error;
      }

      throw new cfg.errorClass(`${requestFailedPrefix}: ${error}`, 500, null);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async function requestAndRead<T>(
    path: string,
    init: RequestInit,
    opts: TransportCallOptions | undefined,
    read: (res: Response) => Promise<T>
  ): Promise<T> {
    const { response, release } = await openRaw(path, init, opts);
    try {
      return await read(response);
    } catch (error) {
      if (error instanceof cfg.errorClass) {
        throw error;
      }

      throw new cfg.errorClass(`${requestFailedPrefix}: ${error}`, 500, null);
    } finally {
      release();
    }
  }

  async function raw<T>(
    path: string,
    opts: RawRequestOptions,
    read: (res: Response) => Promise<T>
  ): Promise<T>;
  async function raw(path: string, opts?: RawRequestOptions): Promise<Response>;
  async function raw<T>(
    path: string,
    opts: RawRequestOptions = {},
    read?: (res: Response) => Promise<T>
  ): Promise<T | Response> {
    const { response, release } = await openRaw(
      path,
      {
        method: opts.method ?? "GET",
        body: opts.body,
        headers: opts.headers,
      },
      opts
    );
    if (!read) {
      return response;
    }
    try {
      return await read(response);
    } finally {
      release();
    }
  }

  return {
    async postJson<T>(
      path: string,
      body: unknown,
      opts?: TransportCallOptions
    ): Promise<T> {
      return await requestAndRead(
        path,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
        opts,
        async (res) => (await res.json()) as T
      );
    },

    async getJson<T>(path: string, opts?: TransportCallOptions): Promise<T> {
      return await requestAndRead(
        path,
        { method: "GET" },
        opts,
        async (res) => (await res.json()) as T
      );
    },

    async del<T>(path: string, opts?: TransportCallOptions): Promise<T> {
      return await requestAndRead(
        path,
        { method: "DELETE" },
        opts,
        async (res) => (await res.json()) as T
      );
    },

    async emptyPost(path: string, opts?: TransportCallOptions): Promise<void> {
      const { release } = await openRaw(path, { method: "POST" }, opts);
      release();
    },

    async postForm<T>(
      path: string,
      body: BodyInit,
      opts?: TransportCallOptions
    ): Promise<T> {
      return await requestAndRead(
        path,
        { method: "POST", body },
        opts,
        async (res) => (await res.json()) as T
      );
    },

    async getText(path: string, opts?: TransportCallOptions): Promise<string> {
      return await requestAndRead(
        path,
        { method: "GET" },
        opts,
        async (res) => await res.text()
      );
    },

    async getBinary(
      path: string,
      opts?: TransportCallOptions
    ): Promise<ArrayBuffer> {
      return await requestAndRead(
        path,
        { method: "GET" },
        opts,
        async (res) => await res.arrayBuffer()
      );
    },

    raw,

    async open(
      path: string,
      opts: RawRequestOptions = {}
    ): Promise<RawResponseHandle> {
      return await openRaw(
        path,
        {
          method: opts.method ?? "GET",
          body: opts.body,
          headers: opts.headers,
        },
        opts
      );
    },
  };
}
