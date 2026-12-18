import type { z } from "zod";
import type {
  GoogleCountTokensRequest,
  GoogleFetchPredictOperationRequest,
  GoogleGenerateContentRequest,
  GoogleGenerateContentRequestSchema,
  GoogleInteractionCreateRequest,
  GooglePredictLongRunningRequest,
  GoogleRetrieveUserQuotaRequest,
  GoogleRetrieveUserQuotaSummaryRequest,
  GoogleBidiGenerateContentSetupMessage,
  GoogleBlob,
  GoogleContent,
} from "./zod";

export type {
  GoogleOptions,
  GoogleRetrieveUserQuotaRequest,
  GoogleRetrieveUserQuotaSummaryRequest,
  GoogleBlob,
  GoogleFileData,
  GoogleFunctionCall,
  GoogleFunctionResponse,
  GooglePart,
  GoogleContent,
  GoogleSafetySetting,
  GoogleGenerationConfig,
  GoogleModality,
  GoogleImageAspectRatio,
  GoogleImageSize,
  GooglePersonGeneration,
  GoogleProminentPeople,
  GoogleImageOutputOptions,
  GoogleImageConfig,
  GoogleThinkingLevel,
  GoogleThinkingConfig,
  GooglePrebuiltVoiceConfig,
  GoogleReplicatedVoiceConfig,
  GoogleVoiceConfig,
  GoogleSpeakerVoiceConfig,
  GoogleMultiSpeakerVoiceConfig,
  GoogleTextNormalization,
  GoogleSpeechConfig,
  GoogleSpeechMetadata,
  GoogleAudioTranscriptionMode,
  GoogleAudioTranscriptionConfig,
  GoogleAudioTranscriptionWordInfo,
  GoogleAudioTranscription,
  GoogleFunctionDeclaration,
  GoogleTool,
  GoogleToolConfig,
  GoogleGenerateContentRequest,
  GoogleGenerateContentRequestInput,
  GoogleGenerateContentParsedRequest,
  GoogleCountTokensRequest,
  GoogleCountTokensRequestInput,
  GoogleCountTokensParsedRequest,
  GoogleInteractionModel,
  GoogleInteractionResponseModality,
  GoogleInteractionVideoAspectRatio,
  GoogleInteractionVideoDelivery,
  GoogleInteractionVideoResolution,
  GoogleInteractionVideoDuration,
  GoogleInteractionVideoResponseFormat,
  GoogleInteractionResponseFormat,
  GoogleInteractionContent,
  GoogleInteractionStep,
  GoogleInteractionVideoConfig,
  GoogleInteractionGenerationConfig,
  GoogleInteractionCreateRequest,
  GoogleInteractionCreateRequestInput,
  GoogleInteractionCreateParsedRequest,
  GoogleVeoModel,
  GoogleVeoImage,
  GoogleVeoVideo,
  GoogleVeoMaskMode,
  GoogleVeoMask,
  GoogleVeoReferenceType,
  GoogleVeoReferenceImage,
  GoogleVeoCameraControl,
  GoogleVeoInstance,
  GoogleVeoAspectRatio,
  GoogleVeoResolution,
  GoogleVeoPersonGeneration,
  GoogleVeoCompressionQuality,
  GoogleVeoResizeMode,
  GoogleVeoTask,
  GoogleVeoParameters,
  GooglePredictLongRunningRequest,
  GooglePredictLongRunningRequestInput,
  GooglePredictLongRunningParsedRequest,
  GoogleFetchPredictOperationRequest,
  GoogleFetchPredictOperationRequestInput,
  GoogleFetchPredictOperationParsedRequest,
  GoogleLiveModel,
  GoogleLiveAudioTranscriptionConfig,
  GoogleLiveStartSensitivity,
  GoogleLiveEndSensitivity,
  GoogleLiveAutomaticActivityDetection,
  GoogleLiveRealtimeInputConfig,
  GoogleLiveSessionResumptionConfig,
  GoogleBidiGenerateContentSetup,
  GoogleBidiGenerateContentSetupMessage,
} from "./zod";

export class GoogleError extends Error {
  readonly status: number;
  readonly body: unknown;
  readonly code?: string;

  constructor(message: string, status: number, body?: unknown, code?: string) {
    super(message);
    this.name = "GoogleError";
    this.status = status;
    this.body = body ?? null;
    this.code = code;
  }
}

export interface GoogleCandidate {
  content?: import("./zod").GoogleContent;
  finishReason?: string;
  safetyRatings?: Array<Record<string, unknown>>;
  citationMetadata?: Record<string, unknown>;
  groundingMetadata?: Record<string, unknown>;
  avgLogprobs?: number;
  index?: number;
  logprobsResult?: Record<string, unknown>;
}

export interface GooglePromptFeedback {
  blockReason?: string;
  safetyRatings?: Array<Record<string, unknown>>;
  blockReasonMessage?: string;
}

export interface GoogleUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
  cachedContentTokenCount?: number;
  thoughtsTokenCount?: number;
  [key: string]: unknown;
}

export interface GoogleGenerateContentResponse {
  candidates?: GoogleCandidate[];
  promptFeedback?: GooglePromptFeedback;
  usageMetadata?: GoogleUsageMetadata;
  modelVersion?: string;
  responseId?: string;
  [key: string]: unknown;
}

export interface GoogleModalityTokenCount {
  modality?: string;
  tokenCount?: number;
  [key: string]: unknown;
}

export interface GoogleCountTokensResponse {
  totalTokens?: number;
  totalBillableCharacters?: number;
  promptTokensDetails?: GoogleModalityTokenCount[];
  [key: string]: unknown;
}

export interface GoogleGenerateContentMethod {
  (
    model: string,
    req: GoogleGenerateContentRequest,
    signal?: AbortSignal
  ): Promise<GoogleGenerateContentResponse>;
  schema: z.ZodType<GoogleGenerateContentRequest>;
}

export interface GoogleCountTokensMethod {
  (
    model: string,
    req: GoogleCountTokensRequest,
    signal?: AbortSignal
  ): Promise<GoogleCountTokensResponse>;
  schema: z.ZodType<GoogleCountTokensRequest>;
}

export interface GoogleProjectGenerateContentMethod {
  (
    project: string,
    model: string,
    req: GoogleGenerateContentRequest,
    signal?: AbortSignal
  ): Promise<GoogleGenerateContentResponse>;
  schema: z.ZodType<GoogleGenerateContentRequest>;
}

export interface GoogleProjectLocationGenerateContentMethod {
  (
    project: string,
    location: string,
    model: string,
    req: GoogleGenerateContentRequest,
    signal?: AbortSignal
  ): Promise<GoogleGenerateContentResponse>;
  schema: typeof GoogleGenerateContentRequestSchema;
}

export interface GoogleInteractionModalityTokens {
  modality?: string;
  tokens?: number;
  [key: string]: unknown;
}

export interface GoogleInteractionUsage {
  total_input_tokens?: number;
  input_tokens_by_modality?: GoogleInteractionModalityTokens[];
  total_cached_tokens?: number;
  cached_tokens_by_modality?: GoogleInteractionModalityTokens[];
  total_output_tokens?: number;
  output_tokens_by_modality?: GoogleInteractionModalityTokens[];
  total_tool_use_tokens?: number;
  tool_use_tokens_by_modality?: GoogleInteractionModalityTokens[];
  total_thought_tokens?: number;
  total_tokens?: number;
  [key: string]: unknown;
}

export interface GoogleInteractionResponse {
  id?: string;
  model?: string;
  agent?: string;
  status?: string;
  object?: string;
  created?: string;
  updated?: string;
  steps?: Array<Record<string, unknown>>;
  usage?: GoogleInteractionUsage;
  errors?: Array<{ code?: string; message?: string; [key: string]: unknown }>;
  [key: string]: unknown;
}

export interface GoogleProjectInteractionsCreateMethod {
  (
    project: string,
    req: GoogleInteractionCreateRequest,
    signal?: AbortSignal
  ): Promise<GoogleInteractionResponse>;
  schema: z.ZodType<GoogleInteractionCreateRequest>;
}

export interface GoogleProjectInteractionsGetMethod {
  (
    project: string,
    id: string,
    signal?: AbortSignal
  ): Promise<GoogleInteractionResponse>;
}

export interface GoogleVeoGeneratedVideo {
  gcsUri?: string;
  bytesBase64Encoded?: string;
  mimeType?: string;
  [key: string]: unknown;
}

export interface GoogleVeoOperationResponse {
  "@type"?: string;
  raiMediaFilteredCount?: number;
  raiMediaFilteredReasons?: string[];
  videos?: GoogleVeoGeneratedVideo[];
  [key: string]: unknown;
}

export interface GoogleOperationError {
  code?: number;
  message?: string;
  details?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface GoogleLongRunningOperation {
  name: string;
  done?: boolean;
  metadata?: Record<string, unknown>;
  error?: GoogleOperationError;
  response?: GoogleVeoOperationResponse;
  [key: string]: unknown;
}

export interface GoogleProjectPredictLongRunningMethod {
  (
    project: string,
    location: string,
    model: string,
    req: GooglePredictLongRunningRequest,
    signal?: AbortSignal
  ): Promise<GoogleLongRunningOperation>;
  schema: z.ZodType<GooglePredictLongRunningRequest>;
}

export interface GoogleProjectFetchPredictOperationMethod {
  (
    project: string,
    location: string,
    model: string,
    req: GoogleFetchPredictOperationRequest,
    signal?: AbortSignal
  ): Promise<GoogleLongRunningOperation>;
  schema: z.ZodType<GoogleFetchPredictOperationRequest>;
}

export interface GooglePostV1PublishersGoogleModelsNamespace {
  countTokens: GoogleCountTokensMethod;
  generateContent: GoogleGenerateContentMethod;
}

export interface GooglePostV1PublishersGoogleNamespace {
  models: GooglePostV1PublishersGoogleModelsNamespace;
}

export interface GooglePostV1PublishersNamespace {
  google: GooglePostV1PublishersGoogleNamespace;
}

export interface GooglePostV1ProjectsLocationsGlobalPublishersGoogleModelsNamespace {
  generateContent: GoogleProjectGenerateContentMethod;
}

export interface GooglePostV1ProjectsLocationsGlobalPublishersGoogleNamespace {
  models: GooglePostV1ProjectsLocationsGlobalPublishersGoogleModelsNamespace;
}

export interface GooglePostV1ProjectsLocationsGlobalPublishersNamespace {
  google: GooglePostV1ProjectsLocationsGlobalPublishersGoogleNamespace;
}

export interface GooglePostV1ProjectsLocationsGlobalNamespace {
  publishers: GooglePostV1ProjectsLocationsGlobalPublishersNamespace;
  interactions: GoogleProjectInteractionsCreateMethod;
}

export interface GooglePostV1ProjectsLocationsPublishersGoogleModelsNamespace {
  generateContent: GoogleProjectLocationGenerateContentMethod;
  predictLongRunning: GoogleProjectPredictLongRunningMethod;
  fetchPredictOperation: GoogleProjectFetchPredictOperationMethod;
}

export interface GooglePostV1ProjectsLocationsPublishersGoogleNamespace {
  models: GooglePostV1ProjectsLocationsPublishersGoogleModelsNamespace;
}

export interface GooglePostV1ProjectsLocationsPublishersNamespace {
  google: GooglePostV1ProjectsLocationsPublishersGoogleNamespace;
}

export interface GooglePostV1ProjectsLocationsNamespace {
  global: GooglePostV1ProjectsLocationsGlobalNamespace;
  publishers: GooglePostV1ProjectsLocationsPublishersNamespace;
}

export interface GooglePostV1ProjectsNamespace {
  locations: GooglePostV1ProjectsLocationsNamespace;
}

export interface GooglePostV1Namespace {
  publishers: GooglePostV1PublishersNamespace;
  projects: GooglePostV1ProjectsNamespace;
}

export interface GooglePostNamespace {
  v1: GooglePostV1Namespace;
}

export interface GoogleGetV1ProjectsLocationsGlobalNamespace {
  interactions: GoogleProjectInteractionsGetMethod;
}

export interface GoogleGetV1ProjectsLocationsNamespace {
  global: GoogleGetV1ProjectsLocationsGlobalNamespace;
}

export interface GoogleGetV1ProjectsNamespace {
  locations: GoogleGetV1ProjectsLocationsNamespace;
}

export interface GoogleGetV1Namespace {
  projects: GoogleGetV1ProjectsNamespace;
}

export interface GoogleGetNamespace {
  v1: GoogleGetV1Namespace;
}

// ---------- Antigravity / Cloud Code usage (rate-limit utilization) ----------

// A single quota bucket. `remainingFraction` is the share of the window's
// budget still available (0–1); the usage percentage is
// `(1 - remainingFraction) * 100`. Buckets are scoped per model and per
// rolling window — the window length is read off `resetTime` (e.g. a ~5h
// horizon for the session window vs ~1w for the weekly window) and/or
// `tokenType` (REQUESTS for request-count limits, WTUS for token limits).
export interface GoogleQuotaBucket {
  tokenType?: string;
  modelId?: string;
  remainingFraction?: number;
  resetTime?: string;
  [key: string]: unknown;
}

// Response of POST /v1internal:retrieveUserQuota. Each bucket's
// `(1 - remainingFraction) * 100` is the usage percentage the Antigravity
// usage UI renders for that model/window.
export interface GoogleRetrieveUserQuotaResponse {
  buckets?: GoogleQuotaBucket[];
  [key: string]: unknown;
}

// A grouped Antigravity subscription quota bucket. `window` names the quota
// window when returned (for example weekly or five-hour); `remainingFraction`
// is the share still available (0-1).
export interface GoogleQuotaSummaryBucket {
  window?: string;
  remainingFraction?: number;
  resetTime?: string;
  [key: string]: unknown;
}

export interface GoogleQuotaGroup {
  label?: string;
  models?: string[];
  buckets?: GoogleQuotaSummaryBucket[];
  [key: string]: unknown;
}

// Response of POST /v1internal:retrieveUserQuotaSummary. Successful response
// field names are based on the Antigravity quota panel and remain permissive
// until an entitled-token fixture is captured.
export interface GoogleRetrieveUserQuotaSummaryResponse {
  groups?: GoogleQuotaGroup[];
  [key: string]: unknown;
}

export interface GoogleRetrieveUserQuotaMethod {
  (
    req?: GoogleRetrieveUserQuotaRequest,
    signal?: AbortSignal
  ): Promise<GoogleRetrieveUserQuotaResponse>;
  schema: z.ZodType<GoogleRetrieveUserQuotaRequest>;
}

export interface GoogleRetrieveUserQuotaSummaryMethod {
  (
    req?: GoogleRetrieveUserQuotaSummaryRequest,
    signal?: AbortSignal
  ): Promise<GoogleRetrieveUserQuotaSummaryResponse>;
  schema: z.ZodType<GoogleRetrieveUserQuotaSummaryRequest>;
}

export interface GoogleV1InternalNamespace {
  retrieveUserQuota: GoogleRetrieveUserQuotaMethod;
  retrieveUserQuotaSummary: GoogleRetrieveUserQuotaSummaryMethod;
}

// ---------- Vertex AI Live API (BidiGenerateContent WebSocket) ----------

// Streams media after setupComplete. Audio is base64 PCM inside
// realtimeInput.audio (e.g. mimeType "audio/pcm;rate=16000"); there are no
// binary client frames.
export interface GoogleBidiGenerateContentRealtimeInput {
  audio?: GoogleBlob;
  video?: GoogleBlob;
  text?: string;
  audioStreamEnd?: boolean;
  activityStart?: Record<string, never>;
  activityEnd?: Record<string, never>;
  [key: string]: unknown;
}

export interface GoogleBidiGenerateContentRealtimeInputMessage {
  realtimeInput: GoogleBidiGenerateContentRealtimeInput;
}

export interface GoogleBidiGenerateContentClientContentMessage {
  clientContent: {
    turns?: GoogleContent[];
    turnComplete?: boolean;
    [key: string]: unknown;
  };
}

export interface GoogleBidiGenerateContentToolResponseMessage {
  toolResponse: {
    functionResponses?: Array<Record<string, unknown>>;
    [key: string]: unknown;
  };
}

export type GoogleBidiGenerateContentClientMessage =
  | GoogleBidiGenerateContentSetupMessage
  | GoogleBidiGenerateContentRealtimeInputMessage
  | GoogleBidiGenerateContentClientContentMessage
  | GoogleBidiGenerateContentToolResponseMessage;

// A transcript of the caller's audio. Finalized segments of
// gemini-transcribe-live-1 also carry languageCode and the utterance offsets.
export interface GoogleLiveTranscription {
  text?: string;
  finished?: boolean;
  languageCode?: string;
  startOffset?: string;
  endOffset?: string;
  [key: string]: unknown;
}

// gemini-transcribe-live-1 and gemini-3.5-transcribe-live stream
// interimInputTranscription updates while audio arrives, then one
// inputTranscription per finalized utterance (and generationComplete).
// gemini-3.8-live streams its reply as modelTurn parts whose inlineData holds
// base64 audio/pcm;rate=24000, with outputTranscription when the setup asks
// for it, then generationComplete and turnComplete.
export interface GoogleLiveServerContent {
  modelTurn?: GoogleContent;
  turnComplete?: boolean;
  generationComplete?: boolean;
  interrupted?: boolean;
  inputTranscription?: GoogleLiveTranscription;
  interimInputTranscription?: GoogleLiveTranscription;
  outputTranscription?: GoogleLiveTranscription;
  [key: string]: unknown;
}

export interface GoogleLiveVoiceActivity {
  // ACTIVITY_START or ACTIVITY_END.
  type?: string;
  // Offset into the session's audio, e.g. "0.240s".
  audioOffset?: string;
  [key: string]: unknown;
}

export interface GoogleLiveModalityTokenCount {
  modality?: string;
  tokenCount?: number;
}

// Counts for the session so far. gemini-3.8-live also reports
// thoughtsTokenCount, which totalTokenCount includes and which bills as text
// output.
export interface GoogleLiveUsageMetadata {
  promptTokenCount?: number;
  responseTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
  promptTokensDetails?: GoogleLiveModalityTokenCount[];
  responseTokensDetails?: GoogleLiveModalityTokenCount[];
  candidatesTokensDetails?: GoogleLiveModalityTokenCount[];
  [key: string]: unknown;
}

// One open message shape with optional members, not a union keyed by type:
// a member upstream adds later must not stop callers compiling.
export interface GoogleBidiGenerateContentServerMessage {
  setupComplete?: { sessionId?: string; [key: string]: unknown };
  serverContent?: GoogleLiveServerContent;
  toolCall?: Record<string, unknown>;
  toolCallCancellation?: Record<string, unknown>;
  usageMetadata?: GoogleLiveUsageMetadata;
  goAway?: { timeLeft?: string; [key: string]: unknown };
  sessionResumptionUpdate?: {
    newHandle?: string;
    resumable?: boolean;
    [key: string]: unknown;
  };
  voiceActivity?: GoogleLiveVoiceActivity;
  [key: string]: unknown;
}

export interface GoogleBidiGenerateContentConnection {
  send(message: GoogleBidiGenerateContentClientMessage): void;
  close(): void;
  readonly closed: Promise<void>;
}

export interface GoogleBidiGenerateContentSessionOptions {
  headers?: Record<string, string>;
  timeout?: number;
  signal?: AbortSignal;
  onEvent: (message: GoogleBidiGenerateContentServerMessage) => void;
  onError?: (error: Error) => void;
  onClose?: () => void;
}

export interface GoogleBidiGenerateContentConnectOptions extends GoogleBidiGenerateContentSessionOptions {
  location: string;
  // Sent as Authorization: Bearer when set; otherwise apiKey is sent as
  // x-goog-api-key.
  oauthToken?: string;
  apiKey?: string;
  baseURL?: string;
}

export interface GoogleBidiGenerateContentMethod {
  (
    location: string,
    options: GoogleBidiGenerateContentSessionOptions
  ): Promise<GoogleBidiGenerateContentConnection>;
  schema: z.ZodType<GoogleBidiGenerateContentSetupMessage>;
}

export interface GoogleWsGoogleCloudAiplatformV1LlmBidiServiceNamespace {
  bidiGenerateContent: GoogleBidiGenerateContentMethod;
}

export interface GoogleWsGoogleCloudAiplatformV1Namespace {
  llmBidiService: GoogleWsGoogleCloudAiplatformV1LlmBidiServiceNamespace;
}

export interface GoogleWsGoogleCloudAiplatformNamespace {
  v1: GoogleWsGoogleCloudAiplatformV1Namespace;
}

export interface GoogleWsGoogleCloudNamespace {
  aiplatform: GoogleWsGoogleCloudAiplatformNamespace;
}

export interface GoogleWsGoogleNamespace {
  cloud: GoogleWsGoogleCloudNamespace;
}

export interface GoogleWsNamespace {
  google: GoogleWsGoogleNamespace;
}

export interface GoogleProvider {
  v1: GooglePostV1Namespace;
  v1internal: GoogleV1InternalNamespace;
  post: GooglePostNamespace;
  get: GoogleGetNamespace;
  ws: GoogleWsNamespace;
}
