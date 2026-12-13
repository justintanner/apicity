import { WebSocket } from "ws";
import { OpenAiError } from "./types";
import type {
  OpenAiLiveClientEvent,
  OpenAiLiveConnection,
  OpenAiLiveConnectOptions,
  OpenAiLiveServerEvent,
  OpenAiLiveSessionOptions,
  OpenAiLiveSessionUsage,
} from "./types";
import type { OpenAiRealtimeSessionCreateRequest } from "./zod";

export interface OpenAiRealtimeServerEvent {
  type: string;
  event_id?: string;
  item_id?: string;
  call_id?: string;
  name?: string;
  arguments?: string;
  delta?: string;
  transcript?: string;
  content_index?: number;
  audio_start_ms?: number;
  audio_end_ms?: number;
  response_id?: string;
  response?: Record<string, unknown>;
  session?: Record<string, unknown>;
  item?: Record<string, unknown>;
  error?: { type?: string; code?: string; message?: string; event_id?: string };
  [key: string]: unknown;
}

export type OpenAiRealtimeClientEvent = (
  | { type: "session.update"; session: OpenAiRealtimeSessionCreateRequest }
  | {
      type: "conversation.item.create";
      item: Record<string, unknown>;
      previous_item_id?: string;
    }
  | {
      type: "conversation.item.truncate";
      item_id: string;
      content_index: number;
      audio_end_ms: number;
    }
  | { type: "conversation.item.delete"; item_id: string }
  | { type: "response.create"; response?: Record<string, unknown> }
  | { type: "response.cancel"; response_id?: string }
  | { type: "input_audio_buffer.append"; audio: string }
  | {
      type:
        | "input_audio_buffer.clear"
        | "input_audio_buffer.commit"
        | "output_audio_buffer.clear";
    }
) & { event_id?: string };

export interface OpenAiRealtimeConnection {
  send(event: OpenAiRealtimeClientEvent): void;
  close(): void;
  readonly closed: Promise<void>;
}

export interface OpenAiRealtimeConnectOptions {
  apiKey: string;
  callId?: string;
  model?: string;
  baseURL?: string;
  timeout?: number;
  signal?: AbortSignal;
  onEvent: (event: OpenAiRealtimeServerEvent) => void;
  onError?: (error: Error) => void;
  onClose?: () => void;
}

export function connectOpenAiRealtime(
  options: OpenAiRealtimeConnectOptions
): Promise<OpenAiRealtimeConnection> {
  if (options.signal?.aborted) {
    return Promise.reject(
      new OpenAiError("Realtime connection cancelled", 499)
    );
  }
  const url = new URL(options.baseURL ?? "wss://api.openai.com/v1/realtime");
  if (options.callId) url.searchParams.set("call_id", options.callId);
  else if (options.model) url.searchParams.set("model", options.model);
  else
    return Promise.reject(
      new OpenAiError("Realtime requires a call ID or model", 400)
    );

  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, {
      headers: { Authorization: `Bearer ${options.apiKey}` },
      handshakeTimeout: options.timeout ?? 15_000,
      maxPayload: 8 * 1024 * 1024,
    });
    let opened = false;
    let stopped = false;
    let resolveClosed: () => void = () => undefined;
    const closed = new Promise<void>((done) => {
      resolveClosed = done;
    });
    const close = () => {
      if (stopped) return;
      stopped = true;
      socket.terminate();
    };
    const abort = () => {
      reject(new OpenAiError("Realtime connection cancelled", 499));
      close();
    };
    options.signal?.addEventListener("abort", abort, { once: true });
    if (options.signal?.aborted) abort();
    socket.on("open", () => {
      if (stopped) return;
      opened = true;
      resolve({
        closed,
        close,
        send(event) {
          if (stopped || socket.readyState !== WebSocket.OPEN) {
            throw new OpenAiError("Realtime connection is closed", 499);
          }
          socket.send(JSON.stringify(event));
        },
      });
    });
    socket.on("message", (data, binary) => {
      if (stopped) return;
      let event: unknown;
      try {
        if (binary) throw new Error("Expected a JSON text event");
        event = JSON.parse(data.toString()) as unknown;
        if (
          typeof event !== "object" ||
          event === null ||
          !("type" in event) ||
          typeof event.type !== "string"
        ) {
          throw new Error("Missing event type");
        }
      } catch {
        options.onError?.(new OpenAiError("Invalid Realtime event", 502));
        close();
        return;
      }
      options.onEvent(event as OpenAiRealtimeServerEvent);
    });
    socket.on("error", () => {
      const error = new OpenAiError("Realtime connection failed", 502);
      if (!opened) reject(error);
      else if (!stopped) options.onError?.(error);
    });
    socket.on("close", () => {
      stopped = true;
      options.signal?.removeEventListener("abort", abort);
      if (!opened)
        reject(
          new OpenAiError("Realtime connection closed before opening", 502)
        );
      resolveClosed();
      options.onClose?.();
    });
  });
}

// --- GPT-Live primary WebSocket --------------------------------------------

export type {
  OpenAiLiveClientEvent,
  OpenAiLiveConnection,
  OpenAiLiveConnectOptions,
  OpenAiLiveServerEvent,
  OpenAiLiveSessionOptions,
  OpenAiLiveSessionUsage,
};

const LIVE_SOCKET_PATH = "/live/sessions";
const LIVE_MAX_FRAME_BYTES = 8 * 1024 * 1024;
const LIVE_DEFAULT_HANDSHAKE_TIMEOUT_MS = 15_000;

// An http(s) baseURL is the API base (its path, such as /v1, is kept) and
// maps to that base's /live/sessions socket. A ws(s) URL with a path is the
// socket URL as given; a bare ws(s) host gets /v1/live/sessions.
export function openAiLiveSessionsURL(baseURL?: string): string {
  if (baseURL === undefined) return "wss://api.openai.com/v1/live/sessions";
  let url: URL;
  try {
    url = new URL(baseURL);
  } catch {
    throw new OpenAiError("Invalid Live baseURL", 400);
  }
  const base = url.pathname.replace(/\/+$/, "");
  if (url.protocol === "https:" || url.protocol === "http:") {
    const scheme = url.protocol === "https:" ? "wss:" : "ws:";
    return `${scheme}//${url.host}${base}${LIVE_SOCKET_PATH}`;
  }
  if (url.protocol !== "wss:" && url.protocol !== "ws:") {
    throw new OpenAiError("Invalid Live baseURL", 400);
  }
  if (base === "") return `${url.protocol}//${url.host}/v1${LIVE_SOCKET_PATH}`;
  return url.toString();
}

function parseLiveEvent(data: Buffer | ArrayBuffer | Buffer[]) {
  const buffer = Array.isArray(data)
    ? Buffer.concat(data)
    : Buffer.isBuffer(data)
      ? data
      : Buffer.from(data);
  const event = JSON.parse(buffer.toString("utf8")) as unknown;
  if (
    typeof event !== "object" ||
    event === null ||
    !("type" in event) ||
    typeof event.type !== "string"
  ) {
    throw new Error("Missing event type");
  }
  return event as OpenAiLiveServerEvent;
}

function liveHandshakeError(status: number, body: unknown): OpenAiError {
  const error =
    typeof body === "object" && body !== null && "error" in body
      ? (body as { error?: { message?: unknown; code?: unknown } }).error
      : undefined;
  const detail = typeof error?.message === "string" ? `: ${error.message}` : "";
  return new OpenAiError(
    `Live handshake failed with HTTP ${status}${detail}`,
    status,
    body,
    typeof error?.code === "string" ? error.code : undefined
  );
}

// WS wss://api.openai.com/v1/live/sessions
// Docs: https://developers.openai.com/api/reference/resources/live
//
// Opens the socket only (no query parameters, Authorization: Bearer). The
// caller sends session.start, waits for session.started, streams
// session.input_audio.append, and ends with session.close, whose
// session.closed carries the final usage. A refused key is an HTTP answer to
// the upgrade; a refused command is an `error` event, after which the server
// may drop the socket. A close the caller did not ask for, other than 1000,
// before session.closed reaches onError with its code.
export function connectOpenAiLive(
  options: OpenAiLiveConnectOptions
): Promise<OpenAiLiveConnection> {
  if (options.signal?.aborted) {
    return Promise.reject(new OpenAiError("Live connection cancelled", 499));
  }
  let target: string;
  try {
    target = openAiLiveSessionsURL(options.baseURL);
  } catch (error) {
    return Promise.reject(error);
  }
  const timeout = options.timeout ?? LIVE_DEFAULT_HANDSHAKE_TIMEOUT_MS;

  return new Promise((resolve, reject) => {
    const socket = new WebSocket(target, {
      headers: {
        ...options.headers,
        Authorization: `Bearer ${options.apiKey}`,
      },
      handshakeTimeout: timeout,
      maxPayload: LIVE_MAX_FRAME_BYTES,
    });
    let opened = false;
    let stopped = false;
    let failed = false;
    let finalized = false;
    let resolveClosed: () => void = () => undefined;
    const closed = new Promise<void>((done) => {
      resolveClosed = done;
    });
    const close = () => {
      if (stopped) return;
      stopped = true;
      socket.terminate();
    };
    const abort = () => {
      if (!opened) reject(new OpenAiError("Live connection cancelled", 499));
      close();
    };
    options.signal?.addEventListener("abort", abort, { once: true });
    if (options.signal?.aborted) abort();

    socket.on("open", () => {
      if (stopped) return;
      opened = true;
      resolve({
        closed,
        close,
        send(event) {
          if (stopped || socket.readyState !== WebSocket.OPEN) {
            throw new OpenAiError("Live connection is closed", 499);
          }
          if (socket.bufferedAmount > LIVE_MAX_FRAME_BYTES) {
            close();
            throw new OpenAiError("Live connection is backlogged", 503);
          }
          socket.send(JSON.stringify(event));
        },
      });
    });

    socket.on("message", (data) => {
      if (stopped) return;
      let event: OpenAiLiveServerEvent;
      try {
        event = parseLiveEvent(data);
      } catch {
        failed = true;
        options.onError?.(new OpenAiError("Invalid Live event", 502));
        close();
        return;
      }
      if (event.type === "session.closed") finalized = true;
      options.onEvent(event);
    });

    socket.on("unexpected-response", (_request, response) => {
      const status = response.statusCode ?? 502;
      let body = "";
      response.setTimeout(timeout, close);
      response.on("data", (chunk: Buffer) => {
        body += chunk.toString();
        if (body.length > 32_000) {
          reject(liveHandshakeError(status, null));
          response.destroy();
          close();
        }
      });
      response.on("end", () => {
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(body) as unknown;
        } catch {
          parsed = null;
        }
        reject(liveHandshakeError(status, parsed));
        close();
      });
      response.on("error", () => {
        reject(liveHandshakeError(status, null));
        close();
      });
    });

    socket.on("error", () => {
      const error = new OpenAiError("Live connection failed", 502);
      if (!opened) reject(error);
      else if (!stopped) {
        failed = true;
        options.onError?.(error);
      }
    });

    socket.on("close", (code, reasonBuffer) => {
      const callerClosed = stopped;
      stopped = true;
      options.signal?.removeEventListener("abort", abort);
      const reason = reasonBuffer.toString("utf8");
      if (!opened) {
        reject(
          new OpenAiError("Live connection closed before opening", 502, {
            closeCode: code,
            reason,
          })
        );
      } else if (!callerClosed && !failed && !finalized && code !== 1000) {
        options.onError?.(
          new OpenAiError(
            reason || `Live session closed with code ${code}`,
            502,
            { closeCode: code, reason }
          )
        );
      }
      resolveClosed();
      options.onClose?.(code, reason);
    });
  });
}
