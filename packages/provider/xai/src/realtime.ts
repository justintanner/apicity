import { WebSocket } from "ws";
import { XaiError } from "./types";
import type {
  XaiRealtimeConversationItem,
  XaiRealtimeSession,
  XaiSttStreamingClientEvent,
  XaiSttStreamingConnectOptions,
  XaiSttStreamingConnection,
  XaiSttStreamingEncoding,
  XaiSttStreamingParams,
  XaiSttStreamingServerEvent,
  XaiSttStreamingSessionOptions,
} from "./types";

export type {
  XaiSttStreamingClientEvent,
  XaiSttStreamingConnectOptions,
  XaiSttStreamingConnection,
  XaiSttStreamingEncoding,
  XaiSttStreamingParams,
  XaiSttStreamingServerEvent,
  XaiSttStreamingSessionOptions,
};

export interface XaiRealtimeServerEvent {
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

export type XaiRealtimeClientEvent = (
  | { type: "session.update"; session: XaiRealtimeSession }
  | {
      type: "conversation.item.create";
      item: XaiRealtimeConversationItem;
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

export interface XaiRealtimeConnection {
  send(event: XaiRealtimeClientEvent): void;
  close(): void;
  readonly closed: Promise<void>;
}

export interface XaiRealtimeConnectOptions {
  apiKey: string;
  callId?: string;
  model?: string;
  baseURL?: string;
  timeout?: number;
  signal?: AbortSignal;
  onEvent: (event: XaiRealtimeServerEvent) => void;
  onError?: (error: Error) => void;
  onClose?: () => void;
}

export function connectXaiRealtime(
  options: XaiRealtimeConnectOptions
): Promise<XaiRealtimeConnection> {
  if (options.signal?.aborted) {
    return Promise.reject(new XaiError("Realtime connection cancelled", 499));
  }
  const url = new URL(options.baseURL ?? "wss://api.x.ai/v1/realtime");
  if (options.callId) url.searchParams.set("call_id", options.callId);
  else if (options.model) url.searchParams.set("model", options.model);
  else
    return Promise.reject(
      new XaiError("Realtime requires a call ID or model", 400)
    );

  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, {
      headers: { Authorization: `Bearer ${options.apiKey}` },
      handshakeTimeout: options.timeout ?? 15_000,
      maxPayload: 1024 * 1024,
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
      reject(new XaiError("Realtime connection cancelled", 499));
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
            throw new XaiError("Realtime connection is closed", 499);
          }
          if (socket.bufferedAmount > 1024 * 1024) {
            close();
            throw new XaiError("Realtime connection is backlogged", 503);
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
        options.onError?.(new XaiError("Invalid Realtime event", 502));
        close();
        return;
      }
      options.onEvent(event as XaiRealtimeServerEvent);
    });
    socket.on("unexpected-response", (_request, response) => {
      let body = "";
      response.setTimeout(options.timeout ?? 15_000, close);
      response.on("data", (chunk: Buffer) => {
        body += chunk.toString();
        if (body.length > 32_000) {
          reject(
            new XaiError(
              "Realtime handshake failed",
              response.statusCode ?? 502
            )
          );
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
        reject(
          new XaiError(
            "Realtime handshake failed",
            response.statusCode ?? 502,
            parsed
          )
        );
        close();
      });
      response.on("error", () => {
        reject(
          new XaiError("Realtime handshake failed", response.statusCode ?? 502)
        );
        close();
      });
    });
    socket.on("error", () => {
      const error = new XaiError("Realtime connection failed", 502);
      if (!opened) reject(error);
      else if (!stopped) options.onError?.(error);
    });
    socket.on("close", () => {
      stopped = true;
      options.signal?.removeEventListener("abort", abort);
      if (!opened)
        reject(new XaiError("Realtime connection closed before opening", 502));
      resolveClosed();
      options.onClose?.();
    });
  });
}

const DEFAULT_STT_URL = "wss://api.x.ai/v1/stt";
const STT_PATH = "/v1/stt";
const MAX_STT_FRAME_BYTES = 1024 * 1024;

// An http(s) API base (such as https://api.x.ai/v1 or https://us.api.x.ai/v1)
// maps to that host's streaming STT socket; a ws(s) URL with an explicit path
// is used as given.
export function xaiSttURL(
  params?: XaiSttStreamingParams,
  baseURL?: string
): string {
  let url: URL;
  if (baseURL === undefined) {
    url = new URL(DEFAULT_STT_URL);
  } else {
    let parsed: URL;
    try {
      parsed = new URL(baseURL);
    } catch {
      throw new XaiError("Invalid STT baseURL", 400);
    }
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      const scheme = parsed.protocol === "https:" ? "wss:" : "ws:";
      const trimmed = parsed.pathname.replace(/\/+$/, "");
      const pathname =
        trimmed === ""
          ? STT_PATH
          : trimmed.endsWith("/stt")
            ? trimmed
            : `${trimmed}/stt`;
      url = new URL(`${scheme}//${parsed.host}${pathname}${parsed.search}`);
    } else if (parsed.protocol === "wss:" || parsed.protocol === "ws:") {
      const pathname =
        parsed.pathname === "" || parsed.pathname === "/"
          ? STT_PATH
          : parsed.pathname;
      url = new URL(
        `${parsed.protocol}//${parsed.host}${pathname}${parsed.search}`
      );
    } else {
      throw new XaiError("Invalid STT baseURL", 400);
    }
  }

  if (params) {
    const setOptional = (
      key: string,
      value: string | number | boolean | undefined
    ) => {
      if (value === undefined) return;
      url.searchParams.set(key, String(value));
    };
    setOptional("model", params.model);
    setOptional("encoding", params.encoding);
    setOptional("sample_rate", params.sample_rate);
    setOptional("interim_results", params.interim_results);
    setOptional("endpointing", params.endpointing);
    if (params.language !== undefined && params.language.length > 0) {
      url.searchParams.set("language", params.language);
    }
    setOptional("format", params.format);
    setOptional("multichannel", params.multichannel);
    setOptional("channels", params.channels);
    setOptional("diarize", params.diarize);
    if (params.keyterm !== undefined) {
      url.searchParams.delete("keyterm");
      for (const term of params.keyterm) {
        url.searchParams.append("keyterm", term);
      }
    }
    setOptional("filler_words", params.filler_words);
    setOptional("smart_turn", params.smart_turn);
    setOptional("smart_turn_timeout", params.smart_turn_timeout);
    setOptional("vad_threshold", params.vad_threshold);
    if (params.redact !== undefined) {
      url.searchParams.delete("redact");
      const values = Array.isArray(params.redact)
        ? params.redact
        : [params.redact];
      for (const value of values) {
        url.searchParams.append("redact", value);
      }
    }
  }

  return url.toString();
}

// WS wss://api.x.ai/v1/stt
// Docs: https://docs.x.ai/developers/model-capabilities/audio/speech-to-text
export function connectXaiStt(
  options: XaiSttStreamingConnectOptions
): Promise<XaiSttStreamingConnection> {
  if (options.signal?.aborted) {
    return Promise.reject(new XaiError("STT connection cancelled", 499));
  }
  let target: string;
  try {
    target = xaiSttURL(options.params, options.baseURL);
  } catch (error) {
    return Promise.reject(error);
  }

  const timeout = options.timeout ?? 15_000;
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(target, {
      headers: {
        ...options.headers,
        Authorization: `Bearer ${options.apiKey}`,
      },
      handshakeTimeout: timeout,
      maxPayload: MAX_STT_FRAME_BYTES,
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
      if (!opened) {
        reject(new XaiError("STT connection cancelled", 499));
      }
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
            throw new XaiError("STT connection is closed", 499);
          }
          if (socket.bufferedAmount > MAX_STT_FRAME_BYTES) {
            close();
            throw new XaiError("STT connection is backlogged", 503);
          }
          socket.send(JSON.stringify(event));
        },
        sendAudio(chunk) {
          if (stopped || socket.readyState !== WebSocket.OPEN) {
            throw new XaiError("STT connection is closed", 499);
          }
          if (socket.bufferedAmount > MAX_STT_FRAME_BYTES) {
            close();
            throw new XaiError("STT connection is backlogged", 503);
          }
          socket.send(chunk, { binary: true });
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
        options.onError?.(new XaiError("Invalid STT event", 502));
        close();
        return;
      }
      options.onEvent(event as XaiSttStreamingServerEvent);
    });

    socket.on("unexpected-response", (_request, response) => {
      const status = response.statusCode ?? 502;
      let body = "";
      response.setTimeout(timeout, close);
      response.on("data", (chunk: Buffer) => {
        body += chunk.toString();
        if (body.length > 32_000) {
          reject(
            new XaiError(`STT handshake failed with HTTP ${status}`, status)
          );
          response.destroy();
          close();
        }
      });
      response.on("end", () => {
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(body) as unknown;
        } catch {
          parsed = body.trim() || null;
        }
        reject(
          new XaiError(
            `STT handshake failed with HTTP ${status}`,
            status,
            parsed
          )
        );
        close();
      });
      response.on("error", () => {
        reject(
          new XaiError(`STT handshake failed with HTTP ${status}`, status)
        );
        close();
      });
    });

    socket.on("error", () => {
      const error = new XaiError("STT connection failed", 502);
      if (!opened) reject(error);
      else if (!stopped) options.onError?.(error);
    });

    socket.on("close", () => {
      stopped = true;
      options.signal?.removeEventListener("abort", abort);
      if (!opened) {
        reject(new XaiError("STT connection closed before opening", 502));
      }
      resolveClosed();
      options.onClose?.();
    });
  });
}
