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
  AlibabaModelListResponse,
  AlibabaTaskStatusResponse,
  AlibabaUploadPolicyResponse,
  AlibabaInferenceRunTaskRequest,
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

export interface AlibabaMultimodalGenerationMethod {
  (
    req: AlibabaMultimodalGenerationRequest,
    signal?: AbortSignal
  ): Promise<AlibabaMultimodalGenerationResponse>;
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
  | AlibabaInferenceFinishTaskRequest;

export interface AlibabaInferenceSentence {
  begin_time?: number | null;
  end_time?: number | null;
  text?: string;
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
    output?: { sentence?: AlibabaInferenceSentence; [key: string]: unknown };
    usage?: { duration?: number; [key: string]: unknown } | null;
    [key: string]: unknown;
  };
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

export interface AlibabaWsApiWsV1Namespace {
  inference: AlibabaInferenceMethod;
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
