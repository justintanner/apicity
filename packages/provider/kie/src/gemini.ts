import { sseDataToIterable } from "./sse";
import { KieError } from "./types";
import {
  KieGemini36FlashStreamGenerateContentRequestSchema,
  KieGemini37FlashStreamGenerateContentRequestSchema,
  KieGemini38FlashStreamGenerateContentRequestSchema,
  KieGemini4NeonStreamGenerateContentRequestSchema,
} from "./zod";
import type { ApicitySchema } from "./types";
import type {
  KieGemini36FlashStreamGenerateContentRequest,
  KieGemini37FlashStreamGenerateContentRequest,
  KieGemini38FlashStreamGenerateContentRequest,
  KieGemini4NeonStreamGenerateContentRequest,
} from "./zod";
import { createTransport } from "./transport";

export interface KieGeminiFunctionCall {
  args?: Record<string, unknown>;
  name?: string;
  id?: string;
}

export interface KieGeminiResponsePart {
  text?: string;
  functionCall?: KieGeminiFunctionCall;
  thoughtSignature?: string;
  [key: string]: unknown;
}

export interface KieGeminiResponseContent {
  role?: "model" | "user" | string;
  parts?: KieGeminiResponsePart[];
  [key: string]: unknown;
}

export interface KieGeminiCandidate {
  content?: KieGeminiResponseContent;
  finishReason?: string;
  index?: number;
  safetyRatings?: Array<Record<string, unknown>>;
  groundingMetadata?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface KieGeminiUsageMetadata {
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  /**
   * KIE's docs and its 3.x Flash routes use this name; Google's own API, and
   * KIE's Gemini 4 Neon route, send `thoughtsTokenCount`.
   */
  thinkingTokenCount?: number;
  totalTokenCount?: number;
  promptTokenCount?: number;
  [key: string]: unknown;
}

export interface KieGemini36FlashGenerateContentResponse {
  candidates?: KieGeminiCandidate[];
  modelVersion?: string;
  usageMetadata?: KieGeminiUsageMetadata;
  credits_consumed?: number;
  responseId?: string;
  [key: string]: unknown;
}

export type KieGemini36FlashStreamGenerateContentChunk =
  KieGemini36FlashGenerateContentResponse;

export type KieGemini36FlashStreamGenerateContentResult =
  | KieGemini36FlashGenerateContentResponse
  | AsyncIterable<KieGemini36FlashStreamGenerateContentChunk>;

export interface KieGemini37FlashGenerateContentResponse {
  candidates?: KieGeminiCandidate[];
  modelVersion?: string;
  usageMetadata?: KieGeminiUsageMetadata;
  credits_consumed?: number;
  responseId?: string;
  [key: string]: unknown;
}

export type KieGemini37FlashStreamGenerateContentChunk =
  KieGemini37FlashGenerateContentResponse;

export type KieGemini37FlashStreamGenerateContentResult =
  | KieGemini37FlashGenerateContentResponse
  | AsyncIterable<KieGemini37FlashStreamGenerateContentChunk>;

export interface KieGemini38FlashGenerateContentResponse {
  candidates?: KieGeminiCandidate[];
  modelVersion?: string;
  usageMetadata?: KieGeminiUsageMetadata;
  credits_consumed?: number;
  responseId?: string;
  [key: string]: unknown;
}

export type KieGemini38FlashStreamGenerateContentChunk =
  KieGemini38FlashGenerateContentResponse;

export type KieGemini38FlashStreamGenerateContentResult =
  | KieGemini38FlashGenerateContentResponse
  | AsyncIterable<KieGemini38FlashStreamGenerateContentChunk>;

export interface KieGemini4NeonGenerateContentResponse {
  candidates?: KieGeminiCandidate[];
  modelVersion?: string;
  usageMetadata?: KieGeminiUsageMetadata;
  credits_consumed?: number;
  responseId?: string;
  [key: string]: unknown;
}

export type KieGemini4NeonStreamGenerateContentChunk =
  KieGemini4NeonGenerateContentResponse;

export type KieGemini4NeonStreamGenerateContentResult =
  | KieGemini4NeonGenerateContentResponse
  | AsyncIterable<KieGemini4NeonStreamGenerateContentChunk>;

interface KieGemini36FlashStreamGenerateContentMethod {
  (
    req: KieGemini36FlashStreamGenerateContentRequest,
    signal?: AbortSignal
  ): Promise<KieGemini36FlashStreamGenerateContentResult>;
  schema: ApicitySchema<KieGemini36FlashStreamGenerateContentRequest>;
}

interface KieGemini37FlashStreamGenerateContentMethod {
  (
    req: KieGemini37FlashStreamGenerateContentRequest,
    signal?: AbortSignal
  ): Promise<KieGemini37FlashStreamGenerateContentResult>;
  schema: ApicitySchema<KieGemini37FlashStreamGenerateContentRequest>;
}

interface KieGemini38FlashStreamGenerateContentMethod {
  (
    req: KieGemini38FlashStreamGenerateContentRequest,
    signal?: AbortSignal
  ): Promise<KieGemini38FlashStreamGenerateContentResult>;
  schema: ApicitySchema<KieGemini38FlashStreamGenerateContentRequest>;
}

interface KieGemini4NeonStreamGenerateContentMethod {
  (
    req: KieGemini4NeonStreamGenerateContentRequest,
    signal?: AbortSignal
  ): Promise<KieGemini4NeonStreamGenerateContentResult>;
  schema: ApicitySchema<KieGemini4NeonStreamGenerateContentRequest>;
}

interface KieGeminiModelsNamespace {
  gemini36Flash: {
    streamGenerateContent: KieGemini36FlashStreamGenerateContentMethod;
  };
  gemini37Flash: {
    streamGenerateContent: KieGemini37FlashStreamGenerateContentMethod;
  };
  gemini38Flash: {
    streamGenerateContent: KieGemini38FlashStreamGenerateContentMethod;
  };
  gemini4Neon: {
    streamGenerateContent: KieGemini4NeonStreamGenerateContentMethod;
  };
}

interface KieGeminiPostV1Namespace {
  models: KieGeminiModelsNamespace;
}

interface KieGeminiPostNamespace {
  v1: KieGeminiPostV1Namespace;
}

export interface KieGeminiProvider {
  gemini: {
    post: KieGeminiPostNamespace;
  };
}

interface KieGeminiErrorBody {
  error?: {
    code?: string | number;
    message?: string;
    status?: string;
    type?: string;
  };
  message?: string;
  type?: string;
  msg?: string;
  code?: string | number;
}

function isGeminiErrorBody(value: unknown): value is KieGeminiErrorBody {
  return typeof value === "object" && value !== null;
}

function codeToString(code: string | number | undefined): string | undefined {
  if (typeof code === "string") return code;
  if (typeof code === "number") return String(code);
  return undefined;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function formatGeminiError(
  status: number,
  body: unknown
): { message: string; code?: string } {
  if (isGeminiErrorBody(body)) {
    if (body.error?.message) {
      return {
        message: `Kie Gemini API error ${status}: ${body.error.message}`,
        code: body.error.type,
      };
    }
    if (typeof body.msg === "string") {
      return {
        message: `Kie Gemini API error ${status}: ${body.msg}`,
        code: codeToString(body.code),
      };
    }
    if (typeof body.message === "string") {
      return {
        message: `Kie Gemini API error ${status}: ${body.message}`,
        code: body.type,
      };
    }
  }

  return { message: `Kie Gemini API error: ${status}` };
}

/**
 * Upstream sometimes returns HTTP 200 with the Kie envelope
 * `{ code: 401, msg: "..." }` and no candidates. A top-level `error` object
 * (KIE docs' `{ error: { message, type } }`, listed there for 400 and 401, or
 * Google's `{ error: { code, message, status } }`) gets the same treatment,
 * though that form has not been seen at HTTP 200. Surface those as KieError.
 * Each leaf that calls this has a README note in scripts/doc-gen.mjs
 * (ENDPOINT_NOTES); a new leaf needs one too.
 */
function throwIfKieErrorEnvelope(body: unknown): void {
  if (!isGeminiErrorBody(body)) return;
  if (Array.isArray((body as { candidates?: unknown }).candidates)) return;

  if (typeof body.code === "number" && body.code !== 200) {
    const formatted = formatGeminiError(body.code, body);
    throw new KieError(
      formatted.message,
      body.code,
      body,
      formatted.code ?? codeToString(body.code)
    );
  }

  const { error } = body;
  if (typeof error !== "object" || error === null || Array.isArray(error)) {
    return;
  }
  const status = typeof error.code === "number" ? error.code : 200;
  const code =
    nonEmptyString(codeToString(error.code)) ??
    nonEmptyString(error.status) ??
    nonEmptyString(error.type);
  throw new KieError(
    formatGeminiError(status, body).message,
    status,
    body,
    code
  );
}

async function* parseGeminiStream<
  TChunk extends Record<string, unknown> =
    KieGemini36FlashStreamGenerateContentChunk,
>(res: Response, onDone?: () => void): AsyncIterable<TChunk> {
  try {
    for await (const data of sseDataToIterable(res)) {
      if (data === "[DONE]") {
        break;
      }

      try {
        yield JSON.parse(data) as TChunk;
      } catch {
        // Ignore provider keep-alive or non-JSON stream lines.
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

export function createGeminiProvider(
  baseURL: string,
  apiKey: string,
  doFetch: typeof fetch,
  timeout: number
): KieGeminiProvider {
  const transport = createTransport({
    baseUrl: baseURL.replace(/\/$/, ""),
    timeoutMs: timeout,
    fetchImpl: doFetch,
    defaultHeaders: () => ({
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }),
    parseErrorBody: formatGeminiError,
    errorClass: KieError,
    requestFailedPrefix: "Gemini request failed",
  });

  return {
    gemini: {
      post: {
        v1: {
          models: {
            gemini36Flash: {
              // POST https://api.kie.ai/gemini/v1/models/gemini-3-6-flash:streamGenerateContent
              // Docs: https://docs.kie.ai/market/gemini/gemini-3-6-flash
              streamGenerateContent: Object.assign(
                async function streamGenerateContent(
                  req: KieGemini36FlashStreamGenerateContentRequest,
                  signal?: AbortSignal
                ): Promise<KieGemini36FlashStreamGenerateContentResult> {
                  try {
                    const { response: res, release } = await transport.open(
                      "/gemini/v1/models/gemini-3-6-flash:streamGenerateContent",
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
                        return parseGeminiStream<KieGemini36FlashStreamGenerateContentChunk>(
                          res,
                          release
                        );
                      }

                      const data = (await res.json()) as unknown;
                      throwIfKieErrorEnvelope(data);
                      return data as KieGemini36FlashGenerateContentResponse;
                    } finally {
                      if (!handedOff) release();
                    }
                  } catch (error) {
                    if (error instanceof KieError) throw error;
                    if (error instanceof SyntaxError) {
                      throw new KieError(
                        "Failed to parse Gemini response",
                        500
                      );
                    }
                    throw new KieError(`Gemini request failed: ${error}`, 500);
                  }
                },
                {
                  schema: KieGemini36FlashStreamGenerateContentRequestSchema,
                }
              ),
            },
            gemini37Flash: {
              // POST https://api.kie.ai/gemini/v1/models/gemini-3-7-flash:streamGenerateContent
              // Docs: https://docs.kie.ai/market/gemini/gemini-3-7-flash
              streamGenerateContent: Object.assign(
                async function streamGenerateContent(
                  req: KieGemini37FlashStreamGenerateContentRequest,
                  signal?: AbortSignal
                ): Promise<KieGemini37FlashStreamGenerateContentResult> {
                  try {
                    const { response: res, release } = await transport.open(
                      "/gemini/v1/models/gemini-3-7-flash:streamGenerateContent",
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
                        return parseGeminiStream<KieGemini37FlashStreamGenerateContentChunk>(
                          res,
                          release
                        );
                      }

                      const data = (await res.json()) as unknown;
                      throwIfKieErrorEnvelope(data);
                      return data as KieGemini37FlashGenerateContentResponse;
                    } finally {
                      if (!handedOff) release();
                    }
                  } catch (error) {
                    if (error instanceof KieError) throw error;
                    if (error instanceof SyntaxError) {
                      throw new KieError(
                        "Failed to parse Gemini response",
                        500
                      );
                    }
                    throw new KieError(`Gemini request failed: ${error}`, 500);
                  }
                },
                {
                  schema: KieGemini37FlashStreamGenerateContentRequestSchema,
                }
              ),
            },
            gemini38Flash: {
              // POST https://api.kie.ai/gemini/v1/models/gemini-3-8-flash:streamGenerateContent
              // Docs: https://docs.kie.ai/market/gemini/gemini-3-8-flash
              streamGenerateContent: Object.assign(
                async function streamGenerateContent(
                  req: KieGemini38FlashStreamGenerateContentRequest,
                  signal?: AbortSignal
                ): Promise<KieGemini38FlashStreamGenerateContentResult> {
                  try {
                    const { response: res, release } = await transport.open(
                      "/gemini/v1/models/gemini-3-8-flash:streamGenerateContent",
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
                        return parseGeminiStream<KieGemini38FlashStreamGenerateContentChunk>(
                          res,
                          release
                        );
                      }

                      const data = (await res.json()) as unknown;
                      throwIfKieErrorEnvelope(data);
                      return data as KieGemini38FlashGenerateContentResponse;
                    } finally {
                      if (!handedOff) release();
                    }
                  } catch (error) {
                    if (error instanceof KieError) throw error;
                    if (error instanceof SyntaxError) {
                      throw new KieError(
                        "Failed to parse Gemini response",
                        500
                      );
                    }
                    throw new KieError(`Gemini request failed: ${error}`, 500);
                  }
                },
                {
                  schema: KieGemini38FlashStreamGenerateContentRequestSchema,
                }
              ),
            },
            gemini4Neon: {
              // POST https://api.kie.ai/gemini/v1/models/gemini-4-neon:streamGenerateContent
              // Docs: https://docs.kie.ai/market/gemini/gemini-4-neon
              streamGenerateContent: Object.assign(
                async function streamGenerateContent(
                  req: KieGemini4NeonStreamGenerateContentRequest,
                  signal?: AbortSignal
                ): Promise<KieGemini4NeonStreamGenerateContentResult> {
                  try {
                    const { response: res, release } = await transport.open(
                      "/gemini/v1/models/gemini-4-neon:streamGenerateContent",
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
                        return parseGeminiStream<KieGemini4NeonStreamGenerateContentChunk>(
                          res,
                          release
                        );
                      }

                      const data = (await res.json()) as unknown;
                      throwIfKieErrorEnvelope(data);
                      return data as KieGemini4NeonGenerateContentResponse;
                    } finally {
                      if (!handedOff) release();
                    }
                  } catch (error) {
                    if (error instanceof KieError) throw error;
                    if (error instanceof SyntaxError) {
                      throw new KieError(
                        "Failed to parse Gemini response",
                        500
                      );
                    }
                    throw new KieError(`Gemini request failed: ${error}`, 500);
                  }
                },
                {
                  schema: KieGemini4NeonStreamGenerateContentRequestSchema,
                }
              ),
            },
          },
        },
      },
    },
  };
}
