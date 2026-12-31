export interface ApicitySchemaIssue {
  path: readonly PropertyKey[];
  message: string;
  code?: string;
}

export interface ApicitySchemaError {
  issues: readonly ApicitySchemaIssue[];
}

export type ApicitySafeParseResult<T> =
  | { success: true; data: T }
  | { success: false; error: ApicitySchemaError };

export interface ApicitySchema<T = unknown> {
  parse(data: unknown): T;
  safeParse(data: unknown): ApicitySafeParseResult<T>;
  description?: string;
}

// ---------------------------------------------------------------------------
// Request and response types — derived from Zod schemas (source of truth in zod.ts)
// ---------------------------------------------------------------------------

export type {
  // Options
  AlibabaOptions,
  // Chat request
  AlibabaTextPart,
  AlibabaImageUrlPart,
  AlibabaContentPart,
  AlibabaMessage,
  AlibabaFunctionDefinition,
  AlibabaTool,
  AlibabaToolCallFunction,
  AlibabaToolCall,
  AlibabaStreamOptions,
  AlibabaResponseFormat,
  AlibabaChatRequest,
  AlibabaChatRequestInput,
  AlibabaChatParsedRequest,
  // Video request
  AlibabaVideoMediaType,
  AlibabaVideoMedia,
  AlibabaVideoSynthesisModel,
  AlibabaVideoSynthesisInput,
  AlibabaVideoSynthesisParameters,
  AlibabaVideoSynthesisRequestObject,
  AlibabaVideoSynthesisRequest,
  AlibabaVideoSynthesisRequestInput,
  AlibabaVideoSynthesisParsedRequest,
  // Image-gen request
  AlibabaImageTextContent,
  AlibabaImageImageContent,
  AlibabaImageContent,
  AlibabaImageGenerationMessage,
  AlibabaImageGenerationInput,
  AlibabaColorPaletteItem,
  AlibabaImageGenerationParameters,
  AlibabaImageGenerationRequest,
  AlibabaImageGenerationRequestInput,
  AlibabaImageGenerationParsedRequest,
  AlibabaImageReferenceSlots,
  AlibabaQwenImageGenerationModel,
  AlibabaQwenImageEditModel,
  AlibabaQwenImageEditStableModel,
  AlibabaQwenImageGenerationStableModel,
  AlibabaQwenImageModel,
  AlibabaQwenImageStableModel,
  AlibabaQwenImageTextSlots,
  AlibabaQwenImageGenerationImageSlots,
  AlibabaQwenImageEditImageSlots,
  AlibabaQwenImageGenerationSlots,
  AlibabaQwenImageEditSlots,
  AlibabaQwenImageGenerationMessage,
  AlibabaQwenImageEditMessage,
  AlibabaQwenImageGenerationInput,
  AlibabaQwenImageEditInput,
  AlibabaQwenImageGenerationRequest,
  AlibabaQwenImageGenerationRequestInput,
  AlibabaQwenImageGenerationParsedRequest,
  AlibabaQwenImageEditRequest,
  AlibabaQwenImageEditRequestInput,
  AlibabaQwenImageEditParsedRequest,
  // Multimodal request
  AlibabaMultimodalGenerationMessage,
  AlibabaMultimodalGenerationInput,
  AlibabaMultimodalGenerationParameters,
  AlibabaMultimodalGenerationRequest,
  AlibabaMultimodalGenerationRequestInput,
  AlibabaMultimodalGenerationParsedRequest,
  // Response unions
  AlibabaRole,
  AlibabaFinishReason,
  AlibabaTaskStatus,
  // Chat response
  AlibabaChatResponseMessage,
  AlibabaChatChoice,
  AlibabaUsage,
  AlibabaChatResponse,
  AlibabaChatStreamDelta,
  AlibabaChatStreamChoice,
  AlibabaChatStreamChunk,
  // Models
  AlibabaModel,
  AlibabaModelListResponse,
  // Image-gen response
  AlibabaImageGenerationContent,
  AlibabaImageGenerationResultMessage,
  AlibabaImageGenerationChoice,
  AlibabaImageGenerationSubmitOutput,
  AlibabaImageGenerationSubmitResponse,
  // Multimodal response
  AlibabaMultimodalGenerationImagePart,
  AlibabaMultimodalGenerationResultMessage,
  AlibabaMultimodalGenerationChoice,
  AlibabaMultimodalGenerationOutput,
  AlibabaMultimodalGenerationUsage,
  AlibabaMultimodalGenerationResponse,
  // Speech recognition (Qwen-Audio-ASR) on the multimodal route
  AlibabaQwenAudioAsrRequest,
  AlibabaQwenAudioAsrResponse,
  // Video task response
  AlibabaVideoSynthesisSubmitOutput,
  AlibabaVideoSynthesisSubmitResponse,
  AlibabaTaskOutput,
  AlibabaTaskUsage,
  AlibabaTaskStatusResponse,
  // Upload policy response
  AlibabaUploadPolicyData,
  AlibabaUploadPolicyResponse,
  // Speech synthesis (Qwen-Audio-TTS)
  AlibabaQwenAudioTtsModel,
  AlibabaSpeechSynthesizerFormat,
  AlibabaSpeechSynthesizerSampleRate,
  AlibabaSpeechSynthesizerSpeechMode,
  AlibabaSpeechSynthesizerHotFix,
  AlibabaSpeechSynthesizerInput,
  AlibabaSpeechSynthesizerRequest,
  AlibabaSpeechSynthesizerParsedRequest,
  AlibabaSpeechSynthesizerAudio,
  AlibabaSpeechSynthesizerOutput,
  AlibabaSpeechSynthesizerUsage,
  AlibabaSpeechSynthesizerResponse,
  // Voice enrollment (voice cloning)
  AlibabaVoiceEnrollmentCreateInput,
  AlibabaVoiceEnrollmentListInput,
  AlibabaVoiceEnrollmentQueryInput,
  AlibabaVoiceEnrollmentUpdateInput,
  AlibabaVoiceEnrollmentDeleteInput,
  AlibabaVoiceEnrollmentInput,
  AlibabaVoiceEnrollmentRequest,
  AlibabaVoiceEnrollmentParsedRequest,
  AlibabaVoiceEnrollmentVoice,
  AlibabaVoiceEnrollmentOutput,
  AlibabaVoiceEnrollmentResponse,
} from "./zod";

// ---------------------------------------------------------------------------
// Non-schema types (request-style helpers that have no payload to validate)
// ---------------------------------------------------------------------------

export interface AlibabaUploadPolicyParams {
  action: "getPolicy";
  model: string;
}

// -- Error ------------------------------------------------------------------

export class AlibabaError extends Error {
  readonly status: number;
  readonly body: unknown;
  readonly code?: string;

  constructor(message: string, status: number, body?: unknown, code?: string) {
    super(message);
    this.name = "AlibabaError";
    this.status = status;
    this.body = body ?? null;
    this.code = code;
  }
}

// -- Method interfaces ------------------------------------------------------

import type {
  AlibabaChatRequest,
  AlibabaChatResponse,
  AlibabaChatStreamChunk,
  AlibabaVideoSynthesisRequest,
  AlibabaVideoSynthesisSubmitResponse,
  AlibabaImageGenerationRequest,
  AlibabaImageGenerationSubmitResponse,
  AlibabaMultimodalGenerationRequest,
  AlibabaMultimodalGenerationResponse,
  AlibabaQwenAudioAsrRequest,
  AlibabaQwenAudioAsrResponse,
  AlibabaModelListResponse,
  AlibabaTaskStatusResponse,
  AlibabaUploadPolicyResponse,
  AlibabaInferenceRunTaskRequest,
  AlibabaInferenceContinueTaskRequest,
  AlibabaRealtimeParams,
  AlibabaRealtimeSessionUpdateEvent,
  AlibabaSpeechSynthesizerRequest,
  AlibabaSpeechSynthesizerResponse,
  AlibabaVoiceEnrollmentRequest,
  AlibabaVoiceEnrollmentResponse,
} from "./zod";

export interface AlibabaChatCompletionsMethod {
  (req: AlibabaChatRequest, signal?: AbortSignal): Promise<AlibabaChatResponse>;
  schema: ApicitySchema<AlibabaChatRequest>;
}

export interface AlibabaChatCompletionsStreamMethod {
  (
    req: AlibabaChatRequest,
    signal?: AbortSignal
  ): AsyncIterable<AlibabaChatStreamChunk>;
  schema: ApicitySchema<AlibabaChatRequest>;
}

export interface AlibabaVideoSynthesisMethod {
  (
    req: AlibabaVideoSynthesisRequest,
    signal?: AbortSignal
  ): Promise<AlibabaVideoSynthesisSubmitResponse>;
  schema: ApicitySchema<AlibabaVideoSynthesisRequest>;
}

export interface AlibabaImageGenerationMethod {
  (
    req: AlibabaImageGenerationRequest,
    signal?: AbortSignal
  ): Promise<AlibabaImageGenerationSubmitResponse>;
  schema: ApicitySchema<AlibabaImageGenerationRequest>;
}

/** `T` when its `model` is `any` (as in `JSON.parse(...)`), else `never`. */
type UntypedModelRequest<T extends { model: unknown }> = 0 extends 1 &
  T["model"]
  ? T
  : never;

/**
 * One URL, two families: Qwen-Audio-ASR transcribes speech, the Qwen image
 * models generate and edit images, and their responses share no field but
 * `request_id` and `usage`.
 *
 * The order matters. An untyped request matches every signature, so the first
 * one keeps giving it the image response it always had. The image signature
 * stays last because `ReturnType` and `Parameters` read the last one.
 */
export interface AlibabaMultimodalGenerationMethod {
  <T extends { model: unknown }>(
    req: UntypedModelRequest<T>,
    signal?: AbortSignal
  ): Promise<AlibabaMultimodalGenerationResponse>;
  (
    req: AlibabaQwenAudioAsrRequest,
    signal?: AbortSignal
  ): Promise<AlibabaQwenAudioAsrResponse>;
  (
    req: AlibabaMultimodalGenerationRequest,
    signal?: AbortSignal
  ): Promise<AlibabaMultimodalGenerationResponse>;
  /**
   * Accepts both families. It is typed as the image request, so that its
   * result can still be passed to the method; parse a speech request with
   * `AlibabaQwenAudioAsrRequestSchema` to get the speech type.
   */
  schema: ApicitySchema<AlibabaMultimodalGenerationRequest>;
}

export interface AlibabaSpeechSynthesizerMethod {
  (
    req: AlibabaSpeechSynthesizerRequest,
    signal?: AbortSignal
  ): Promise<AlibabaSpeechSynthesizerResponse>;
  schema: ApicitySchema<AlibabaSpeechSynthesizerRequest>;
}

export interface AlibabaVoiceEnrollmentMethod {
  (
    req: AlibabaVoiceEnrollmentRequest,
    signal?: AbortSignal
  ): Promise<AlibabaVoiceEnrollmentResponse>;
  schema: ApicitySchema<AlibabaVoiceEnrollmentRequest>;
}

// -- Namespace interfaces ---------------------------------------------------

export interface AlibabaPostV1ChatNamespace {
  completions: AlibabaChatCompletionsMethod;
}

export interface AlibabaPostV1Namespace {
  chat: AlibabaPostV1ChatNamespace;
}

export interface AlibabaPostStreamV1ChatNamespace {
  completions: AlibabaChatCompletionsStreamMethod;
}

export interface AlibabaPostStreamV1Namespace {
  chat: AlibabaPostStreamV1ChatNamespace;
}

export interface AlibabaPostApiV1VideoGenerationNamespace {
  videoSynthesis: AlibabaVideoSynthesisMethod;
}

export interface AlibabaPostApiV1ImageGenerationNamespace {
  generation: AlibabaImageGenerationMethod;
}

export interface AlibabaPostApiV1MultimodalGenerationNamespace {
  generation: AlibabaMultimodalGenerationMethod;
}

export interface AlibabaPostApiV1AigcNamespace {
  videoGeneration: AlibabaPostApiV1VideoGenerationNamespace;
  imageGeneration: AlibabaPostApiV1ImageGenerationNamespace;
  multimodalGeneration: AlibabaPostApiV1MultimodalGenerationNamespace;
}

export interface AlibabaPostApiV1AudioTtsNamespace {
  speechSynthesizer: AlibabaSpeechSynthesizerMethod;
  customization: AlibabaVoiceEnrollmentMethod;
}

export interface AlibabaPostApiV1AudioNamespace {
  tts: AlibabaPostApiV1AudioTtsNamespace;
}

export interface AlibabaPostApiV1ServicesNamespace {
  aigc: AlibabaPostApiV1AigcNamespace;
  audio: AlibabaPostApiV1AudioNamespace;
}

export interface AlibabaPostApiV1Namespace {
  services: AlibabaPostApiV1ServicesNamespace;
}

export interface AlibabaPostApiNamespace {
  v1: AlibabaPostApiV1Namespace;
}

export interface AlibabaPostNamespace {
  compatibleMode: { v1: AlibabaPostV1Namespace };
  stream: { compatibleMode: { v1: AlibabaPostStreamV1Namespace } };
  api: AlibabaPostApiNamespace;
}

export interface AlibabaGetV1Namespace {
  models: (signal?: AbortSignal) => Promise<AlibabaModelListResponse>;
}

export interface AlibabaGetApiV1Namespace {
  tasks: (
    taskId: string,
    signal?: AbortSignal
  ) => Promise<AlibabaTaskStatusResponse>;
  uploads: (
    params: AlibabaUploadPolicyParams,
    signal?: AbortSignal
  ) => Promise<AlibabaUploadPolicyResponse>;
}

export interface AlibabaGetApiNamespace {
  v1: AlibabaGetApiV1Namespace;
}

export interface AlibabaGetNamespace {
  compatibleMode: { v1: AlibabaGetV1Namespace };
  api: AlibabaGetApiNamespace;
}

// -- WebSocket inference (wss://.../api-ws/v1/inference) --------------------

export interface AlibabaInferenceFinishTaskRequest {
  header: { action: "finish-task"; task_id: string; streaming: "duplex" };
  payload: { input: Record<string, never> };
}

export type AlibabaInferenceClientEvent =
  | AlibabaInferenceRunTaskRequest
  | AlibabaInferenceContinueTaskRequest
  | AlibabaInferenceFinishTaskRequest;

export interface AlibabaInferenceSentence {
  begin_time?: number | null;
  end_time?: number | null;
  text?: string;
  // Qwen Audio 4 returns the detected language on final sentences.
  language?: string;
  channel_id?: number;
  speaker_id?: string | number | null;
  heartbeat?: boolean;
  sentence_begin?: boolean;
  sentence_end?: boolean;
  sentence_id?: number;
  words?: Array<{
    begin_time?: number;
    end_time?: number;
    text?: string;
    punctuation?: string;
    fixed?: boolean;
    speaker_id?: string | number | null;
  }>;
  // Qwen ASR can preview the next sentence alongside a final result.
  stash?: {
    sentence_id?: number;
    text?: string;
    begin_time?: number;
    current_time?: number;
    words?: AlibabaInferenceSentence["words"];
  };
}

export interface AlibabaInferenceOutput {
  sentence?: AlibabaInferenceSentence;
  // The word concatenation can differ from the transcript in sentence.text.
  text?: string;
  request_id?: string;
  usage?: AlibabaInferenceUsage | null;
  [key: string]: unknown;
}

// One open shape keyed by `header.event` (task-started, result-generated,
// task-finished, task-failed): a new upstream event must not stop callers
// compiling.
export interface AlibabaInferenceServerEvent {
  header: {
    event: string;
    task_id?: string;
    task_uuid?: string;
    error_code?: string;
    error_message?: string;
    attributes?: Record<string, unknown>;
  };
  payload?: {
    output?: AlibabaInferenceOutput;
    usage?: AlibabaInferenceUsage | null;
    [key: string]: unknown;
  };
}

// Read cumulative payload.usage once at task-finished. Fun-ASR-Realtime
// and Qwen Audio 4 ASR Streaming bill duration in seconds. Only ASR-Message
// bills the token counts. Qwen Audio 4 reports unbilled context tokens.
export interface AlibabaInferenceUsage {
  duration?: number;
  input_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
  [key: string]: unknown;
}

export interface AlibabaInferenceConnection {
  send(event: AlibabaInferenceClientEvent): void;
  sendAudio(chunk: Uint8Array): void;
  close(): void;
  readonly closed: Promise<void>;
}

export interface AlibabaInferenceSessionOptions {
  headers?: Record<string, string>;
  timeout?: number;
  signal?: AbortSignal;
  onEvent: (event: AlibabaInferenceServerEvent) => void;
  onError?: (error: Error) => void;
  onClose?: () => void;
}

export interface AlibabaInferenceConnectOptions extends AlibabaInferenceSessionOptions {
  apiKey: string;
  baseURL?: string;
}

export interface AlibabaInferenceMethod {
  (
    options: AlibabaInferenceSessionOptions
  ): Promise<AlibabaInferenceConnection>;
  schema: ApicitySchema<AlibabaInferenceRunTaskRequest>;
}

// -- WebSocket realtime (wss://.../api-ws/v1/realtime) ----------------------

interface AlibabaRealtimeClientEventId {
  event_id?: string;
}

// Base64 of 16 kHz 16-bit mono PCM. The server does not acknowledge appends.
export interface AlibabaRealtimeInputAudioAppendEvent extends AlibabaRealtimeClientEventId {
  type: "input_audio_buffer.append";
  audio: string;
}

// Push-to-talk only (turn_detection null); ignored under server_vad and
// smart_turn.
export interface AlibabaRealtimeInputAudioCommitEvent extends AlibabaRealtimeClientEventId {
  type: "input_audio_buffer.commit";
}

export interface AlibabaRealtimeInputAudioClearEvent extends AlibabaRealtimeClientEventId {
  type: "input_audio_buffer.clear";
}

export interface AlibabaRealtimeConversationItem {
  id?: string;
  type: "message" | "function_call" | "function_call_output";
  role?: "system" | "user" | "assistant";
  content?: Array<{
    type: "input_text" | "input_audio" | "output_text";
    text?: string;
    audio?: string;
  }>;
  call_id?: string;
  name?: string;
  arguments?: string;
  output?: string;
}

export interface AlibabaRealtimeConversationItemCreateEvent extends AlibabaRealtimeClientEventId {
  type: "conversation.item.create";
  previous_item_id?: string;
  item: AlibabaRealtimeConversationItem;
}

export interface AlibabaRealtimeConversationItemRetrieveEvent extends AlibabaRealtimeClientEventId {
  type: "conversation.item.retrieve";
  item_id: string;
}

export interface AlibabaRealtimeConversationItemDeleteEvent extends AlibabaRealtimeClientEventId {
  type: "conversation.item.delete";
  item_id: string;
}

export interface AlibabaRealtimeResponseCreateEvent extends AlibabaRealtimeClientEventId {
  type: "response.create";
  response?: {
    modalities?: Array<"text" | "audio">;
    voice?: string;
  };
}

export interface AlibabaRealtimeResponseCancelEvent extends AlibabaRealtimeClientEventId {
  type: "response.cancel";
}

export type AlibabaRealtimeClientEvent =
  | AlibabaRealtimeSessionUpdateEvent
  | AlibabaRealtimeInputAudioAppendEvent
  | AlibabaRealtimeInputAudioCommitEvent
  | AlibabaRealtimeInputAudioClearEvent
  | AlibabaRealtimeConversationItemCreateEvent
  | AlibabaRealtimeConversationItemRetrieveEvent
  | AlibabaRealtimeConversationItemDeleteEvent
  | AlibabaRealtimeResponseCreateEvent
  | AlibabaRealtimeResponseCancelEvent;

// The billed counts of one response (response.done with status completed).
export interface AlibabaRealtimeUsage {
  total_tokens?: number;
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: {
    text_tokens?: number;
    audio_tokens?: number;
    [key: string]: unknown;
  };
  output_tokens_details?: {
    text_tokens?: number;
    audio_tokens?: number;
    [key: string]: unknown;
  };
  plugins?: Record<string, unknown>;
  [key: string]: unknown;
}

// One open shape keyed by `type` (session.created, response.audio.delta,
// response.done, error and the rest): a new upstream event must not stop
// callers compiling.
export interface AlibabaRealtimeServerEvent {
  type: string;
  event_id?: string;
  // session.created and session.updated: the resolved configuration.
  session?: { id?: string; model?: string; [key: string]: unknown };
  // response.created and response.done: the response, with `usage` on a
  // completed response.done.
  response?: {
    id?: string;
    status?: string;
    status_details?: Record<string, unknown>;
    output?: unknown[];
    usage?: AlibabaRealtimeUsage;
    [key: string]: unknown;
  };
  // response.audio.delta (base64 PCM) and the text/transcript deltas.
  delta?: string;
  transcript?: string;
  item_id?: string;
  error?: {
    type?: string;
    code?: string;
    message?: string;
    param?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface AlibabaRealtimeConnection {
  send(event: AlibabaRealtimeClientEvent): void;
  // Sends one chunk of 16 kHz 16-bit mono PCM as input_audio_buffer.append.
  sendAudio(chunk: Uint8Array): void;
  close(): void;
  readonly closed: Promise<void>;
}

export interface AlibabaRealtimeSessionOptions {
  // The socket's query parameters: the Qwen-Audio-Realtime model.
  params: AlibabaRealtimeParams;
  headers?: Record<string, string>;
  // Handshake timeout in milliseconds (default 15000).
  timeout?: number;
  signal?: AbortSignal;
  onEvent: (event: AlibabaRealtimeServerEvent) => void;
  onError?: (error: Error) => void;
  // The close code and reason the socket ended with (1005 when the close
  // frame carried no code, 1006 when the connection dropped without one).
  onClose?: (code: number, reason: string) => void;
}

export interface AlibabaRealtimeConnectOptions extends AlibabaRealtimeSessionOptions {
  apiKey: string;
  baseURL?: string;
}

export interface AlibabaRealtimeMethod {
  (options: AlibabaRealtimeSessionOptions): Promise<AlibabaRealtimeConnection>;
  schema: ApicitySchema<AlibabaRealtimeParams>;
}

export interface AlibabaWsApiWsV1Namespace {
  inference: AlibabaInferenceMethod;
  realtime: AlibabaRealtimeMethod;
}

export interface AlibabaWsApiWsNamespace {
  v1: AlibabaWsApiWsV1Namespace;
}

export interface AlibabaWsNamespace {
  apiWs: AlibabaWsApiWsNamespace;
}

export interface AlibabaProvider {
  post: AlibabaPostNamespace;
  get: AlibabaGetNamespace;
  ws: AlibabaWsNamespace;
}
