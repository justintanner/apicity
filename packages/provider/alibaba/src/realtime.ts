import { WebSocket } from "ws";
import { AlibabaError } from "./types";
import type {
  AlibabaInferenceClientEvent,
  AlibabaInferenceConnectOptions,
  AlibabaInferenceConnection,
  AlibabaInferenceFinishTaskRequest,
  AlibabaInferenceSentence,
  AlibabaInferenceServerEvent,
  AlibabaInferenceSessionOptions,
} from "./types";
import type { AlibabaInferenceRunTaskRequest } from "./zod";

export type {
  AlibabaInferenceClientEvent,
  AlibabaInferenceConnectOptions,
  AlibabaInferenceConnection,
  AlibabaInferenceFinishTaskRequest,
  AlibabaInferenceRunTaskRequest,
  AlibabaInferenceSentence,
  AlibabaInferenceServerEvent,
  AlibabaInferenceSessionOptions,
};

const DEFAULT_HOST = "dashscope.aliyuncs.com";
const INFERENCE_PATH = "/api-ws/v1/inference";

// Shared host-to-socket URL mapping for DashScope WebSocket endpoints
// (reused by sibling DashScope WebSocket transports such as /api-ws/v1/realtime).
function dashscopeSocketURL(defaultPath: string, baseURL?: string): string {
  if (baseURL === undefined) return `wss://${DEFAULT_HOST}${defaultPath}`;
  let url: URL;
  try {
    url = new URL(baseURL);
  } catch {
    throw new AlibabaError("Invalid inference baseURL", 400);
  }
  if (url.protocol === "https:" || url.protocol === "http:") {
    const scheme = url.protocol === "https:" ? "wss:" : "ws:";
    return `${scheme}//${url.host}${defaultPath}`;
  }
  if (url.protocol !== "wss:" && url.protocol !== "ws:") {
    throw new AlibabaError("Invalid inference baseURL", 400);
  }
  if (url.pathname === "" || url.pathname === "/") {
    return `${url.protocol}//${url.host}${defaultPath}${url.search}`;
  }
  return url.toString();
}

// An http(s) API base (legacy or workspace host) maps to that host's
// inference socket; a ws(s) URL with a path is used as given.
export function alibabaInferenceURL(baseURL?: string): string {
  return dashscopeSocketURL(INFERENCE_PATH, baseURL);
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
