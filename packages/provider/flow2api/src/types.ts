import type {
  Flow2ApiChatCompletionRequestSchema,
  Flow2ApiGenerateContentRequestSchema,
} from "./zod";

/** HTTP status; 408 for timeout, 499 for caller abort, 500 for transport errors. */
export class Flow2ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown,
    /**
     * What to change in the request, set when Google Flow answers
     * UNKNOWN_MODEL_KEY: names the model, thinkingLevel and imageSize asked for.
     */
    public readonly hint?: string
  ) {
    super(message);
    this.name = "Flow2ApiError";
  }
}

export interface Flow2ApiOptions {
  /** Sent as Authorization: Bearer; defaults to FLOW2API_API_KEY. */
  apiKey?: string;
  /**
   * The Flow2API server's origin; defaults to http://localhost:8000, the
   * upstream default. Paths carry their `/v1` or `/v1beta` prefix.
   */
  baseURL?: string;
  /**
   * Milliseconds before the client gives up; defaults to 1,500,000 (25 min).
   * Generations are synchronous and a video can run for minutes, and an
   * abort stops neither the server-side generation nor its Flow credits.
   */
  timeout?: number;
  fetch?: typeof fetch;
}

/** One FastAPI validation issue, as a 422 `detail` list carries it. */
export interface Flow2ApiValidationIssue {
  loc: Array<string | number>;
  msg: string;
  type: string;
  [key: string]: unknown;
}

/**
 * FastAPI's error envelope, answered by every route for a missing or wrong
 * key (401) and by the catalog and OpenAI-style routes for later errors.
 */
export interface Flow2ApiDetailErrorBody {
  detail: string | Flow2ApiValidationIssue[];
  [key: string]: unknown;
}

/** The Gemini-style envelope of the `/v1beta` generation routes. */
export interface Flow2ApiGeminiErrorBody {
  error: {
    code: number;
    message: string;
    /** e.g. "INVALID_ARGUMENT". */
    status: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export type Flow2ApiErrorBody =
  | Flow2ApiDetailErrorBody
  | Flow2ApiGeminiErrorBody;

export function isFlow2ApiErrorBody(
  value: unknown
): value is Flow2ApiErrorBody {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  if ("detail" in value) {
    return typeof value.detail === "string" || Array.isArray(value.detail);
  }
  if ("error" in value) {
    const error = value.error;
    return (
      error !== null &&
      typeof error === "object" &&
      "message" in error &&
      typeof error.message === "string"
    );
  }
  return false;
}

/** One model the server can run, e.g. `nano-banana-3` or `omni-1.2-flash`. */
export interface Flow2ApiModel {
  id: string;
  object: "model";
  /** Always "flow2api". */
  owned_by: string;
  /** Display name, e.g. "Nano Banana 3". */
  description?: string;
  [key: string]: unknown;
}

/**
 * The OpenAI-shaped model list. The catalog is built from the server's own
 * code, so it changes with the deployed Flow2API build.
 */
export interface Flow2ApiModelList {
  object: "list";
  data: Flow2ApiModel[];
  [key: string]: unknown;
}

/**
 * A base model name the resolver accepts with generationConfig (aspect
 * ratio, size, duration) instead of a fully suffixed internal id.
 */
export interface Flow2ApiModelAlias {
  id: string;
  object: "model";
  /** Always "flow2api". */
  owned_by: string;
  /** What the alias accepts, e.g. "Omni 1.2 Flash - supports aspectRatio (16:9/9:16), ...". */
  description: string;
  is_alias: true;
  [key: string]: unknown;
}

export interface Flow2ApiModelAliasList {
  object: "list";
  data: Flow2ApiModelAlias[];
  [key: string]: unknown;
}

/** One entry of the Gemini-shaped catalog (`GET /v1beta/models`). */
export interface Flow2ApiGeminiModel {
  /** "models/<id>", e.g. "models/nano-banana-3". */
  name: string;
  /** The bare model id. */
  displayName: string;
  /** Display name, e.g. "Nano Banana 3". */
  description: string;
  /** Always "flow2api". */
  version: string;
  /** Always 0: the server sets no token limits. */
  inputTokenLimit: number;
  outputTokenLimit: number;
  /** "generateContent" and "streamGenerateContent". */
  supportedGenerationMethods: string[];
  [key: string]: unknown;
}

export interface Flow2ApiGeminiModelList {
  models: Flow2ApiGeminiModel[];
  [key: string]: unknown;
}

/** Base64 bytes with their MIME type. */
export interface Flow2ApiInlineData {
  /** image/*, or on an Omni model one video/* source clip of a video edit. */
  mimeType: string;
  /** Base64, without a data: prefix. */
  data: string;
}

/** A file by URL: an input image the server downloads, or an output link. */
export interface Flow2ApiFileData {
  /** extend://<mediaId> names a Flow video to extend. */
  fileUri: string;
  mimeType?: string;
}

export interface Flow2ApiPart {
  text?: string;
  inlineData?: Flow2ApiInlineData;
  fileData?: Flow2ApiFileData;
  [key: string]: unknown;
}

export interface Flow2ApiContent {
  role?: "user" | "model";
  parts: Flow2ApiPart[];
}

/** The 14 Gemini ratios; video models take 16:9 or 9:16. */
export type Flow2ApiAspectRatio =
  | "16:9"
  | "9:16"
  | "1:1"
  | "4:3"
  | "3:4"
  | "2:3"
  | "3:2"
  | "4:5"
  | "5:4"
  | "21:9"
  | "1:4"
  | "4:1"
  | "1:8"
  | "8:1";

/** Image models upscale to 2K, 4K or 8K; Veo 3.1 Quality takes 1080p or 4K. */
export type Flow2ApiImageSize = "1K" | "2K" | "4K" | "8K" | "1080p";

export interface Flow2ApiGenerationConfig {
  responseModalities?: string[];
  /** image/svg+xml sends an image model's request to gemini-flow-svg. */
  responseMimeType?: string;
  imageConfig?: {
    aspectRatio?: Flow2ApiAspectRatio;
    imageSize?: Flow2ApiImageSize;
    segmentEdits?: unknown[];
  };
  thinkingConfig?: {
    /**
     * nano-banana-3 only; MEDIUM is its default. Google Flow refused HIGH at
     * 4K and 16:9 with UNKNOWN_MODEL_KEY on 2026-12-25 (tried once).
     */
    thinkingLevel?: "MINIMAL" | "LOW" | "MEDIUM" | "HIGH";
  };
  videoConfig?: {
    /**
     * omni-1.2-flash 3 to 15 (default 8), omni-1.2-flash-extend 3 to 10,
     * Veo 3.1 4, 6 or 8. An Omni video edit keeps its source clip's length.
     */
    durationSeconds?: number;
  };
  /** Read when imageConfig.aspectRatio is unset. */
  aspectRatio?: Flow2ApiAspectRatio;
  /** Read when imageConfig.imageSize is unset. */
  imageSize?: Flow2ApiImageSize;
}

/**
 * A Gemini-style generation request. Only the last user turn is read: its
 * text is the prompt, its images are inputs (up to 3 references for Omni),
 * and on an Omni model one video/* part makes the call a video edit.
 */
export interface Flow2ApiGenerateContentRequest {
  contents: Flow2ApiContent[];
  /** Prepended to the prompt, except a generic system prompt on a media model. */
  systemInstruction?: Flow2ApiContent;
  generationConfig?: Flow2ApiGenerationConfig;
}

export interface Flow2ApiCandidate {
  content: {
    role: "model";
    /**
     * An image as inlineData (base64), a video as fileData.fileUri (a link
     * to the generated clip), or text.
     */
    parts: Flow2ApiPart[];
  };
  finishReason: string;
  index: number;
  [key: string]: unknown;
}

export interface Flow2ApiGenerateContentResponse {
  candidates: Flow2ApiCandidate[];
  /** The resolved internal model, e.g. "omni-1.2-flash-3s-landscape". */
  modelVersion: string;
  [key: string]: unknown;
}

/**
 * One event of a generation stream. Progress arrives as text parts first; the
 * last event carries the media part (an image as inlineData, a video as
 * fileData.fileUri) and finishReason.
 */
export interface Flow2ApiStreamCandidate {
  content?: {
    role: "model";
    parts: Flow2ApiPart[];
  };
  finishReason?: string;
  index: number;
  [key: string]: unknown;
}

export interface Flow2ApiStreamGenerateContentChunk {
  candidates: Flow2ApiStreamCandidate[];
  /** The resolved internal model, e.g. "gemini-3.1-flash-image-thinking-medium-landscape". */
  modelVersion: string;
  [key: string]: unknown;
}

export interface Flow2ApiV1ModelsMethod {
  /** Free read of the server's model catalog; no generation, no credits. */
  (signal?: AbortSignal): Promise<Flow2ApiModelList>;
  /**
   * Free read of the base model aliases (image aliases and the canonical
   * video models) with what each accepts; no generation, no credits.
   */
  aliases(signal?: AbortSignal): Promise<Flow2ApiModelAliasList>;
}

/** A text part, or a reference image (http(s) URL, data: URI, or extend://<mediaId>). */
export type Flow2ApiChatContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export interface Flow2ApiChatMessage {
  /** user, assistant or system; the prompt comes from the last message. */
  role: string;
  content: string | Flow2ApiChatContentPart[];
}

export interface Flow2ApiChatCompletionRequest {
  /** A model from v1.models() or an alias from v1.models.aliases(). */
  model: string;
  /** One of messages or contents is required. */
  messages?: Flow2ApiChatMessage[];
  /** true answers a server-sent event stream instead of one completion. */
  stream?: boolean;
  /** Accepted for OpenAI compatibility; ignored. */
  temperature?: number;
  /** Accepted for OpenAI compatibility; ignored. */
  max_tokens?: number;
  /** A reference image URL or data: URI, used when the last message has none. */
  image?: string;
  /** Accepted by the request model; not read. */
  video?: string;
  generationConfig?: Flow2ApiGenerationConfig;
  /** Gemini-style contents, read when messages is absent. */
  contents?: Flow2ApiContent[];
}

export interface Flow2ApiChatCompletion {
  /** "chatcmpl-<unix seconds>". */
  id: string;
  object: "chat.completion";
  created: number;
  /** Always "flow2api". */
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: "assistant";
      /**
       * Markdown: an image as `![Generated Image](<url>)`, a video as an
       * html `<video src='<url>'>` block, or plain text.
       */
      content: string;
    };
    finish_reason: string;
  }>;
  [key: string]: unknown;
}

export interface Flow2ApiChatCompletionChunk {
  id: string;
  object: "chat.completion.chunk";
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: {
      role?: string;
      /** The media markdown, on the last chunk. */
      content?: string;
      /** Progress text, before the media. */
      reasoning_content?: string;
    };
    finish_reason: string | null;
  }>;
  [key: string]: unknown;
}

export interface Flow2ApiV1ChatCompletionsMethod {
  /**
   * The OpenAI-compatible face of the generation handler. With stream: true
   * it resolves to an async iterable of chunks (progress, then the media;
   * a generation error rejects the iteration with Flow2ApiError); otherwise
   * to one completion whose message content is the media as markdown. Video
   * draws Google Flow credits from the server's account and every call a
   * captcha solve; an abort or timeout stops neither, so never resubmit
   * automatically.
   */
  (
    req: Flow2ApiChatCompletionRequest & { stream: true },
    signal?: AbortSignal
  ): Promise<AsyncIterable<Flow2ApiChatCompletionChunk>>;
  (
    req: Flow2ApiChatCompletionRequest & { stream?: false },
    signal?: AbortSignal
  ): Promise<Flow2ApiChatCompletion>;
  /** A request whose stream flag is only known at run time. */
  (
    req: Flow2ApiChatCompletionRequest,
    signal?: AbortSignal
  ): Promise<
    Flow2ApiChatCompletion | AsyncIterable<Flow2ApiChatCompletionChunk>
  >;
  schema: typeof Flow2ApiChatCompletionRequestSchema;
}

export interface Flow2ApiV1ChatNamespace {
  completions: Flow2ApiV1ChatCompletionsMethod;
}

export interface Flow2ApiV1Namespace {
  models: Flow2ApiV1ModelsMethod;
  chat: Flow2ApiV1ChatNamespace;
}

export interface Flow2ApiV1betaModelsGenerateContentMethod {
  /**
   * Generates an image or a video and answers when it is done: about a
   * minute for an image, several minutes for a video. Video draws Google
   * Flow credits from the server's account and every call a captcha solve;
   * an abort or timeout stops neither, so never resubmit automatically.
   */
  (
    model: string,
    req: Flow2ApiGenerateContentRequest,
    signal?: AbortSignal
  ): Promise<Flow2ApiGenerateContentResponse>;
  schema: typeof Flow2ApiGenerateContentRequestSchema;
}

export interface Flow2ApiV1betaModelsStreamGenerateContentMethod {
  /**
   * Generates an image or a video as a server-sent event stream: headers
   * arrive at once, progress text follows, and the media part comes last, so
   * a call longer than Node's 300 s header wait works with the default
   * fetch. A generation error arrives as one event and rejects the
   * iteration with Flow2ApiError; a rejected request (bad key, empty prompt)
   * rejects the call itself. Video draws Google Flow credits from the
   * server's account and every call a captcha solve; an abort or timeout
   * stops neither, so never resubmit automatically.
   */
  (
    model: string,
    req: Flow2ApiGenerateContentRequest,
    signal?: AbortSignal
  ): Promise<AsyncIterable<Flow2ApiStreamGenerateContentChunk>>;
  schema: typeof Flow2ApiGenerateContentRequestSchema;
}

export interface Flow2ApiV1betaModelsNamespace {
  /**
   * Free read of the server's model catalog in Gemini shape; the same models
   * as `v1.models()`. No generation, no credits.
   */
  (signal?: AbortSignal): Promise<Flow2ApiGeminiModelList>;
  /**
   * Free read of one model in Gemini shape, by bare id (e.g.
   * "nano-banana-3"); an unlisted legacy id resolves too. An unknown id
   * rejects with a 404 Flow2ApiError ("Model not found: <id>").
   */
  retrieve(model: string, signal?: AbortSignal): Promise<Flow2ApiGeminiModel>;
  generateContent: Flow2ApiV1betaModelsGenerateContentMethod;
  streamGenerateContent: Flow2ApiV1betaModelsStreamGenerateContentMethod;
}

export interface Flow2ApiV1betaNamespace {
  models: Flow2ApiV1betaModelsNamespace;
}

export interface Flow2ApiProvider {
  v1: Flow2ApiV1Namespace;
  v1beta: Flow2ApiV1betaNamespace;
}
