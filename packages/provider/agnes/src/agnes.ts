import { guardHeaders } from "./guard-headers";
import { attachExamples } from "./example";
import { AgnesError, isAgnesErrorBody } from "./types";
import type {
  AgnesAgnesapiRequest,
  AgnesOptions,
  AgnesProvider,
  AgnesV1VideosRequest,
  AgnesVideoCreateResponse,
  AgnesVideoTask,
} from "./types";
import { AgnesAgnesapiRequestSchema, AgnesV1VideosRequestSchema } from "./zod";

interface AgnesErrorFields {
  code?: string | number;
  message?: string;
  type?: string;
}

// Every gateway error is `{ error: { code, message, type? } }`; `code` is a
// number (404) or a string, and an empty string carries nothing.
// Agnes answers errors in two envelopes: `{ error: { code, message, type } }`
// from the API, and a flat `{ code, message, data }` from its gateway, such
// as the 503 `video_queue_full` a create gets while the video queue is full.
function errorFields(body: unknown): AgnesErrorFields {
  if (!isAgnesErrorBody(body)) {
    if (body === null || typeof body !== "object") return {};
    const { code, message } = body as Record<string, unknown>;
    if (typeof message !== "string") return {};
    return {
      code:
        typeof code === "string" && code !== ""
          ? code
          : typeof code === "number"
            ? code
            : undefined,
      message,
    };
  }
  const { code, message, type } = body.error;
  return {
    code: code === "" ? undefined : code,
    message,
    type: typeof type === "string" ? type : undefined,
  };
}

// Keys in the order given, so equal requests build equal URLs.
function queryString(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

// Drops trailing slashes in one linear pass. A `/\/+$/` replace backtracks
// quadratically on a caller's long run of slashes (CodeQL js/polynomial-redos).
function trimTrailingSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url.charCodeAt(end - 1) === 47) end--;
  return url.slice(0, end);
}

export function createAgnes(options: AgnesOptions = {}): AgnesProvider {
  const baseURL = trimTrailingSlashes(
    options.baseURL ?? "https://apihub.agnes-ai.com"
  );
  const doFetch = guardHeaders(options.fetch ?? fetch);
  const timeout = options.timeout ?? 180000;

  function apiKey(): string {
    const key = options.apiKey ?? process.env.AGNES_AI_API_KEY;
    if (!key) {
      throw new AgnesError(
        "Agnes API key is required. Pass apiKey or set AGNES_AI_API_KEY.",
        401
      );
    }
    return key;
  }

  async function request<T>(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
    signal?: AbortSignal
  ): Promise<T> {
    const key = apiKey();
    const controller = new AbortController();
    const relayAbort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener("abort", relayAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await doFetch(`${baseURL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${key}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
      });
      const raw = (await response.text()).replaceAll(key, "[REDACTED]");
      let parsed: unknown = raw;
      try {
        parsed = JSON.parse(raw) as unknown;
      } catch {
        /* Keep non-JSON answers as text. */
      }
      if (!response.ok) {
        const { code, message, type } = errorFields(parsed);
        throw new AgnesError(
          `Agnes API error ${response.status}: ${message ?? raw.slice(0, 200)}`,
          response.status,
          parsed,
          code,
          type
        );
      }
      if (
        parsed === null ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        throw new AgnesError(
          "Agnes API returned invalid JSON",
          response.status,
          parsed
        );
      }
      return parsed as T;
    } catch (error) {
      if (error instanceof AgnesError) throw error;
      if (signal?.aborted)
        throw new AgnesError("Agnes request aborted by caller", 499);
      if (controller.signal.aborted)
        throw new AgnesError("Agnes request timed out", 408);
      throw new AgnesError(
        `Agnes request failed: ${(error instanceof Error ? error.message : String(error)).replaceAll(key, "[REDACTED]")}`,
        500
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", relayAbort);
    }
  }

  return attachExamples({
    v1: {
      // POST https://apihub.agnes-ai.com/v1/videos
      // Docs: https://wiki.agnes-ai.com/en/docs/agnes-video-30-preview
      videos: Object.assign(
        async (req: AgnesV1VideosRequest, signal?: AbortSignal) => {
          return request<AgnesVideoCreateResponse>(
            "POST",
            "/v1/videos",
            req,
            signal
          );
        },
        { schema: AgnesV1VideosRequestSchema }
      ),
    },
    // GET https://apihub.agnes-ai.com/agnesapi{query}
    // Docs: https://wiki.agnes-ai.com/en/docs/agnes-video-30-preview
    agnesapi: Object.assign(
      async (req: AgnesAgnesapiRequest, signal?: AbortSignal) => {
        const query = queryString({
          video_id: req.video_id,
          model_name: req.model_name,
        });
        return request<AgnesVideoTask>(
          "GET",
          `/agnesapi${query}`,
          undefined,
          signal
        );
      },
      { schema: AgnesAgnesapiRequestSchema }
    ),
  });
}
