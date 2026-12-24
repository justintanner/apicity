import { WebSocket } from "ws";
import { decodeMsgpack, encodeMsgpack } from "./msgpack";
import { FalError } from "./types";
import type {
  FalErrorType,
  FalMaiTranscribe2StreamingRealtimeAudioFormat,
  FalMaiTranscribe2StreamingRealtimeAudioInput,
  FalMaiTranscribe2StreamingRealtimeClientEvent,
  FalMaiTranscribe2StreamingRealtimeConnectOptions,
  FalMaiTranscribe2StreamingRealtimeConnection,
  FalMaiTranscribe2StreamingRealtimeMethod,
  FalMaiTranscribe2StreamingRealtimeServerEvent,
  FalMaiTranscribe2StreamingRealtimeSessionConfig,
  FalMaiTranscribe2StreamingRealtimeSessionOptions,
  FalMaiTranscribe2StreamingRealtimeTranscriptionConfig,
  FalMicrosoftMaiTranscribe2StreamingRealtimeEvent,
  FalMicrosoftMaiTranscribe2StreamingRealtimeEventInput,
  FalMicrosoftMaiTranscribe2StreamingRealtimeParsedEvent,
} from "./types";

export type {
  FalMaiTranscribe2StreamingRealtimeAudioFormat,
  FalMaiTranscribe2StreamingRealtimeAudioInput,
  FalMaiTranscribe2StreamingRealtimeClientEvent,
  FalMaiTranscribe2StreamingRealtimeConnectOptions,
  FalMaiTranscribe2StreamingRealtimeConnection,
  FalMaiTranscribe2StreamingRealtimeMethod,
  FalMaiTranscribe2StreamingRealtimeServerEvent,
  FalMaiTranscribe2StreamingRealtimeSessionConfig,
  FalMaiTranscribe2StreamingRealtimeSessionOptions,
  FalMaiTranscribe2StreamingRealtimeTranscriptionConfig,
  FalMicrosoftMaiTranscribe2StreamingRealtimeEvent,
  FalMicrosoftMaiTranscribe2StreamingRealtimeEventInput,
  FalMicrosoftMaiTranscribe2StreamingRealtimeParsedEvent,
};

const DEFAULT_MAI_TRANSCRIBE_REALTIME_URL =
  "wss://fal.run/microsoft/mai-transcribe-2-streaming/realtime";
const MAI_TRANSCRIBE_REALTIME_PATH =
  "/microsoft/mai-transcribe-2-streaming/realtime";
const MAX_FRAME_BYTES = 1024 * 1024;
const DEFAULT_HANDSHAKE_TIMEOUT_MS = 15_000;

// An http(s) run baseURL (such as https://fal.run or a local test origin)
// maps to that host's realtime socket; a ws(s) URL with an explicit path is
// used as given.
export function falMaiTranscribe2StreamingRealtimeURL(
  baseURL?: string
): string {
  if (baseURL === undefined) return DEFAULT_MAI_TRANSCRIBE_REALTIME_URL;
  let parsed: URL;
  try {
    parsed = new URL(baseURL);
  } catch {
    throw new FalError("Invalid realtime baseURL", 400, "validation_error");
  }
  if (parsed.protocol === "https:" || parsed.protocol === "http:") {
    const scheme = parsed.protocol === "https:" ? "wss:" : "ws:";
    const trimmed = parsed.pathname.replace(/\/+$/, "");
    const pathname = trimmed.endsWith(MAI_TRANSCRIBE_REALTIME_PATH)
      ? trimmed
      : `${trimmed}${MAI_TRANSCRIBE_REALTIME_PATH}`;
    return new URL(
      `${scheme}//${parsed.host}${pathname}${parsed.search}`
    ).toString();
  }
  if (parsed.protocol === "wss:" || parsed.protocol === "ws:") {
    const pathname =
      parsed.pathname === "" || parsed.pathname === "/"
        ? MAI_TRANSCRIBE_REALTIME_PATH
        : parsed.pathname;
    return new URL(
      `${parsed.protocol}//${parsed.host}${pathname}${parsed.search}`
    ).toString();
  }
  throw new FalError("Invalid realtime baseURL", 400, "validation_error");
}

function toBase64(chunk: Uint8Array): string {
  return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength).toString(
    "base64"
  );
}

function toUint8Array(data: Buffer | ArrayBuffer | Buffer[]): Uint8Array {
  if (Array.isArray(data)) {
    const buf = Buffer.concat(data);
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  if (Buffer.isBuffer(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return new Uint8Array(data);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorTypeForStatus(status: number): FalErrorType {
  if (status === 401 || status === 403) return "authorization_error";
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limited";
  if (status === 400 || status === 422) return "validation_error";
  return "server_error";
}

function isAuthErrorMessage(text: string): boolean {
  return /unauthori|invalid key|jwt|credential|auth/i.test(text);
}

function firstHeaderValue(
  value: string | string[] | undefined
): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.length > 0) return value[0];
  return undefined;
}

// WS wss://fal.run/microsoft/mai-transcribe-2-streaming/realtime
// Docs: https://fal.ai/models/microsoft/mai-transcribe-2-streaming/realtime/api
//
// Server-side realtime transport for MAI-Transcribe-2-Streaming on fal.run.
// Authenticates the WebSocket upgrade with `Authorization: Key <apiKey>`, so
// run this on the server (browsers use a short-lived `fal_jwt_token`).
// Client events are sent as binary MessagePack frames; server application
// events arrive as binary MessagePack frames (or JSON text frames), while
// fal runner metadata (`x-fal-message`) is skipped and gateway/runner errors
// (`status: "error"` + close 1008, or `x-fal-error`) surface via `onError` as
// a `FalError`.
export function connectFalMaiTranscribe2StreamingRealtime(
  options: FalMaiTranscribe2StreamingRealtimeConnectOptions
): Promise<FalMaiTranscribe2StreamingRealtimeConnection> {
  if (options.signal?.aborted) {
    return Promise.reject(
      new FalError("Realtime connection cancelled", 499, "server_error")
    );
  }
  let target: string;
  try {
    target = falMaiTranscribe2StreamingRealtimeURL(options.baseURL);
  } catch (error) {
    return Promise.reject(error);
  }
  const timeout = options.timeout ?? DEFAULT_HANDSHAKE_TIMEOUT_MS;

  return new Promise((resolve, reject) => {
    const socket = new WebSocket(target, {
      headers: {
        ...options.headers,
        Authorization: `Key ${options.apiKey}`,
      },
      handshakeTimeout: timeout,
      maxPayload: MAX_FRAME_BYTES,
    });
    let opened = false;
    let stopped = false;
    let failed = false;
    let requestId: string | undefined;
    let gatewayError: { status: string; error: string } | undefined;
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
        reject(
          new FalError("Realtime connection cancelled", 499, "server_error")
        );
      }
      close();
    };
    options.signal?.addEventListener("abort", abort, { once: true });
    if (options.signal?.aborted) abort();

    const sendEvent = (
      event: FalMaiTranscribe2StreamingRealtimeClientEvent
    ) => {
      if (stopped || socket.readyState !== WebSocket.OPEN) {
        throw new FalError(
          "Realtime connection is closed",
          499,
          "server_error"
        );
      }
      if (socket.bufferedAmount > MAX_FRAME_BYTES) {
        close();
        throw new FalError(
          "Realtime connection is backlogged",
          503,
          "server_error"
        );
      }
      socket.send(encodeMsgpack(event), { binary: true });
    };

    socket.on("upgrade", (response) => {
      requestId = firstHeaderValue(response.headers["x-fal-request-id"]);
    });

    socket.on("open", () => {
      if (stopped) return;
      opened = true;
      resolve({
        closed,
        close,
        send: sendEvent,
        sendAudio(chunk) {
          sendEvent({
            type: "input_audio_buffer.append",
            audio: toBase64(chunk),
          });
        },
        commit() {
          sendEvent({ type: "input_audio_buffer.commit" });
        },
      });
    });

    socket.on("message", (data, isBinary) => {
      if (stopped) return;
      let parsed: unknown;
      try {
        const bytes = toUint8Array(data);
        if (isBinary) {
          parsed = decodeMsgpack(bytes);
        } else {
          parsed = JSON.parse(Buffer.from(bytes).toString("utf8")) as unknown;
        }
      } catch {
        failed = true;
        options.onError?.(
          new FalError("Invalid realtime event", 502, "server_error", requestId)
        );
        close();
        return;
      }

      if (!isPlainRecord(parsed)) {
        failed = true;
        options.onError?.(
          new FalError("Invalid realtime event", 502, "server_error", requestId)
        );
        close();
        return;
      }

      if (parsed.type === "x-fal-message") {
        // Runner metadata (e.g. timings); skip silently.
        return;
      }

      if (parsed.type === "x-fal-error") {
        const reason =
          typeof parsed.reason === "string" && parsed.reason
            ? parsed.reason
            : typeof parsed.error === "string" && parsed.error
              ? parsed.error
              : "Fal realtime error";
        failed = true;
        options.onError?.(
          new FalError(
            reason,
            502,
            "server_error",
            requestId,
            undefined,
            parsed
          )
        );
        close();
        return;
      }

      if (parsed.status === "error" && typeof parsed.error === "string") {
        // Fal gateway auth/access error sent right before close code 1008.
        gatewayError = { status: parsed.status, error: parsed.error };
        return;
      }

      if (typeof parsed.type !== "string") {
        failed = true;
        options.onError?.(
          new FalError("Invalid realtime event", 502, "server_error", requestId)
        );
        close();
        return;
      }

      options.onEvent(parsed as FalMaiTranscribe2StreamingRealtimeServerEvent);
    });

    socket.on("unexpected-response", (_request, response) => {
      const status = response.statusCode ?? 502;
      const errType = errorTypeForStatus(status);
      const reqId = firstHeaderValue(response.headers["x-fal-request-id"]);
      const message = `Realtime handshake failed with HTTP ${status}`;
      let body = "";
      response.setTimeout(timeout, close);
      response.on("data", (chunk: Buffer) => {
        body += chunk.toString();
        if (body.length > 32_000) {
          reject(new FalError(message, status, errType, reqId));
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
          new FalError(message, status, errType, reqId, undefined, parsed)
        );
        close();
      });
      response.on("error", () => {
        reject(new FalError(message, status, errType, reqId));
        close();
      });
    });

    socket.on("error", () => {
      const error = new FalError(
        "Realtime connection failed",
        502,
        "server_error",
        requestId
      );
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
          new FalError(
            "Realtime connection closed before opening",
            502,
            "server_error",
            requestId,
            undefined,
            { closeCode: code, reason }
          )
        );
      } else if (
        !callerClosed &&
        !failed &&
        (code !== 1000 || gatewayError !== undefined)
      ) {
        const message =
          gatewayError?.error ||
          reason ||
          `Realtime session closed with code ${code}`;
        const isAuth = code === 1008 || isAuthErrorMessage(message);
        const status = isAuth ? 401 : 502;
        const errType: FalErrorType = isAuth
          ? "authorization_error"
          : "server_error";
        options.onError?.(
          new FalError(message, status, errType, requestId, undefined, {
            closeCode: code,
            reason,
            ...(gatewayError === undefined
              ? {}
              : { status: gatewayError.status, error: gatewayError.error }),
          })
        );
      }
      resolveClosed();
      options.onClose?.();
    });
  });
}
