import { WebSocket } from "ws";
import { ElevenLabsError } from "./types";
import type {
  ElevenLabsRealtimeClientEvent,
  ElevenLabsRealtimeConnectOptions,
  ElevenLabsRealtimeConnection,
  ElevenLabsRealtimeServerEvent,
  ElevenLabsSpeechToTextRealtimeAudioOptions,
  ElevenLabsSpeechToTextRealtimeClientMessage,
  ElevenLabsSpeechToTextRealtimeConnectOptions,
  ElevenLabsSpeechToTextRealtimeConnection,
  ElevenLabsSpeechToTextRealtimeEntity,
  ElevenLabsSpeechToTextRealtimeInputAudioChunk,
  ElevenLabsSpeechToTextRealtimeServerMessage,
  ElevenLabsSpeechToTextRealtimeSessionConfig,
  ElevenLabsSpeechToTextRealtimeSessionOptions,
  ElevenLabsSpeechToTextRealtimeUpdateKeyterms,
  ElevenLabsSpeechToTextRealtimeWord,
} from "./types";
import type { ElevenLabsSpeechToTextRealtimeParams } from "./zod";

export type {
  ElevenLabsRealtimeClientEvent,
  ElevenLabsRealtimeConnectOptions,
  ElevenLabsRealtimeConnection,
  ElevenLabsRealtimeServerEvent,
  ElevenLabsSpeechToTextRealtimeAudioOptions,
  ElevenLabsSpeechToTextRealtimeClientMessage,
  ElevenLabsSpeechToTextRealtimeConnectOptions,
  ElevenLabsSpeechToTextRealtimeConnection,
  ElevenLabsSpeechToTextRealtimeEntity,
  ElevenLabsSpeechToTextRealtimeInputAudioChunk,
  ElevenLabsSpeechToTextRealtimeParams,
  ElevenLabsSpeechToTextRealtimeServerMessage,
  ElevenLabsSpeechToTextRealtimeSessionConfig,
  ElevenLabsSpeechToTextRealtimeSessionOptions,
  ElevenLabsSpeechToTextRealtimeUpdateKeyterms,
  ElevenLabsSpeechToTextRealtimeWord,
};

const DEFAULT_SPEECH_TO_TEXT_REALTIME_URL =
  "wss://api.elevenlabs.io/v1/speech-to-text/realtime";
const SPEECH_TO_TEXT_REALTIME_PATH = "/v1/speech-to-text/realtime";
const DEFAULT_CONVAI_REALTIME_URL =
  "wss://api.elevenlabs.io/v1/convai/realtime";
const CONVAI_REALTIME_PATH = "/v1/convai/realtime";
const MAX_FRAME_BYTES = 1024 * 1024;
const REALTIME_MAX_FRAME_BYTES = 8 * 1024 * 1024;
const DEFAULT_HANDSHAKE_TIMEOUT_MS = 15_000;
const DEFAULT_SAMPLE_RATE = 16_000;

// Query parameters in the order the AsyncAPI channel binding lists them.
// Lists are sent as one repeated key per item.
const QUERY_KEYS = [
  "model_id",
  "audio_format",
  "num_channels",
  "use_multi_channel",
  "language_code",
  "secondary_languages",
  "commit_strategy",
  "vad_threshold",
  "vad_silence_threshold_secs",
  "min_speech_duration_ms",
  "min_silence_duration_ms",
  "include_timestamps",
  "include_language_detection",
  "keyterms",
  "no_verbatim",
  "multilang_mode",
  "diarize",
  "infer_speaker_names",
  "entity_detection",
  "entity_redaction",
  "entity_redaction_mode",
  "transcript_edit",
  "filter_background_audio",
  "keepalive_interval_ms",
  "enable_logging",
] as const satisfies ReadonlyArray<keyof ElevenLabsSpeechToTextRealtimeParams>;

// An http(s) API origin (the provider's baseURL, such as
// https://api.elevenlabs.io or a data-residency host like
// https://api.eu.residency.elevenlabs.io) maps to that host's realtime socket;
// a ws(s) URL with a non-root path is used as given.
export function elevenLabsSpeechToTextRealtimeURL(
  params?: ElevenLabsSpeechToTextRealtimeParams,
  baseURL?: string
): string {
  let url: URL;
  if (baseURL === undefined) {
    url = new URL(DEFAULT_SPEECH_TO_TEXT_REALTIME_URL);
  } else {
    let parsed: URL;
    try {
      parsed = new URL(baseURL);
    } catch {
      throw new ElevenLabsError("Invalid realtime speech-to-text baseURL", 400);
    }
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      const scheme = parsed.protocol === "https:" ? "wss:" : "ws:";
      const trimmed = parsed.pathname.replace(/\/+$/, "");
      const pathname = trimmed.endsWith(SPEECH_TO_TEXT_REALTIME_PATH)
        ? trimmed
        : `${trimmed.replace(/\/v1$/, "")}${SPEECH_TO_TEXT_REALTIME_PATH}`;
      url = new URL(`${scheme}//${parsed.host}${pathname}`);
    } else if (parsed.protocol === "wss:" || parsed.protocol === "ws:") {
      const pathname =
        parsed.pathname === "" || parsed.pathname === "/"
          ? SPEECH_TO_TEXT_REALTIME_PATH
          : parsed.pathname;
      url = new URL(
        `${parsed.protocol}//${parsed.host}${pathname}${parsed.search}`
      );
    } else {
      throw new ElevenLabsError("Invalid realtime speech-to-text baseURL", 400);
    }
  }

  if (params) {
    for (const key of QUERY_KEYS) {
      const value = params[key];
      if (value === undefined || value === null) continue;
      url.searchParams.delete(key);
      const values = Array.isArray(value) ? value : [value];
      for (const item of values) url.searchParams.append(key, String(item));
    }
  }
  return url.toString();
}

// pcm_16000 -> 16000, ulaw_8000 -> 8000; the server's default is pcm_16000.
export function elevenLabsSpeechToTextRealtimeSampleRate(
  audioFormat?: string
): number {
  const match = /_(\d+)$/.exec(audioFormat ?? "");
  return match ? Number(match[1]) : DEFAULT_SAMPLE_RATE;
}

function toBase64(chunk: Uint8Array): string {
  return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength).toString(
    "base64"
  );
}

function parseServerMessage(
  data: Buffer | ArrayBuffer | Buffer[]
): ElevenLabsSpeechToTextRealtimeServerMessage {
  const buffer = Array.isArray(data)
    ? Buffer.concat(data)
    : Buffer.isBuffer(data)
      ? data
      : Buffer.from(data);
  const parsed = JSON.parse(buffer.toString("utf8")) as unknown;
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    Array.isArray(parsed) ||
    !("message_type" in parsed) ||
    typeof parsed.message_type !== "string"
  ) {
    throw new Error("Expected a JSON object with a message_type");
  }
  return parsed as ElevenLabsSpeechToTextRealtimeServerMessage;
}

// WS wss://api.elevenlabs.io/v1/speech-to-text/realtime
// Docs: https://elevenlabs.io/docs/api-reference/speech-to-text/v-1-speech-to-text-realtime
//
// The session is configured on the query string (`params`) and authenticated
// with the `xi-api-key` header, so run this on the server. The server opens
// with session_started; the caller then streams input_audio_chunk messages and
// commits. Upstream reports a refused session as an error message (auth_error,
// invalid_request, quota_exceeded, ...) followed by a close, which reach
// onMessage and then onError.
export function connectElevenLabsSpeechToTextRealtime(
  options: ElevenLabsSpeechToTextRealtimeConnectOptions
): Promise<ElevenLabsSpeechToTextRealtimeConnection> {
  if (options.signal?.aborted) {
    return Promise.reject(
      new ElevenLabsError("Realtime speech-to-text connection cancelled", 499)
    );
  }
  let target: string;
  try {
    target = elevenLabsSpeechToTextRealtimeURL(options.params, options.baseURL);
  } catch (error) {
    return Promise.reject(error);
  }
  const sampleRate = elevenLabsSpeechToTextRealtimeSampleRate(
    options.params.audio_format
  );
  const timeout = options.timeout ?? DEFAULT_HANDSHAKE_TIMEOUT_MS;

  return new Promise((resolve, reject) => {
    const socket = new WebSocket(target, {
      headers: { ...options.headers, "xi-api-key": options.apiKey },
      handshakeTimeout: timeout,
      maxPayload: MAX_FRAME_BYTES,
    });
    let opened = false;
    let stopped = false;
    let failed = false;
    // The last error-kind message (invalid_request, auth_error, ...): upstream
    // sends it just before it closes the session.
    let serverError: ElevenLabsSpeechToTextRealtimeServerMessage | undefined;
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
          new ElevenLabsError(
            "Realtime speech-to-text connection cancelled",
            499
          )
        );
      }
      close();
    };
    options.signal?.addEventListener("abort", abort, { once: true });
    if (options.signal?.aborted) abort();

    const sendMessage = (
      message: ElevenLabsSpeechToTextRealtimeClientMessage
    ) => {
      if (stopped || socket.readyState !== WebSocket.OPEN) {
        throw new ElevenLabsError(
          "Realtime speech-to-text connection is closed",
          499
        );
      }
      if (socket.bufferedAmount > MAX_FRAME_BYTES) {
        close();
        throw new ElevenLabsError(
          "Realtime speech-to-text connection is backlogged",
          503
        );
      }
      socket.send(JSON.stringify(message));
    };

    socket.on("open", () => {
      if (stopped) return;
      opened = true;
      resolve({
        closed,
        close,
        send: sendMessage,
        sendAudio(chunk, audioOptions) {
          const message: ElevenLabsSpeechToTextRealtimeInputAudioChunk = {
            message_type: "input_audio_chunk",
            audio_base_64: toBase64(chunk),
            commit: audioOptions?.commit ?? false,
            sample_rate: audioOptions?.sample_rate ?? sampleRate,
          };
          if (audioOptions?.previous_text !== undefined) {
            message.previous_text = audioOptions.previous_text;
          }
          sendMessage(message);
        },
        commit() {
          sendMessage({
            message_type: "input_audio_chunk",
            audio_base_64: "",
            commit: true,
            sample_rate: sampleRate,
          });
        },
      });
    });

    socket.on("message", (data) => {
      if (stopped) return;
      let message: ElevenLabsSpeechToTextRealtimeServerMessage;
      try {
        message = parseServerMessage(data);
      } catch {
        options.onError?.(
          new ElevenLabsError("Invalid realtime speech-to-text message", 502)
        );
        close();
        return;
      }
      if (typeof message.error === "string") serverError = message;
      options.onMessage(message);
    });

    socket.on("unexpected-response", (_request, response) => {
      const status = response.statusCode ?? 502;
      const message = `Realtime speech-to-text handshake failed with HTTP ${status}`;
      let body = "";
      response.setTimeout(timeout, close);
      response.on("data", (chunk: Buffer) => {
        body += chunk.toString();
        if (body.length > 32_000) {
          reject(new ElevenLabsError(message, status));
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
        reject(new ElevenLabsError(message, status, parsed));
        close();
      });
      response.on("error", () => {
        reject(new ElevenLabsError(message, status));
        close();
      });
    });

    socket.on("error", () => {
      const error = new ElevenLabsError(
        "Realtime speech-to-text connection failed",
        502
      );
      if (!opened) reject(error);
      else if (!stopped) {
        failed = true;
        options.onError?.(error);
      }
    });

    // A close the caller did not ask for is surfaced as an error when it is
    // not a normal one (1000) or follows an error-kind message. The error
    // carries the server's error text, its message_type as `code`, and the
    // close code and reason: an unknown model_id is an invalid_request
    // message, then close 1008 "invalid_request".
    socket.on("close", (code, reasonBuffer) => {
      const callerClosed = stopped;
      stopped = true;
      options.signal?.removeEventListener("abort", abort);
      const reason = reasonBuffer.toString("utf8");
      if (!opened) {
        reject(
          new ElevenLabsError(
            "Realtime speech-to-text connection closed before opening",
            502,
            { closeCode: code, reason }
          )
        );
      } else if (
        !callerClosed &&
        !failed &&
        (code !== 1000 || serverError !== undefined)
      ) {
        options.onError?.(
          new ElevenLabsError(
            serverError?.error ||
              reason ||
              `Realtime speech-to-text session closed with code ${code}`,
            502,
            {
              closeCode: code,
              reason,
              ...(serverError === undefined
                ? {}
                : {
                    message_type: serverError.message_type,
                    error: serverError.error,
                  }),
            },
            serverError?.message_type
          )
        );
      }
      resolveClosed();
      options.onClose?.();
    });
  });
}

// An http(s) API origin (such as https://api.elevenlabs.io or a data-residency
// host like https://api.eu.residency.elevenlabs.io) maps to that host's
// /v1/convai/realtime socket; a ws(s) URL with a non-root path is used as given.
export function elevenLabsRealtimeURL(baseURL?: string): string {
  if (baseURL === undefined) return DEFAULT_CONVAI_REALTIME_URL;
  let parsed: URL;
  try {
    parsed = new URL(baseURL);
  } catch {
    throw new ElevenLabsError("Invalid realtime baseURL", 400);
  }
  if (parsed.protocol === "https:" || parsed.protocol === "http:") {
    const scheme = parsed.protocol === "https:" ? "wss:" : "ws:";
    const trimmed = parsed.pathname.replace(/\/+$/, "");
    const pathname = trimmed.endsWith(CONVAI_REALTIME_PATH)
      ? trimmed
      : `${trimmed.replace(/\/v1$/, "")}${CONVAI_REALTIME_PATH}`;
    return new URL(`${scheme}//${parsed.host}${pathname}`).toString();
  }
  if (parsed.protocol === "wss:" || parsed.protocol === "ws:") {
    const pathname =
      parsed.pathname === "" || parsed.pathname === "/"
        ? CONVAI_REALTIME_PATH
        : parsed.pathname;
    return new URL(
      `${parsed.protocol}//${parsed.host}${pathname}${parsed.search}`
    ).toString();
  }
  throw new ElevenLabsError("Invalid realtime baseURL", 400);
}

function parseRealtimeServerEvent(
  data: Buffer | ArrayBuffer | Buffer[]
): ElevenLabsRealtimeServerEvent {
  const buffer = Array.isArray(data)
    ? Buffer.concat(data)
    : Buffer.isBuffer(data)
      ? data
      : Buffer.from(data);
  const parsed = JSON.parse(buffer.toString("utf8")) as unknown;
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    Array.isArray(parsed) ||
    !("type" in parsed) ||
    typeof parsed.type !== "string"
  ) {
    throw new Error("Expected a JSON object with a type");
  }
  return parsed as ElevenLabsRealtimeServerEvent;
}

// OpenAI-compatible Realtime WebSocket transport for
// wss://api.elevenlabs.io/v1/convai/realtime (Eleven Realtime v1 Max / Mini).
//
// Mint an ephemeral `clientSecret` first with
// `elevenlabs.post.v1.convai.realtime.clientSecrets({ session: { model: "eleven_realtime_v1_max" } })`,
// then connect using that secret.
export function connectElevenLabsRealtime(
  options: ElevenLabsRealtimeConnectOptions
): Promise<ElevenLabsRealtimeConnection> {
  if (options.signal?.aborted) {
    return Promise.reject(
      new ElevenLabsError("Realtime connection cancelled", 499)
    );
  }
  if (!options.clientSecret) {
    return Promise.reject(
      new ElevenLabsError("Realtime requires a clientSecret", 400)
    );
  }
  let target: string;
  try {
    target = elevenLabsRealtimeURL(options.baseURL);
  } catch (error) {
    return Promise.reject(error);
  }
  const timeout = options.timeout ?? DEFAULT_HANDSHAKE_TIMEOUT_MS;

  return new Promise((resolve, reject) => {
    const socket = new WebSocket(target, {
      headers: {
        ...options.headers,
        Authorization: `Bearer ${options.clientSecret}`,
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
        reject(new ElevenLabsError("Realtime connection cancelled", 499));
      }
      close();
    };
    options.signal?.addEventListener("abort", abort, { once: true });
    if (options.signal?.aborted) abort();

    const sendEvent = (event: ElevenLabsRealtimeClientEvent) => {
      if (stopped || socket.readyState !== WebSocket.OPEN) {
        throw new ElevenLabsError("Realtime connection is closed", 499);
      }
      if (socket.bufferedAmount > REALTIME_MAX_FRAME_BYTES) {
        close();
        throw new ElevenLabsError("Realtime connection is backlogged", 503);
      }
      socket.send(JSON.stringify(event));
    };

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
      });
    });

    socket.on("message", (data, binary) => {
      if (stopped) return;
      let event: ElevenLabsRealtimeServerEvent;
      try {
        if (binary) throw new Error("Expected a JSON text event");
        event = parseRealtimeServerEvent(data);
      } catch {
        options.onError?.(new ElevenLabsError("Invalid realtime event", 502));
        close();
        return;
      }
      options.onEvent(event);
    });

    socket.on("unexpected-response", (_request, response) => {
      const status = response.statusCode ?? 502;
      const message = `Realtime handshake failed with HTTP ${status}`;
      let body = "";
      response.setTimeout(timeout, close);
      response.on("data", (chunk: Buffer) => {
        body += chunk.toString();
        if (body.length > 32_000) {
          reject(new ElevenLabsError(message, status));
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
        reject(new ElevenLabsError(message, status, parsed));
        close();
      });
      response.on("error", () => {
        reject(new ElevenLabsError(message, status));
        close();
      });
    });

    socket.on("error", () => {
      const error = new ElevenLabsError("Realtime connection failed", 502);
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
          new ElevenLabsError(
            "Realtime connection closed before opening",
            502,
            { closeCode: code, reason }
          )
        );
      } else if (!callerClosed && !failed && code !== 1000) {
        const status = code === 4001 ? 401 : 502;
        options.onError?.(
          new ElevenLabsError(
            reason || `Realtime session closed with code ${code}`,
            status,
            { closeCode: code, reason }
          )
        );
      }
      resolveClosed();
      options.onClose?.();
    });
  });
}
