import { WebSocket } from "ws";
import { AlibabaError } from "./types";
import type {
  AlibabaInferenceClientEvent,
  AlibabaInferenceConnectOptions,
  AlibabaInferenceConnection,
  AlibabaInferenceFinishTaskRequest,
  AlibabaInferenceOutput,
  AlibabaInferenceSentence,
  AlibabaInferenceServerEvent,
  AlibabaInferenceSessionOptions,
  AlibabaInferenceUsage,
  AlibabaRealtimeClientEvent,
  AlibabaRealtimeConnectOptions,
  AlibabaRealtimeConnection,
  AlibabaRealtimeServerEvent,
  AlibabaRealtimeSessionOptions,
  AlibabaRealtimeUsage,
} from "./types";
import type {
  AlibabaInferenceContinueTaskRequest,
  AlibabaInferenceRunTaskRequest,
  AlibabaRealtimeParams,
  AlibabaRealtimeSessionUpdateEvent,
} from "./zod";

export type {
  AlibabaInferenceClientEvent,
  AlibabaInferenceConnectOptions,
  AlibabaInferenceConnection,
  AlibabaInferenceContinueTaskRequest,
  AlibabaInferenceFinishTaskRequest,
  AlibabaInferenceOutput,
  AlibabaInferenceRunTaskRequest,
  AlibabaInferenceSentence,
  AlibabaInferenceServerEvent,
  AlibabaInferenceSessionOptions,
  AlibabaInferenceUsage,
  AlibabaRealtimeClientEvent,
  AlibabaRealtimeConnectOptions,
  AlibabaRealtimeConnection,
  AlibabaRealtimeParams,
  AlibabaRealtimeServerEvent,
  AlibabaRealtimeSessionOptions,
  AlibabaRealtimeSessionUpdateEvent,
  AlibabaRealtimeUsage,
};

const DEFAULT_HOST = "dashscope.aliyuncs.com";
const INFERENCE_PATH = "/api-ws/v1/inference";
const REALTIME_PATH = "/api-ws/v1/realtime";

// Shared host-to-socket URL mapping for DashScope WebSocket endpoints
// (/api-ws/v1/inference and /api-ws/v1/realtime). `label` names the socket in
// the error a bad baseURL raises.
function dashscopeSocketURL(
  defaultPath: string,
  baseURL: string | undefined,
  label: string
): string {
  if (baseURL === undefined) return `wss://${DEFAULT_HOST}${defaultPath}`;
  let url: URL;
  try {
    url = new URL(baseURL);
  } catch {
    throw new AlibabaError(`Invalid ${label} baseURL`, 400);
  }
  if (url.protocol === "https:" || url.protocol === "http:") {
    const scheme = url.protocol === "https:" ? "wss:" : "ws:";
    return `${scheme}//${url.host}${defaultPath}`;
  }
  if (url.protocol !== "wss:" && url.protocol !== "ws:") {
    throw new AlibabaError(`Invalid ${label} baseURL`, 400);
  }
  if (url.pathname === "" || url.pathname === "/") {
    return `${url.protocol}//${url.host}${defaultPath}${url.search}`;
  }
  return url.toString();
}

// An http(s) API base (legacy or workspace host) maps to that host's
// inference socket; a ws(s) URL with a path is used as given.
export function alibabaInferenceURL(baseURL?: string): string {
  return dashscopeSocketURL(INFERENCE_PATH, baseURL, "inference");
}

// WS wss://dashscope.aliyuncs.com/api-ws/v1/inference
// Docs: https://www.alibabacloud.com/help/en/model-studio/fun-asr-realtime-websocket-api
export function connectAlibabaInference(
  options: AlibabaInferenceConnectOptions
): Promise<AlibabaInferenceConnection> {
  if (options.signal?.aborted) {
    return Promise.reject(
      new AlibabaError("Inference connection cancelled", 499)
    );
  }
  let target: string;
  try {
    target = alibabaInferenceURL(options.baseURL);
  } catch (error) {
    return Promise.reject(error);
  }

  return new Promise((resolve, reject) => {
    const socket = new WebSocket(target, {
      headers: {
        ...options.headers,
        Authorization: `Bearer ${options.apiKey}`,
      },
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
      if (!opened) {
        reject(new AlibabaError("Inference connection cancelled", 499));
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
            throw new AlibabaError("Inference connection is closed", 499);
          }
          if (socket.bufferedAmount > 1024 * 1024) {
            close();
            throw new AlibabaError("Inference connection is backlogged", 503);
          }
          socket.send(JSON.stringify(event));
        },
        sendAudio(chunk) {
          if (stopped || socket.readyState !== WebSocket.OPEN) {
            throw new AlibabaError("Inference connection is closed", 499);
          }
          if (socket.bufferedAmount > 1024 * 1024) {
            close();
            throw new AlibabaError("Inference connection is backlogged", 503);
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
          !("header" in event) ||
          typeof (event as { header?: { event?: unknown } }).header?.event !==
            "string"
        ) {
          throw new Error("Missing header.event");
        }
      } catch {
        options.onError?.(new AlibabaError("Invalid inference event", 502));
        close();
        return;
      }
      options.onEvent(event as AlibabaInferenceServerEvent);
    });

    socket.on("unexpected-response", (_request, response) => {
      const status = response.statusCode ?? 502;
      let body = "";
      response.setTimeout(options.timeout ?? 15_000, close);
      response.on("data", (chunk: Buffer) => {
        body += chunk.toString();
        if (body.length > 32_000) {
          reject(
            new AlibabaError(
              `Inference handshake failed with HTTP ${status}`,
              status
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
          new AlibabaError(
            `Inference handshake failed with HTTP ${status}`,
            status,
            parsed
          )
        );
        close();
      });
      response.on("error", () => {
        reject(
          new AlibabaError(
            `Inference handshake failed with HTTP ${status}`,
            status
          )
        );
        close();
      });
    });

    socket.on("error", () => {
      const error = new AlibabaError("Inference connection failed", 502);
      if (!opened) reject(error);
      else if (!stopped) options.onError?.(error);
    });

    socket.on("close", () => {
      stopped = true;
      options.signal?.removeEventListener("abort", abort);
      if (!opened) {
        reject(
          new AlibabaError("Inference connection closed before opening", 502)
        );
      }
      resolveClosed();
      options.onClose?.();
    });
  });
}

// -- Realtime (Qwen-Audio-Realtime voice chat) ------------------------------

const REALTIME_MAX_FRAME_BYTES = 8 * 1024 * 1024;
const REALTIME_DEFAULT_HANDSHAKE_TIMEOUT_MS = 15_000;

// The same host mapping as the inference socket, at /api-ws/v1/realtime, with
// the model in the `model` query parameter (it replaces any model already in
// a ws(s) URL given with a path).
export function alibabaRealtimeURL(
  params: AlibabaRealtimeParams,
  baseURL?: string
): string {
  if (typeof params?.model !== "string" || params.model === "") {
    throw new AlibabaError("Realtime requires a model", 400);
  }
  const url = new URL(dashscopeSocketURL(REALTIME_PATH, baseURL, "realtime"));
  url.searchParams.set("model", params.model);
  return url.toString();
}

// DashScope's own error envelope, `{ code, message, request_id }` with no
// `type`: the socket sends it, then drops, when it refuses the session (an
// unknown model answers {"code":"InvalidParameter","message":"Model not
// exist."} after the upgrade has succeeded).
interface DashScopeErrorFrame {
  code: string;
  message: string;
  [key: string]: unknown;
}

function parseRealtimeFrame(
  data: Buffer | ArrayBuffer | Buffer[]
): { event: AlibabaRealtimeServerEvent } | { refusal: DashScopeErrorFrame } {
  const buffer = Array.isArray(data)
    ? Buffer.concat(data)
    : Buffer.isBuffer(data)
      ? data
      : Buffer.from(data);
  const frame = JSON.parse(buffer.toString("utf8")) as unknown;
  if (typeof frame !== "object" || frame === null) {
    throw new Error("Expected a JSON object");
  }
  if ("type" in frame && typeof frame.type === "string") {
    return { event: frame as AlibabaRealtimeServerEvent };
  }
  if (
    "code" in frame &&
    typeof frame.code === "string" &&
    "message" in frame &&
    typeof frame.message === "string"
  ) {
    return { refusal: frame as DashScopeErrorFrame };
  }
  throw new Error("Missing event type");
}

// HTTP status for a DashScope error code (the error-code page's table).
function dashscopeErrorStatus(code: string): number {
  if (code.startsWith("InvalidApiKey")) return 401;
  if (code.includes("AccessDenied")) return 403;
  if (code.startsWith("Throttling")) return 429;
  if (code.startsWith("Invalid")) return 400;
  return 502;
}

function realtimeHandshakeError(status: number, body: unknown): AlibabaError {
  const record =
    typeof body === "object" && body !== null
      ? (body as { code?: unknown; message?: unknown })
      : undefined;
  const detail =
    typeof record?.message === "string" ? `: ${record.message}` : "";
  return new AlibabaError(
    `Realtime handshake failed with HTTP ${status}${detail}`,
    status,
    body,
    typeof record?.code === "string" ? record.code : undefined
  );
}

// WS wss://dashscope.aliyuncs.com/api-ws/v1/realtime
// Docs: https://www.alibabacloud.com/help/en/model-studio/audio-realtime-websocket-access
//
// Opens the socket for params.model (Authorization: Bearer). The server
// answers with session.created; the caller sends session.update, streams
// input_audio_buffer.append (sendAudio) and reads response.audio.delta until
// response.done, whose usage carries the billed tokens. A refused key or
// key is an HTTP answer to the upgrade. A refused model is a DashScope error
// frame ({ code, message }, no `type`) after the upgrade, which reaches
// onError as an AlibabaError with that code before the server drops the
// socket. A refused client event is an `error` event on an open socket, and
// a server_error ends the socket. Any other close the caller did not ask
// for, other than 1000, reaches onError with its code.
export function connectAlibabaRealtime(
  options: AlibabaRealtimeConnectOptions
): Promise<AlibabaRealtimeConnection> {
  if (options.signal?.aborted) {
    return Promise.reject(
      new AlibabaError("Realtime connection cancelled", 499)
    );
  }
  let target: string;
  try {
    target = alibabaRealtimeURL(options.params, options.baseURL);
  } catch (error) {
    return Promise.reject(error);
  }
  const timeout = options.timeout ?? REALTIME_DEFAULT_HANDSHAKE_TIMEOUT_MS;

  return new Promise((resolve, reject) => {
    const socket = new WebSocket(target, {
      headers: {
        ...options.headers,
        Authorization: `Bearer ${options.apiKey}`,
      },
      handshakeTimeout: timeout,
      maxPayload: REALTIME_MAX_FRAME_BYTES,
    });
    let opened = false;
    let stopped = false;
    let failed = false;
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
        reject(new AlibabaError("Realtime connection cancelled", 499));
      }
      close();
    };
    options.signal?.addEventListener("abort", abort, { once: true });
    if (options.signal?.aborted) abort();

    const sendFrame = (event: AlibabaRealtimeClientEvent) => {
      if (stopped || socket.readyState !== WebSocket.OPEN) {
        throw new AlibabaError("Realtime connection is closed", 499);
      }
      if (socket.bufferedAmount > REALTIME_MAX_FRAME_BYTES) {
        close();
        throw new AlibabaError("Realtime connection is backlogged", 503);
      }
      socket.send(JSON.stringify(event));
    };

    socket.on("open", () => {
      if (stopped) return;
      opened = true;
      resolve({
        closed,
        close,
        send: sendFrame,
        sendAudio(chunk) {
          sendFrame({
            type: "input_audio_buffer.append",
            audio: Buffer.from(
              chunk.buffer,
              chunk.byteOffset,
              chunk.byteLength
            ).toString("base64"),
          });
        },
      });
    });

    socket.on("message", (data) => {
      if (stopped) return;
      let frame: ReturnType<typeof parseRealtimeFrame>;
      try {
        frame = parseRealtimeFrame(data);
      } catch {
        failed = true;
        options.onError?.(new AlibabaError("Invalid realtime event", 502));
        close();
        return;
      }
      if ("refusal" in frame) {
        // The server ends the socket after its refusal; that close is not a
        // second error.
        failed = true;
        options.onError?.(
          new AlibabaError(
            frame.refusal.message,
            dashscopeErrorStatus(frame.refusal.code),
            frame.refusal,
            frame.refusal.code
          )
        );
        return;
      }
      options.onEvent(frame.event);
    });

    socket.on("unexpected-response", (_request, response) => {
      const status = response.statusCode ?? 502;
      let body = "";
      response.setTimeout(timeout, close);
      response.on("data", (chunk: Buffer) => {
        body += chunk.toString();
        if (body.length > 32_000) {
          reject(realtimeHandshakeError(status, null));
          response.destroy();
          close();
        }
      });
      response.on("end", () => {
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(body) as unknown;
        } catch {
          parsed = body === "" ? null : body;
        }
        reject(realtimeHandshakeError(status, parsed));
        close();
      });
      response.on("error", () => {
        reject(realtimeHandshakeError(status, null));
        close();
      });
    });

    socket.on("error", () => {
      const error = new AlibabaError("Realtime connection failed", 502);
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
          new AlibabaError("Realtime connection closed before opening", 502, {
            closeCode: code,
            reason,
          })
        );
      } else if (!callerClosed && !failed && code !== 1000) {
        options.onError?.(
          new AlibabaError(
            reason || `Realtime session closed with code ${code}`,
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
