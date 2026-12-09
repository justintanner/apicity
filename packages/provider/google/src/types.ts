import type { z } from "zod";
import type {
  GoogleCountTokensRequest,
  GoogleFetchPredictOperationRequest,
  GoogleGenerateContentRequest,
  GoogleInteractionCreateRequest,
  GooglePredictLongRunningRequest,
  GoogleRetrieveUserQuotaRequest,
  GoogleRetrieveUserQuotaSummaryRequest,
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

export interface GoogleProvider {
  v1: GooglePostV1Namespace;
  v1internal: GoogleV1InternalNamespace;
  post: GooglePostNamespace;
  get: GoogleGetNamespace;
}
