import { attachExamples } from "./example";
import { sseDataToIterable } from "./sse";
import { Flow2ApiError, isFlow2ApiErrorBody } from "./types";
import {
  Flow2ApiChatCompletionRequestSchema,
  Flow2ApiGenerateContentRequestSchema,
} from "./zod";
import type {
  Flow2ApiChatCompletion,
  Flow2ApiChatCompletionChunk,
  Flow2ApiChatCompletionRequest,
  Flow2ApiV1ChatCompletionsMethod,
  Flow2ApiGenerateContentRequest,
  Flow2ApiGenerateContentResponse,
  Flow2ApiGeminiModel,
  Flow2ApiGeminiModelList,
  Flow2ApiModelAliasList,
  Flow2ApiModelList,
  Flow2ApiOptions,
  Flow2ApiProvider,
  Flow2ApiStreamGenerateContentChunk,
} from "./types";

// Drops trailing slashes in one linear pass. A `/\/+$/` replace backtracks
// quadratically on a caller's long run of slashes (CodeQL js/polynomial-redos).
function trimTrailingSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url.charCodeAt(end - 1) === 47) end--;
  return url.slice(0, end);
}

// The text of either error envelope: FastAPI's `detail` (a string, or a 422
// list of issues) or the Gemini-style `error.message`.
function errorText(parsed: unknown, raw: string): string {
  if (!isFlow2ApiErrorBody(parsed)) return raw.slice(0, 200);
  const { detail, error } = parsed as {
    detail?: unknown;
    error?: { message?: unknown };
  };
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((issue: unknown) => {
        if (issue === null || typeof issue !== "object") return String(issue);
        const { loc, msg } = issue as { loc?: unknown; msg?: unknown };
        const where = Array.isArray(loc) ? loc.join(".") : "";
        return where ? `${where}: ${String(msg)}` : String(msg);
      })
      .join("; ");
  }
  return typeof error?.message === "string" ? error.message : raw.slice(0, 200);
}

// The HTTP status an error event stands for: the OpenAI-style
// `error.status_code` (as the server reads it), else the Gemini-style
// numeric `error.code`, else 500.
function eventStatus(event: unknown): number {
  const error = (event as { error?: { status_code?: unknown; code?: unknown } })
    .error;
  const status = error?.status_code;
  if (typeof status === "number") return status;
  if (typeof status === "string" && /^\d+$/.test(status)) return Number(status);
  return typeof error?.code === "number" ? error.code : 500;
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

export function createFlow2Api(
  options: Flow2ApiOptions = {}
): Flow2ApiProvider {
  const baseURL = trimTrailingSlashes(
    options.baseURL ?? "http://localhost:8000"
  );
  const doFetch = options.fetch ?? fetch;
  const timeout = options.timeout ?? 1500000;

  function apiKey(): string {
    const key = options.apiKey ?? process.env.FLOW2API_API_KEY;
    if (!key) {
      throw new Flow2ApiError(
        "Flow2API key is required. Pass apiKey or set FLOW2API_API_KEY.",
        401
      );
    }
    return key;
  }

  // One controller for the caller's signal and the timeout; done() releases
  // both. A stream keeps it until the iteration ends.
  function abortScope(signal?: AbortSignal) {
    const controller = new AbortController();
    const relayAbort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener("abort", relayAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), timeout);
    return {
      signal: controller.signal,
      done() {
        clearTimeout(timer);
        signal?.removeEventListener("abort", relayAbort);
      },
    };
  }

  function failure(
    error: unknown,
    key: string,
    signal: AbortSignal | undefined,
    scope: AbortSignal
  ): Flow2ApiError {
    if (error instanceof Flow2ApiError) return error;
    if (signal?.aborted)
      return new Flow2ApiError("Flow2API request aborted by caller", 499);
    if (scope.aborted)
      return new Flow2ApiError("Flow2API request timed out", 408);
    return new Flow2ApiError(
      `Flow2API request failed: ${(error instanceof Error ? error.message : String(error)).replaceAll(key, "[REDACTED]")}`,
      500
    );
  }

  function httpError(status: number, raw: string): Flow2ApiError {
    const parsed = parseJson(raw);
    return new Flow2ApiError(
      `Flow2API error ${status}: ${errorText(parsed, raw)}`,
      status,
      parsed
    );
  }

  // Sends the call and rejects a non-2xx answer with its parsed body.
  async function send(
    method: "GET" | "POST",
    path: string,
    body: unknown,
    key: string,
    signal: AbortSignal
  ): Promise<Response> {
    const response = await doFetch(`${baseURL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        // Error text is localized and defaults to Chinese.
        "Accept-Language": "en",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal,
    });
    if (response.ok) return response;
    throw httpError(
      response.status,
      (await response.text()).replaceAll(key, "[REDACTED]")
    );
  }

  async function request<T>(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
    signal?: AbortSignal
  ): Promise<T> {
    const key = apiKey();
    const scope = abortScope(signal);
    try {
      const response = await send(method, path, body, key, scope.signal);
      const raw = (await response.text()).replaceAll(key, "[REDACTED]");
      const parsed = parseJson(raw);
      if (
        parsed === null ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        throw new Flow2ApiError(
          "Flow2API returned invalid JSON",
          response.status,
          parsed
        );
      }
      return parsed as T;
    } catch (error) {
      throw failure(error, key, signal, scope.signal);
    } finally {
      scope.done();
    }
  }

  // Opens a server-sent event stream of JSON events. A rejected request
  // rejects here; an error event mid-stream rejects the iteration.
  async function stream<T>(
    method: "POST",
    path: string,
    body: unknown,
    signal?: AbortSignal
  ): Promise<AsyncIterable<T>> {
    const key = apiKey();
    const scope = abortScope(signal);
    let response: Response;
    try {
      response = await send(method, path, body, key, scope.signal);
    } catch (error) {
      scope.done();
      throw failure(error, key, signal, scope.signal);
    }
    return (async function* () {
      try {
        for await (const data of sseDataToIterable(response)) {
          const raw = data.replaceAll(key, "[REDACTED]");
          const event = parseJson(raw);
          // Skips keep-alive and other non-JSON lines.
          if (event === null || typeof event !== "object") continue;
          if (isFlow2ApiErrorBody(event))
            throw httpError(eventStatus(event), raw);
          yield event as T;
        }
      } catch (error) {
        throw failure(error, key, signal, scope.signal);
      } finally {
        scope.done();
      }
    })();
  }

  return attachExamples({
    v1: {
      // GET http://localhost:8000/v1/models
      // Docs: https://github.com/justintanner/flow2api/blob/main/src/api/routes.py
      models: Object.assign(
        async (signal?: AbortSignal) => {
          return request<Flow2ApiModelList>(
            "GET",
            "/v1/models",
            undefined,
            signal
          );
        },
        {
          // GET http://localhost:8000/v1/models/aliases
          // Docs: https://github.com/justintanner/flow2api/blob/main/src/api/routes.py
          aliases: async (signal?: AbortSignal) => {
            return request<Flow2ApiModelAliasList>(
              "GET",
              "/v1/models/aliases",
              undefined,
              signal
            );
          },
        }
      ),
      chat: {
        // POST http://localhost:8000/v1/chat/completions
        // Docs: https://github.com/justintanner/flow2api/blob/main/README.md
        completions: Object.assign(
          async (req: Flow2ApiChatCompletionRequest, signal?: AbortSignal) => {
            if (req.stream) {
              return stream<Flow2ApiChatCompletionChunk>(
                "POST",
                "/v1/chat/completions",
                req,
                signal
              );
            }
            return request<Flow2ApiChatCompletion>(
              "POST",
              "/v1/chat/completions",
              req,
              signal
            );
          },
          { schema: Flow2ApiChatCompletionRequestSchema }
        ) as Flow2ApiV1ChatCompletionsMethod,
      },
    },
    v1beta: {
      // GET http://localhost:8000/v1beta/models
      // Docs: https://github.com/justintanner/flow2api/blob/main/src/api/routes.py
      models: Object.assign(
        async (signal?: AbortSignal) => {
          return request<Flow2ApiGeminiModelList>(
            "GET",
            "/v1beta/models",
            undefined,
            signal
          );
        },
        {
          // GET http://localhost:8000/v1beta/models/{model}
          // Docs: https://github.com/justintanner/flow2api/blob/main/src/api/routes.py
          retrieve: async (model: string, signal?: AbortSignal) => {
            return request<Flow2ApiGeminiModel>(
              "GET",
              `/v1beta/models/${encodeURIComponent(model)}`,
              undefined,
              signal
            );
          },
          // POST http://localhost:8000/v1beta/models/{model}:generateContent
          // Docs: https://github.com/justintanner/flow2api/blob/main/README.md
          generateContent: Object.assign(
            async (
              model: string,
              req: Flow2ApiGenerateContentRequest,
              signal?: AbortSignal
            ) => {
              return request<Flow2ApiGenerateContentResponse>(
                "POST",
                `/v1beta/models/${encodeURIComponent(model)}:generateContent`,
                req,
                signal
              );
            },
            { schema: Flow2ApiGenerateContentRequestSchema }
          ),
          // POST http://localhost:8000/v1beta/models/{model}:streamGenerateContent
          // Docs: https://github.com/justintanner/flow2api/blob/main/README.md
          streamGenerateContent: Object.assign(
            async (
              model: string,
              req: Flow2ApiGenerateContentRequest,
              signal?: AbortSignal
            ) => {
              return stream<Flow2ApiStreamGenerateContentChunk>(
                "POST",
                `/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent`,
                req,
                signal
              );
            },
            { schema: Flow2ApiGenerateContentRequestSchema }
          ),
        }
      ),
    },
  });
}
