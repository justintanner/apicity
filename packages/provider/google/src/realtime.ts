import { WebSocket } from "ws";
import { GoogleError } from "./types";
import type {
  GoogleBidiGenerateContentClientContentMessage,
  GoogleBidiGenerateContentClientMessage,
  GoogleBidiGenerateContentConnectOptions,
  GoogleBidiGenerateContentConnection,
  GoogleBidiGenerateContentRealtimeInput,
  GoogleBidiGenerateContentRealtimeInputMessage,
  GoogleBidiGenerateContentServerMessage,
  GoogleBidiGenerateContentSessionOptions,
  GoogleBidiGenerateContentToolResponseMessage,
  GoogleLiveModalityTokenCount,
  GoogleLiveServerContent,
  GoogleLiveTranscription,
  GoogleLiveUsageMetadata,
  GoogleLiveVoiceActivity,
} from "./types";
import type {
  GoogleBidiGenerateContentSetup,
  GoogleBidiGenerateContentSetupMessage,
} from "./zod";

export type {
  GoogleBidiGenerateContentClientContentMessage,
  GoogleBidiGenerateContentClientMessage,
  GoogleBidiGenerateContentConnectOptions,
  GoogleBidiGenerateContentConnection,
  GoogleBidiGenerateContentRealtimeInput,
  GoogleBidiGenerateContentRealtimeInputMessage,
  GoogleBidiGenerateContentServerMessage,
  GoogleBidiGenerateContentSessionOptions,
  GoogleBidiGenerateContentSetup,
  GoogleBidiGenerateContentSetupMessage,
  GoogleBidiGenerateContentToolResponseMessage,
  GoogleLiveModalityTokenCount,
  GoogleLiveServerContent,
  GoogleLiveTranscription,
  GoogleLiveUsageMetadata,
  GoogleLiveVoiceActivity,
};

const SOCKET_PATH =
  "/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent";
const VERTEX_LOCATION_RE = /^[a-z0-9-]+$/;
const MAX_FRAME_BYTES = 1024 * 1024;
const DEFAULT_HANDSHAKE_TIMEOUT_MS = 15_000;

// The host carries the caller's credential, so the location is checked
// before any URL is built or any socket is opened.
function assertValidLocation(location: string): void {
  if (typeof location !== "string" || !VERTEX_LOCATION_RE.test(location)) {
    throw new GoogleError(
      "Google Vertex location must be a non-empty region, multi-region or 'global' (e.g. 'us', 'us-central1')",
      400
    );
  }
}

// The documented URL is the regional form below. google-genai builds the
// other two: the global endpoint has no location prefix, and the us and eu
// multi-regions serve the socket on their rep hosts (the prefixed us host
// answers 404 for this path).
function vertexLiveHost(location: string): string {
  if (location === "global") return "aiplatform.googleapis.com";
  if (location === "us" || location === "eu") {
    return `aiplatform.${location}.rep.googleapis.com`;
  }
  return `${location}-aiplatform.googleapis.com`;
}

// An http(s) baseURL maps to that host's socket path (its own path, such as
// the HTTP API's /v1, is not part of the socket path); a ws(s) URL with a
// non-root path is used as given.
export function googleBidiGenerateContentURL(
  location: string,
  baseURL?: string
): string {
  assertValidLocation(location);
  if (baseURL === undefined) {
    return `wss://${vertexLiveHost(location)}${SOCKET_PATH}`;
  }
  let url: URL;
  try {
    url = new URL(baseURL);
  } catch {
    throw new GoogleError("Invalid Live API baseURL", 400);
  }
  if (url.protocol === "https:" || url.protocol === "http:") {
    const scheme = url.protocol === "https:" ? "wss:" : "ws:";
    return `${scheme}//${url.host}${SOCKET_PATH}`;
  }
  if (url.protocol !== "wss:" && url.protocol !== "ws:") {
    throw new GoogleError("Invalid Live API baseURL", 400);
  }
  if (url.pathname === "" || url.pathname === "/") {
    return `${url.protocol}//${url.host}${SOCKET_PATH}${url.search}`;
  }
  return url.toString();
}

function parseServerMessage(
  data: Buffer | ArrayBuffer | Buffer[]
): GoogleBidiGenerateContentServerMessage {
  const buffer = Array.isArray(data)
    ? Buffer.concat(data)
    : Buffer.isBuffer(data)
      ? data
      : Buffer.from(data);
  const parsed = JSON.parse(buffer.toString("utf8")) as unknown;
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Expected a JSON object");
  }
  return parsed as GoogleBidiGenerateContentServerMessage;
}

// WS wss://{location}-aiplatform.googleapis.com/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent
// Docs: https://docs.cloud.google.com/gemini/platform/models/live-api/start-manage-session
//
// Opens the socket only. The caller sends the setup message, waits for
// setupComplete, then streams realtimeInput messages. The server answers the
// upgrade before it checks the credential or the model, so a refusal arrives
// after this promise resolves, as a close frame that reaches onError.
export function connectGoogleBidiGenerateContent(
  options: GoogleBidiGenerateContentConnectOptions
): Promise<GoogleBidiGenerateContentConnection> {
  if (options.signal?.aborted) {
    return Promise.reject(
      new GoogleError("Live API connection cancelled", 499)
    );
  }
  let target: string;
  try {
    target = googleBidiGenerateContentURL(options.location, options.baseURL);
  } catch (error) {
    return Promise.reject(error);
  }
  const auth: Record<string, string> =
    typeof options.oauthToken === "string" && options.oauthToken.length > 0
      ? { Authorization: `Bearer ${options.oauthToken}` }
      : { "x-goog-api-key": options.apiKey ?? "" };
  const timeout = options.timeout ?? DEFAULT_HANDSHAKE_TIMEOUT_MS;

  return new Promise((resolve, reject) => {
    const socket = new WebSocket(target, {
      headers: { ...options.headers, ...auth },
      handshakeTimeout: timeout,
      maxPayload: MAX_FRAME_BYTES,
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
        reject(new GoogleError("Live API connection cancelled", 499));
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
        send(message) {
          if (stopped || socket.readyState !== WebSocket.OPEN) {
            throw new GoogleError("Live API connection is closed", 499);
          }
          if (socket.bufferedAmount > MAX_FRAME_BYTES) {
            close();
            throw new GoogleError("Live API connection is backlogged", 503);
          }
          socket.send(JSON.stringify(message));
        },
      });
    });

    // Server messages are JSON in text or binary frames.
    socket.on("message", (data) => {
      if (stopped) return;
      let message: GoogleBidiGenerateContentServerMessage;
      try {
        message = parseServerMessage(data);
      } catch {
        options.onError?.(new GoogleError("Invalid Live API message", 502));
        close();
        return;
      }
      options.onEvent(message);
    });

    socket.on("unexpected-response", (_request, response) => {
      const status = response.statusCode ?? 502;
      let body = "";
      response.setTimeout(timeout, close);
      response.on("data", (chunk: Buffer) => {
        body += chunk.toString();
        if (body.length > 32_000) {
          reject(
            new GoogleError(
              `Live API handshake failed with HTTP ${status}`,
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
          new GoogleError(
            `Live API handshake failed with HTTP ${status}`,
            status,
            parsed
          )
        );
        close();
      });
      response.on("error", () => {
        reject(
          new GoogleError(
            `Live API handshake failed with HTTP ${status}`,
            status
          )
        );
        close();
      });
    });

    socket.on("error", () => {
      const error = new GoogleError("Live API connection failed", 502);
      if (!opened) reject(error);
      else if (!stopped) {
        failed = true;
        options.onError?.(error);
      }
    });

    // Upstream reports a refused credential, model or setup as a close code
    // and reason, never as an HTTP status: surface any close the caller did
    // not ask for, other than a normal one (1000), as an error.
    socket.on("close", (code, reasonBuffer) => {
      const callerClosed = stopped;
      stopped = true;
      options.signal?.removeEventListener("abort", abort);
      const reason = reasonBuffer.toString("utf8");
      if (!opened) {
        reject(
          new GoogleError("Live API connection closed before opening", 502, {
            closeCode: code,
            reason,
          })
        );
      } else if (!callerClosed && !failed && code !== 1000) {
        options.onError?.(
          new GoogleError(
            reason || `Live API session closed with code ${code}`,
            502,
            { closeCode: code, reason }
          )
        );
      }
      resolveClosed();
      options.onClose?.();
    });
  });
}
