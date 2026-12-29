import { checkAddress, checkHeaders, guardHeaders } from "./guard-headers";
import {
  ZaiCodingError,
  ZaiCodingOptions,
  ZaiCodingProvider,
  ZaiCodingCallOptions,
  ZaiCodingChatRequest,
  ZaiCodingChatResponse,
  ZaiCodingQuotaLimitResponse,
  ZaiCodingModelUsageResponse,
  ZaiCodingToolUsageResponse,
} from "./types";
import { ZaiCodingChatRequestSchema } from "./zod";
import { attachExamples } from "./example";

// About 25 days. For a longer delay, setTimeout fires at once.
const MAX_DELAY_MS = 2 ** 31 - 1;

interface SendInit {
  method: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
}

interface RequestLimit {
  signal: AbortSignal;
  release: () => void;
}

async function answerError(response: Response): Promise<ZaiCodingError> {
  let body: unknown;
  let detail = response.statusText;
  try {
    body = await response.json();
    detail = JSON.stringify(body);
  } catch {
    // Non-JSON error body — fall back to the status text.
  }
  return new ZaiCodingError(
    `HTTP ${response.status}: ${detail}`,
    response.status,
    body
  );
}

/**
 * Z.ai GLM Coding Plan provider.
 *
 * Wraps the coding-plan chat endpoint (OpenAI-compatible) plus the account
 * usage/quota monitoring endpoints. The coding endpoint is metered against the
 * GLM Coding Plan subscription; the monitor endpoints report how much of that
 * quota has been consumed.
 */
export function createZaiCoding(
  options: ZaiCodingOptions = {}
): ZaiCodingProvider {
  const apiKey = options.apiKey ?? process.env.ZAI_CODING_PLAN_API_KEY ?? "";
  if (!apiKey) {
    throw new ZaiCodingError("ZAI_CODING_PLAN_API_KEY is required");
  }
  const baseURL = options.baseUrl ?? "https://api.z.ai";
  const fetchImpl = guardHeaders(options.fetch ?? fetch);
  const timeout = options.timeout ?? 30000;
  // A timeout of 0 or Infinity is no limit.
  const delay = timeout > 0 ? Math.min(timeout, MAX_DELAY_MS) : MAX_DELAY_MS;

  // What ends a request early: the caller's signal, `timeout`, or whichever
  // comes first. The default timeout is for a call without a signal.
  function limitedBy(
    signal: AbortSignal | undefined,
    controller: AbortController
  ): RequestLimit {
    if (!signal || options.timeout === undefined) {
      return { signal: signal ?? controller.signal, release: () => undefined };
    }
    const abort = (): void => controller.abort(signal.reason);
    if (signal.aborted) abort();
    signal.addEventListener("abort", abort, { once: true });
    return {
      signal: controller.signal,
      release: () => signal.removeEventListener("abort", abort),
    };
  }

  // `timeout` counts until the headers arrive, the caller's signal until the
  // answer has been read.
  async function send<T>(
    path: string,
    init: SendInit,
    auth: "bearer" | "raw",
    read: (response: Response) => Promise<T>
  ): Promise<T> {
    const controller = new AbortController();
    const limit = limitedBy(init.signal, controller);
    const timeoutId = setTimeout(() => controller.abort(), delay);
    try {
      const response = await open(
        path,
        { ...init, signal: limit.signal },
        auth
      ).finally(() => clearTimeout(timeoutId));
      if (!response.ok) throw await answerError(response);
      return await read(response);
    } finally {
      limit.release();
    }
  }

  async function open(
    path: string,
    init: SendInit,
    auth: "bearer" | "raw"
  ): Promise<Response> {
    checkAddress(baseURL);
    checkAddress(path);
    const url = new URL(path, baseURL);
    const headers: Record<string, string> = {
      ...init.headers,
      // Chat uses a Bearer token; the monitor endpoints take the raw key.
      Authorization: auth === "bearer" ? `Bearer ${apiKey}` : apiKey,
    };
    if (init.body !== undefined) headers["Content-Type"] = "application/json";

    try {
      // Headers quotes a value that it refuses, so a bad key is refused first.
      checkHeaders(headers);
      return await fetchImpl(url.toString(), {
        ...init,
        headers: new Headers(headers),
      });
    } catch (error) {
      throw new ZaiCodingError(
        `Failed to reach ${url.toString()}: ${
          error instanceof Error ? error.message : String(error)
        }`,
        undefined,
        error
      );
    }
  }

  // POST helper (Bearer auth). The `make*Request` name drives both the runtime
  // method and the HTTP method the endpoint-walk lint derives for each leaf.
  async function makeJsonRequest<T>(
    path: string,
    body: unknown,
    signal?: AbortSignal
  ): Promise<T> {
    return send(
      path,
      { method: "POST", body: JSON.stringify(body), signal },
      "bearer",
      async (res) => (await res.json()) as T
    );
  }

  // GET helper for the coding-plan monitor reads. These endpoints authenticate
  // with the raw API key in `Authorization` (no `Bearer` prefix).
  async function makeGetRequest<T>(
    path: string,
    signal?: AbortSignal
  ): Promise<T> {
    return send(
      path,
      { method: "GET", headers: { "Accept-Language": "en-US,en" }, signal },
      "raw",
      async (res) => {
        const text = await res.text();
        return text ? (JSON.parse(text) as T) : ({} as T);
      }
    );
  }

  return attachExamples({
    post: {
      api: {
        coding: {
          paas: {
            v4: {
              chat: {
                // POST https://api.z.ai/api/coding/paas/v4/chat/completions
                // Docs: https://docs.z.ai/api-reference/llm/chat-completion
                completions: Object.assign(
                  async (
                    params: ZaiCodingChatRequest,
                    opts?: ZaiCodingCallOptions
                  ): Promise<ZaiCodingChatResponse> => {
                    if (params.stream) {
                      throw new ZaiCodingError(
                        "Streaming is not supported by this client; set stream:false or omit it."
                      );
                    }
                    return makeJsonRequest<ZaiCodingChatResponse>(
                      "/api/coding/paas/v4/chat/completions",
                      params,
                      opts?.signal
                    );
                  },
                  { schema: ZaiCodingChatRequestSchema }
                ),
              },
            },
          },
        },
      },
    },
    get: {
      api: {
        monitor: {
          usage: {
            quota: {
              // GET https://api.z.ai/api/monitor/usage/quota/limit
              // Docs: https://docs.z.ai/api-reference/introduction
              limit: async (
                opts?: ZaiCodingCallOptions
              ): Promise<ZaiCodingQuotaLimitResponse> => {
                return makeGetRequest<ZaiCodingQuotaLimitResponse>(
                  "/api/monitor/usage/quota/limit",
                  opts?.signal
                );
              },
            },
            // GET https://api.z.ai/api/monitor/usage/model-usage
            // Docs: https://docs.z.ai/api-reference/introduction
            modelUsage: async (
              opts?: ZaiCodingCallOptions
            ): Promise<ZaiCodingModelUsageResponse> => {
              return makeGetRequest<ZaiCodingModelUsageResponse>(
                "/api/monitor/usage/model-usage",
                opts?.signal
              );
            },
            // GET https://api.z.ai/api/monitor/usage/tool-usage
            // Docs: https://docs.z.ai/api-reference/introduction
            toolUsage: async (
              opts?: ZaiCodingCallOptions
            ): Promise<ZaiCodingToolUsageResponse> => {
              return makeGetRequest<ZaiCodingToolUsageResponse>(
                "/api/monitor/usage/tool-usage",
                opts?.signal
              );
            },
          },
        },
      },
    },
  });
}
