import { sseDataToIterable } from "./sse";
import { KieError } from "./types";
import { KieGemini4NeonOpenaiChatCompletionsRequestSchema } from "./zod";
import type { ApicitySchema } from "./types";
import type { KieGemini4NeonOpenaiChatCompletionsRequest } from "./zod";
import { createTransport } from "./transport";

export interface KieGemini4NeonOpenaiChatMessage {
  role?: string;
  content?: string | null;
  [key: string]: unknown;
}

export interface KieGemini4NeonOpenaiChatDelta {
  role?: string;
  content?: string | null;
  [key: string]: unknown;
}

export interface KieGemini4NeonOpenaiChatChoice {
  index?: number;
  message?: KieGemini4NeonOpenaiChatMessage;
  delta?: KieGemini4NeonOpenaiChatDelta;
  finish_reason?: string | null;
  [key: string]: unknown;
}

export interface KieGemini4NeonOpenaiPromptTokensDetails {
  cached_tokens?: number;
  [key: string]: unknown;
}

export interface KieGemini4NeonOpenaiCompletionTokensDetails {
  reasoning_tokens?: number;
  audio_tokens?: number;
  text_tokens?: number;
  [key: string]: unknown;
}

export interface KieGemini4NeonOpenaiChatUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  prompt_tokens_details?: KieGemini4NeonOpenaiPromptTokensDetails;
  completion_tokens_details?: KieGemini4NeonOpenaiCompletionTokensDetails;
  [key: string]: unknown;
}

export interface KieGemini4NeonOpenaiChatCompletionResponse {
  id?: string;
  object?: string;
  created?: number;
  model?: string;
  choices?: KieGemini4NeonOpenaiChatChoice[];
  usage?: KieGemini4NeonOpenaiChatUsage;
  credits_consumed?: number;
  [key: string]: unknown;
}

export interface KieGemini4NeonOpenaiChatCompletionChunk {
  id?: string;
  object?: string;
  created?: number;
  model?: string;
  choices?: KieGemini4NeonOpenaiChatChoice[];
  usage?: KieGemini4NeonOpenaiChatUsage;
  // The docs say the last chunk before [DONE] carries usage and credits.
  credits_consumed?: number;
  [key: string]: unknown;
}

export type KieGemini4NeonOpenaiChatCompletionsResult =
  | KieGemini4NeonOpenaiChatCompletionResponse
  | AsyncIterable<KieGemini4NeonOpenaiChatCompletionChunk>;

interface KieGemini4NeonOpenaiChatCompletionsMethod {
  (
    req: KieGemini4NeonOpenaiChatCompletionsRequest,
    signal?: AbortSignal
  ): Promise<KieGemini4NeonOpenaiChatCompletionsResult>;
  schema: ApicitySchema<KieGemini4NeonOpenaiChatCompletionsRequest>;
}

interface KieGemini4NeonOpenaiChatNamespace {
  completions: KieGemini4NeonOpenaiChatCompletionsMethod;
}

interface KieGemini4NeonOpenaiV1Namespace {
  chat: KieGemini4NeonOpenaiChatNamespace;
}

interface KieGemini4NeonOpenaiPostNamespace {
  v1: KieGemini4NeonOpenaiV1Namespace;
}

export interface KieGemini4NeonOpenaiProvider {
  gemini4NeonOpenai: {
    post: KieGemini4NeonOpenaiPostNamespace;
  };
}

interface KieGemini4NeonOpenaiErrorBody {
  error?: {
    message?: string;
    type?: string;
  };
  message?: string;
  type?: string;
  msg?: string;
  code?: string | number;
}

function isGemini4NeonOpenaiErrorBody(
  value: unknown
): value is KieGemini4NeonOpenaiErrorBody {
  return typeof value === "object" && value !== null;
}

function codeToString(code: string | number | undefined): string | undefined {
  if (typeof code === "string") return code;
  if (typeof code === "number") return String(code);
  return undefined;
}

function formatGemini4NeonOpenaiError(
  status: number,
  body: unknown
): { message: string; code?: string } {
  if (isGemini4NeonOpenaiErrorBody(body)) {
    if (body.error?.message) {
      return {
        message: `Kie Gemini 4 Neon OpenAI API error ${status}: ${body.error.message}`,
        code: body.error.type,
      };
    }
    if (typeof body.msg === "string") {
      return {
        message: `Kie Gemini 4 Neon OpenAI API error ${status}: ${body.msg}`,
        code: codeToString(body.code),
      };
    }
    if (typeof body.message === "string") {
      return {
        message: `Kie Gemini 4 Neon OpenAI API error ${status}: ${body.message}`,
        code: body.type,
      };
    }
  }

  return { message: `Kie Gemini 4 Neon OpenAI API error: ${status}` };
}

/**
 * Upstream sometimes returns HTTP 200 with a Kie envelope:
 * `{ code: 401, msg: "..." }` (no choices). Surface those as KieError.
 */
function throwIfKieErrorEnvelope(body: unknown): void {
  if (!isGemini4NeonOpenaiErrorBody(body)) return;
  if (typeof body.code !== "number") return;
  if (body.code === 200) return;
  if (
    typeof body === "object" &&
    body !== null &&
    "choices" in body &&
    Array.isArray((body as { choices?: unknown }).choices)
  ) {
    return;
  }

  const formatted = formatGemini4NeonOpenaiError(body.code, body);
  throw new KieError(
    formatted.message,
    body.code,
    body,
    formatted.code ?? codeToString(body.code)
  );
}

async function* parseChatCompletionsStream(
  res: Response,
  onDone?: () => void
): AsyncIterable<KieGemini4NeonOpenaiChatCompletionChunk> {
  try {
    for await (const data of sseDataToIterable(res)) {
      if (data === "[DONE]") {
        break;
      }

      try {
        yield JSON.parse(data) as KieGemini4NeonOpenaiChatCompletionChunk;
      } catch {
        // Ignore keep-alive or non-JSON stream lines.
      }
    }
  } finally {
    onDone?.();
  }
}

function isEventStream(res: Response): boolean {
  return (
    res.headers
      .get("content-type")
      ?.toLowerCase()
      .includes("text/event-stream") ?? false
  );
}

export function createGemini4NeonOpenaiProvider(
  baseURL: string,
  apiKey: string,
  doFetch: typeof fetch,
  timeout: number
): KieGemini4NeonOpenaiProvider {
  const transport = createTransport({
    baseUrl: baseURL.replace(/\/$/, ""),
    timeoutMs: timeout,
    fetchImpl: doFetch,
    defaultHeaders: () => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    parseErrorBody: formatGemini4NeonOpenaiError,
    errorClass: KieError,
    requestFailedPrefix: "Gemini 4 Neon OpenAI chat request failed",
  });

  return {
    gemini4NeonOpenai: {
      post: {
        v1: {
          chat: {
            // POST https://api.kie.ai/gemini-4-neon-openai/v1/chat/completions
            // Docs: https://docs.kie.ai/market/gemini/gemini-4-neon-openai
            completions: Object.assign(
              async function completions(
                req: KieGemini4NeonOpenaiChatCompletionsRequest,
                signal?: AbortSignal
              ): Promise<KieGemini4NeonOpenaiChatCompletionsResult> {
                try {
                  const { response: res, release } = await transport.open(
                    "/gemini-4-neon-openai/v1/chat/completions",
                    {
                      method: "POST",
                      body: JSON.stringify(req),
                      signal,
                    }
                  );

                  let handedOff = false;
                  try {
                    if (isEventStream(res)) {
                      handedOff = true;
                      return parseChatCompletionsStream(res, release);
                    }

                    const data = (await res.json()) as unknown;
                    throwIfKieErrorEnvelope(data);
                    return data as KieGemini4NeonOpenaiChatCompletionResponse;
                  } finally {
                    if (!handedOff) release();
                  }
                } catch (error) {
                  if (error instanceof KieError) throw error;
                  if (error instanceof SyntaxError) {
                    throw new KieError(
                      "Failed to parse Gemini 4 Neon OpenAI chat response",
                      500
                    );
                  }
                  throw new KieError(
                    `Gemini 4 Neon OpenAI chat request failed: ${error}`,
                    500
                  );
                }
              },
              {
                schema: KieGemini4NeonOpenaiChatCompletionsRequestSchema,
              }
            ),
          },
        },
      },
    },
  };
}
