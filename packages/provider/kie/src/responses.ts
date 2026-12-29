import { KieError } from "./types";
import {
  KieResponsesRequestSchema,
  KieGrokResponsesRequestSchema,
  KieApiResponsesRequestSchema,
  KieOpenAiResponsesRequestSchema,
  KieXaiResponsesRequestSchema,
} from "./zod";
import type { KieResponsesModel, KieResponsesReasoningEffort } from "./zod";
import type { ApicitySchema } from "./types";
import { sseDataToIterable } from "./sse";
import { createTransport } from "./transport";

// Single source of truth: zod.ts derives these from the exported
// KIE_RESPONSES_MODELS array and KieResponsesReasoningEffortSchema. A hand-kept
// copy here had to be widened by hand on every new id or effort level, and the
// `string & {}` hatch below means a stale model copy raises no type error.
export type { KieResponsesModel, KieResponsesReasoningEffort };
export type KieResponsesMessageRole =
  | "user"
  | "assistant"
  | "system"
  | "developer"
  | "tool";
export type KieResponsesInputContentType =
  | "input_text"
  | "input_image"
  | "input_file";
export type KieResponsesToolType = "web_search" | "function";
export type KieResponsesToolChoice = string;

export interface KieResponsesInputText {
  type: "input_text";
  text: string;
}

export interface KieResponsesInputImage {
  type: "input_image";
  image_url: string;
}

export interface KieResponsesInputFile {
  type: "input_file";
  file_url: string;
}

export type KieResponsesInputContent =
  | KieResponsesInputText
  | KieResponsesInputImage
  | KieResponsesInputFile;

export interface KieResponsesInputMessage {
  role: KieResponsesMessageRole;
  content: KieResponsesInputContent[];
}

export interface KieResponsesReasoning {
  effort?: KieResponsesReasoningEffort;
}

export interface KieResponsesWebSearchTool {
  type: "web_search";
}

export interface KieResponsesFunctionTool {
  type: "function";
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export type KieResponsesTool =
  | KieResponsesWebSearchTool
  | KieResponsesFunctionTool;

export interface KieResponsesRequest {
  // Open enum: KieResponsesRequestSchema unions the listed ids with
  // KieOpenAiModelAliasSchema (zod.ts), so a not-yet-listed versioned GPT id
  // such as `gpt-6` validates. `string & {}` mirrors that hatch here without
  // collapsing the union, so editors still autocomplete the listed ids.
  model: KieResponsesModel | (string & {});
  input: string | KieResponsesInputMessage[];
  stream?: boolean;
  reasoning?: KieResponsesReasoning;
  tools?: KieResponsesTool[];
  tool_choice?: KieResponsesToolChoice;
}

export type KieGrokResponsesModel = "grok-4-5" | "grok-4-6";

// Identical to KieResponsesRequest apart from the model literal — Grok 4.5 is
// served through the same Kie Responses machinery as codex/gpt-5-5.
export interface KieGrokResponsesRequest {
  // Open enum: KieGrokResponsesRequestSchema unions the listed ids with
  // KieGrokModelAliasSchema (zod.ts), so a not-yet-listed versioned Grok id
  // such as `grok-5` validates. `string & {}` mirrors that hatch here without
  // collapsing the union, so editors still autocomplete the listed ids.
  model: KieGrokResponsesModel | (string & {});
  input: string | KieResponsesInputMessage[];
  stream?: boolean;
  reasoning?: KieResponsesReasoning;
  tools?: KieResponsesTool[];
  tool_choice?: KieResponsesToolChoice;
}

export type KieApiResponsesModel =
  | "gpt-5-codex"
  | "gpt-5.1-codex"
  | "gpt-5.2-codex"
  | "gpt-5.3-codex"
  | "gpt-5.4-codex";

// Identical to KieResponsesRequest apart from the model literal — the unified
// GPT Codex surface (`POST /api/v1/responses`) shares the same Kie Responses
// machinery as codex/gpt-5-5 and grok/grok-4-5.
export interface KieApiResponsesRequest {
  // Open enum: KieApiResponsesRequestSchema unions the listed ids with
  // KieApiCodexModelAliasSchema (zod.ts), so a not-yet-listed versioned codex
  // id such as `gpt-5.5-codex` validates. `string & {}` mirrors that hatch
  // here without collapsing the union, so editors still autocomplete the
  // listed ids.
  model: KieApiResponsesModel | (string & {});
  input: string | KieResponsesInputMessage[];
  stream?: boolean;
  reasoning?: KieResponsesReasoning;
  tools?: KieResponsesTool[];
  tool_choice?: KieResponsesToolChoice;
}

// Derived from zod.ts so it follows KIE_OPENAI_RESPONSES_MODELS; a hand-kept
// copy here would go stale silently behind the `string & {}` hatch.
export type KieOpenAiResponsesModel = import("./zod").KieOpenAiResponsesModel;

// Kimi K3 and DeepSeek V4.1-Flash share Kie's unified
// `POST /openai/v1/responses` surface. Same Responses machinery as the
// siblings, plus the fields those two families document on top: instructions,
// thinking, and text.format.
export interface KieOpenAiResponsesRequest {
  // Open enum: KieOpenAiResponsesRequestSchema unions the listed ids with
  // KieOpenAiResponsesModelAliasSchema (zod.ts), so a not-yet-listed
  // versioned id such as `kimi-k4` or `deepseek-v4-1` validates. `string & {}`
  // mirrors that hatch here without collapsing the union, so editors still
  // autocomplete the listed ids.
  model: KieOpenAiResponsesModel | (string & {});
  input: string | KieResponsesInputMessage[];
  stream?: boolean;
  instructions?: string;
  reasoning?: KieResponsesReasoning;
  thinking?: import("./zod").KieResponsesThinking;
  tools?: KieResponsesFunctionTool[];
  tool_choice?: string | { type: "function"; name: string };
  text?: import("./zod").KieResponsesText;
}

// Grok Build's `/xai/v1/responses` (https://docs.kie.ai/ai-agent/grok-build):
// the shared Responses contract, with the model set of `GET /xai/v1/models`.
export interface KieXaiResponsesRequest {
  // Open enum: KieXaiResponsesRequestSchema unions the listed ids with a
  // hyphen-only Grok alias (zod.ts), so a not-yet-listed versioned id such as
  // `grok-5` validates. `string & {}` mirrors that hatch here without
  // collapsing the union, so editors still autocomplete the listed ids.
  model: import("./zod").KieXaiResponsesModel | (string & {});
  input: string | KieResponsesInputMessage[];
  stream?: boolean;
  reasoning?: KieResponsesReasoning;
  tools?: KieResponsesTool[];
  tool_choice?: KieResponsesToolChoice;
}

type AssertTrue<T extends true> = T;

// Compile-level pin for the `| (string & {})` hatches above. Request schemas
// accept an unlisted versioned id, so these interfaces must too. Drop a hatch
// (for the Responses, OpenAI and xai requests, drop the hatch here and in
// zod.ts's KieResponsesModel, KieOpenAiResponsesModel or KieXaiResponsesModel,
// which carry their own) and the matching line below stops extending its
// interface, `AssertTrue` sees `false` and errors here. No test can catch
// that on its own: these are erased before any test runs, and the listed ids
// keep working either way. Mirrors KieMediaModelStaysLiteral in zod.ts.
export type KieResponsesRequestTakesUnlistedModel = AssertTrue<
  { model: "gpt-6"; input: string } extends KieResponsesRequest ? true : false
>;
export type KieGrokResponsesRequestTakesUnlistedModel = AssertTrue<
  { model: "grok-5"; input: string } extends KieGrokResponsesRequest
    ? true
    : false
>;
export type KieApiResponsesRequestTakesUnlistedModel = AssertTrue<
  { model: "gpt-5.5-codex"; input: string } extends KieApiResponsesRequest
    ? true
    : false
>;
export type KieOpenAiResponsesRequestTakesUnlistedModel = AssertTrue<
  {
    model: "kimi-k4" | "deepseek-v4-1";
    input: string;
  } extends KieOpenAiResponsesRequest
    ? true
    : false
>;
export type KieXaiResponsesRequestTakesUnlistedModel = AssertTrue<
  { model: "grok-5"; input: string } extends KieXaiResponsesRequest
    ? true
    : false
>;

export interface KieResponsesUsage {
  input_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
  [key: string]: unknown;
}

export interface KieResponsesOutputTextContent {
  type: "output_text";
  text: string;
  annotations?: unknown[];
  [key: string]: unknown;
}

export interface KieResponsesOutputMessage {
  id?: string;
  type: "message";
  role?: string;
  status?: string;
  content?: KieResponsesOutputTextContent[];
  [key: string]: unknown;
}

export interface KieResponsesFunctionCallOutput {
  id?: string;
  type: "function_call";
  call_id?: string;
  name?: string;
  arguments?: string;
  status?: string;
  [key: string]: unknown;
}

export interface KieResponsesReasoningOutput {
  id?: string;
  type: "reasoning";
  summary?: unknown[];
  [key: string]: unknown;
}

export type KieResponsesOutput =
  | KieResponsesOutputMessage
  | KieResponsesFunctionCallOutput
  | KieResponsesReasoningOutput
  | ({ type: string } & Record<string, unknown>);

export interface KieResponsesResponse {
  id?: string;
  object?: string;
  created_at?: number;
  model?: string;
  status?: string;
  output?: KieResponsesOutput[];
  usage?: KieResponsesUsage;
  credits_consumed?: number;
  [key: string]: unknown;
}

export type KieResponsesStreamEvent =
  | ({ type: "response.output_text.delta"; delta?: string } & Record<
      string,
      unknown
    >)
  | ({
      type: "response.function_call_arguments.delta";
      delta?: string;
    } & Record<string, unknown>)
  | ({ type: "response.completed"; response?: KieResponsesResponse } & Record<
      string,
      unknown
    >)
  | { type: "done" }
  | ({ type: string } & Record<string, unknown>);

export interface KieResponsesMethod {
  (
    req: KieResponsesRequest & { stream: true },
    signal?: AbortSignal
  ): Promise<AsyncIterable<KieResponsesStreamEvent>>;
  (
    req: KieResponsesRequest & { stream?: false },
    signal?: AbortSignal
  ): Promise<KieResponsesResponse>;
  (
    req: KieResponsesRequest,
    signal?: AbortSignal
  ): Promise<KieResponsesResponse | AsyncIterable<KieResponsesStreamEvent>>;
  schema: ApicitySchema<KieResponsesRequest>;
}

export interface KieResponsesV1Namespace {
  responses: KieResponsesMethod;
}

export interface KieGrokResponsesMethod {
  (
    req: KieGrokResponsesRequest & { stream: true },
    signal?: AbortSignal
  ): Promise<AsyncIterable<KieResponsesStreamEvent>>;
  (
    req: KieGrokResponsesRequest & { stream?: false },
    signal?: AbortSignal
  ): Promise<KieResponsesResponse>;
  (
    req: KieGrokResponsesRequest,
    signal?: AbortSignal
  ): Promise<KieResponsesResponse | AsyncIterable<KieResponsesStreamEvent>>;
  schema: ApicitySchema<KieGrokResponsesRequest>;
}

export interface KieGrokResponsesV1Namespace {
  responses: KieGrokResponsesMethod;
}

export interface KieApiResponsesMethod {
  (
    req: KieApiResponsesRequest & { stream: true },
    signal?: AbortSignal
  ): Promise<AsyncIterable<KieResponsesStreamEvent>>;
  (
    req: KieApiResponsesRequest & { stream?: false },
    signal?: AbortSignal
  ): Promise<KieResponsesResponse>;
  (
    req: KieApiResponsesRequest,
    signal?: AbortSignal
  ): Promise<KieResponsesResponse | AsyncIterable<KieResponsesStreamEvent>>;
  schema: ApicitySchema<KieApiResponsesRequest>;
}

export interface KieApiResponsesV1Namespace {
  responses: KieApiResponsesMethod;
}

export interface KieOpenAiResponsesMethod {
  (
    req: KieOpenAiResponsesRequest & { stream: true },
    signal?: AbortSignal
  ): Promise<AsyncIterable<KieResponsesStreamEvent>>;
  (
    req: KieOpenAiResponsesRequest & { stream?: false },
    signal?: AbortSignal
  ): Promise<KieResponsesResponse>;
  (
    req: KieOpenAiResponsesRequest,
    signal?: AbortSignal
  ): Promise<KieResponsesResponse | AsyncIterable<KieResponsesStreamEvent>>;
  schema: ApicitySchema<KieOpenAiResponsesRequest>;
}

export interface KieOpenAiResponsesV1Namespace {
  responses: KieOpenAiResponsesMethod;
}

export interface KieXaiResponsesMethod {
  (
    req: KieXaiResponsesRequest & { stream: true },
    signal?: AbortSignal
  ): Promise<AsyncIterable<KieResponsesStreamEvent>>;
  (
    req: KieXaiResponsesRequest & { stream?: false },
    signal?: AbortSignal
  ): Promise<KieResponsesResponse>;
  (
    req: KieXaiResponsesRequest,
    signal?: AbortSignal
  ): Promise<KieResponsesResponse | AsyncIterable<KieResponsesStreamEvent>>;
  schema: ApicitySchema<KieXaiResponsesRequest>;
}

export interface KieXaiResponsesV1Namespace {
  responses: KieXaiResponsesMethod;
}

export interface KieResponsesProvider {
  codex: {
    v1: KieResponsesV1Namespace;
  };
  grok: {
    v1: KieGrokResponsesV1Namespace;
  };
  openai: {
    v1: KieOpenAiResponsesV1Namespace;
  };
  xai: {
    v1: KieXaiResponsesV1Namespace;
  };
  api: {
    v1: KieApiResponsesV1Namespace;
  };
}

async function* parseResponsesStream(
  res: Response,
  onDone?: () => void
): AsyncIterable<KieResponsesStreamEvent> {
  try {
    for await (const payload of sseDataToIterable(res)) {
      if (payload === "[DONE]") {
        yield { type: "done" };
        continue;
      }

      try {
        yield JSON.parse(payload) as KieResponsesStreamEvent;
      } catch {
        yield { type: "raw", data: payload };
      }
    }
  } finally {
    onDone?.();
  }
}

function codeToString(code: string | number | undefined): string | undefined {
  if (typeof code === "string") return code;
  if (typeof code === "number") return String(code);
  return undefined;
}

function formatResponsesError(
  status: number,
  body: unknown
): { message: string; code?: string } {
  if (typeof body === "object" && body !== null) {
    if ("error" in body) {
      const err = (body as { error?: { message?: unknown; type?: unknown } })
        .error;
      if (typeof err?.message === "string") {
        return {
          message: `Kie Responses API error ${status}: ${err.message}`,
          code: typeof err.type === "string" ? err.type : undefined,
        };
      }
    }

    // Kie business-error envelope (often delivered as HTTP 200):
    // `{ code: 401, msg: "Unauthorized …" }`.
    const envelope = body as { msg?: unknown; code?: unknown };
    if (typeof envelope.msg === "string") {
      return {
        message: `Kie Responses API error ${status}: ${envelope.msg}`,
        code: codeToString(
          typeof envelope.code === "string" || typeof envelope.code === "number"
            ? envelope.code
            : undefined
        ),
      };
    }
  }

  return { message: `Kie Responses API error: ${status}` };
}

/**
 * Upstream sometimes returns HTTP 200 with a Kie envelope:
 * `{ code: 401, msg: "..." }` (no response payload). Surface those as KieError.
 */
function throwIfKieErrorEnvelope(body: unknown): void {
  if (typeof body !== "object" || body === null) return;
  const record = body as {
    code?: unknown;
    output?: unknown;
    status?: unknown;
  };
  if (typeof record.code !== "number") return;
  if (record.code === 200) return;
  // Real Responses payloads include `output` and/or a string `status`
  // (e.g. "completed"); do not treat those as business-error envelopes.
  if (Array.isArray(record.output)) return;
  if (typeof record.status === "string") return;

  const formatted = formatResponsesError(record.code, body);
  throw new KieError(
    formatted.message,
    record.code,
    body,
    formatted.code ?? codeToString(record.code)
  );
}

export function createResponsesProvider(
  baseURL: string,
  apiKey: string,
  doFetch: typeof fetch,
  timeout: number
): KieResponsesProvider {
  const transport = createTransport({
    baseUrl: baseURL.replace(/\/$/, ""),
    timeoutMs: timeout,
    fetchImpl: doFetch,
    defaultHeaders: () => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    parseErrorBody: formatResponsesError,
    errorClass: KieError,
    requestFailedPrefix: "Responses request failed",
  });

  // Shared transport-bound request body for every Kie Responses model. The
  // codex (gpt-5-5), grok (grok-4-5), unified api (gpt-*-codex), openai
  // (kimi-k3 / deepseek-v4-1-flash / the Codex CLI listing) and xai (the Grok
  // Build listing) endpoints differ only in their upstream path and model
  // family, so keep the fetch/stream/error handling in one place.
  async function sendResponsesRequest(
    path: string,
    req:
      | KieResponsesRequest
      | KieGrokResponsesRequest
      | KieApiResponsesRequest
      | KieOpenAiResponsesRequest
      | KieXaiResponsesRequest,
    signal?: AbortSignal
  ): Promise<KieResponsesResponse | AsyncIterable<KieResponsesStreamEvent>> {
    try {
      const headers = req.stream ? { Accept: "text/event-stream" } : undefined;
      const { response: res, release } = await transport.open(path, {
        method: "POST",
        headers,
        body: JSON.stringify(req),
        signal,
      });

      let handedOff = false;
      try {
        if (req.stream) {
          handedOff = true;
          return parseResponsesStream(res, release);
        }

        const json = (await res.json()) as KieResponsesResponse;
        throwIfKieErrorEnvelope(json);
        return json;
      } finally {
        if (!handedOff) release();
      }
    } catch (error) {
      if (error instanceof KieError) throw error;
      if (error instanceof SyntaxError) {
        throw new KieError("Failed to parse responses response", 500);
      }
      throw new KieError(`Responses request failed: ${error}`, 500);
    }
  }

  // POST https://api.kie.ai/codex/v1/responses
  // Docs: https://docs.kie.ai/market/chat/gpt-5-5
  const codexResponses = Object.assign(
    async function responses(
      req: KieResponsesRequest,
      signal?: AbortSignal
    ): Promise<KieResponsesResponse | AsyncIterable<KieResponsesStreamEvent>> {
      return sendResponsesRequest("/codex/v1/responses", req, signal);
    },
    {
      schema: KieResponsesRequestSchema,
    }
  ) as KieResponsesMethod;

  // POST https://api.kie.ai/grok/v1/responses
  // Docs: https://docs.kie.ai/market/grok/grok-4-7
  const grokResponses = Object.assign(
    async function responses(
      req: KieGrokResponsesRequest,
      signal?: AbortSignal
    ): Promise<KieResponsesResponse | AsyncIterable<KieResponsesStreamEvent>> {
      return sendResponsesRequest("/grok/v1/responses", req, signal);
    },
    {
      schema: KieGrokResponsesRequestSchema,
    }
  ) as KieGrokResponsesMethod;

  // POST https://api.kie.ai/api/v1/responses
  // Docs: https://docs.kie.ai/market/codex/gpt-codex
  const apiResponses = Object.assign(
    async function responses(
      req: KieApiResponsesRequest,
      signal?: AbortSignal
    ): Promise<KieResponsesResponse | AsyncIterable<KieResponsesStreamEvent>> {
      return sendResponsesRequest("/api/v1/responses", req, signal);
    },
    {
      schema: KieApiResponsesRequestSchema,
    }
  ) as KieApiResponsesMethod;

  // POST https://api.kie.ai/openai/v1/responses
  // Docs: https://docs.kie.ai/market/kimi/kimi-k3
  const openaiResponses = Object.assign(
    async function responses(
      req: KieOpenAiResponsesRequest,
      signal?: AbortSignal
    ): Promise<KieResponsesResponse | AsyncIterable<KieResponsesStreamEvent>> {
      return sendResponsesRequest("/openai/v1/responses", req, signal);
    },
    {
      schema: KieOpenAiResponsesRequestSchema,
    }
  ) as KieOpenAiResponsesMethod;

  // POST https://api.kie.ai/xai/v1/responses
  // Docs: https://docs.kie.ai/ai-agent/grok-build
  const xaiResponses = Object.assign(
    async function responses(
      req: KieXaiResponsesRequest,
      signal?: AbortSignal
    ): Promise<KieResponsesResponse | AsyncIterable<KieResponsesStreamEvent>> {
      return sendResponsesRequest("/xai/v1/responses", req, signal);
    },
    {
      schema: KieXaiResponsesRequestSchema,
    }
  ) as KieXaiResponsesMethod;

  return {
    codex: {
      v1: {
        responses: codexResponses,
      },
    },
    grok: {
      v1: {
        responses: grokResponses,
      },
    },
    openai: {
      v1: {
        responses: openaiResponses,
      },
    },
    xai: {
      v1: {
        responses: xaiResponses,
      },
    },
    api: {
      v1: {
        responses: apiResponses,
      },
    },
  };
}
