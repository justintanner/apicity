import type {
  NunchuxAlibabaVideoSynthesisRequest,
  NunchuxSeedream55Request,
  NunchuxSeedream55RequestSchema,
  NunchuxAlibabaVideoSynthesisRequestSchema,
  NunchuxBytedanceGenerationTasksRequest,
  NunchuxBytedanceV2GenerationTasksRequest,
  NunchuxBytedanceGenerationTasksRequestSchema,
  NunchuxBytedanceV2GenerationTasksRequestSchema,
  NunchuxKlingImage4Request,
  NunchuxKling4FlashImageToVideoRequest,
  NunchuxKling4ImageToVideoRequest,
  NunchuxKling4FlashOmniVideoRequest,
  NunchuxKling4OmniVideoRequest,
  NunchuxKling4FlashTextToVideoRequest,
  NunchuxKling4TextToVideoRequest,
  NunchuxKlingImage4RequestSchema,
  NunchuxKling4FlashImageToVideoRequestSchema,
  NunchuxKling4ImageToVideoRequestSchema,
  NunchuxKling4FlashOmniVideoRequestSchema,
  NunchuxKling4OmniVideoRequestSchema,
  NunchuxKling4FlashTextToVideoRequestSchema,
  NunchuxKling4TextToVideoRequestSchema,
  NunchuxGoogleInteractionsRequest,
  NunchuxGoogleInteractionsRequestSchema,
  NunchuxGoogleV2InteractionsRequest,
  NunchuxGoogleV2InteractionsRequestSchema,
  NunchuxMinimaxVideoGenerationRequest,
  NunchuxVideosGenerationsRequest,
  NunchuxMinimaxVideoGenerationRequestSchema,
  NunchuxVideosGenerationsRequestSchema,
  NunchuxOpenAiImagesEditsRequest,
  NunchuxOpenAiImagesEditsRequestSchema,
  NunchuxOpenAiImagesGenerationsRequest,
  NunchuxOpenAiImagesGenerationsRequestSchema,
} from "./zod";

/** HTTP status; 408 for timeout, 499 for caller abort, 500 for transport errors. */
export class NunchuxError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown,
    public readonly code?: string
  ) {
    super(message);
    this.name = "NunchuxError";
  }
}

export interface NunchuxOptions {
  /** Sent as Authorization: Bearer; defaults to NUNCHUX_API_KEY. */
  apiKey?: string;
  baseURL?: string;
  /** Request timeout in milliseconds. Defaults to 120000 for synchronous video generation and 60000 for other requests. */
  timeout?: number;
  fetch?: typeof fetch;
}

export interface NunchuxErrorDetail {
  code: string;
  message: string;
  [key: string]: unknown;
}

export type NunchuxErrorBody =
  | { error: NunchuxErrorDetail }
  | { detail: string | NunchuxErrorDetail }
  | NunchuxErrorDetail;

function isErrorDetail(value: unknown): value is NunchuxErrorDetail {
  return (
    value !== null &&
    typeof value === "object" &&
    "code" in value &&
    typeof value.code === "string" &&
    "message" in value &&
    typeof value.message === "string"
  );
}

export function isNunchuxErrorBody(value: unknown): value is NunchuxErrorBody {
  if (value === null || typeof value !== "object") return false;
  if ("error" in value) return isErrorDetail(value.error);
  if ("detail" in value)
    return typeof value.detail === "string" || isErrorDetail(value.detail);
  return isErrorDetail(value);
}

export interface NunchuxSpendLimit {
  cap: number;
  spent: number;
  remaining: number;
  /** UTC month, YYYY-MM. */
  period: string;
  limit_reached: boolean;
}

export interface NunchuxCreditsResponse {
  /** One credit is one USD. */
  credits_remaining: number;
  plan_level: string;
  rpm_limit: number;
  concurrent_limit: number;
  period_start: string;
  period_end: string;
  period_gross: number;
  pending_discount_estimate: number;
  net_balance_estimate: number;
  spend_limit: NunchuxSpendLimit | null;
}

export interface NunchuxAlibabaVideoSynthesisResponse {
  request_id?: string;
  output: { task_id: string; task_status: "PENDING" };
}

export interface NunchuxAlibabaVideoGenerationNamespace {
  videoSynthesis: {
    (
      body: NunchuxAlibabaVideoSynthesisRequest,
      signal?: AbortSignal
    ): Promise<NunchuxAlibabaVideoSynthesisResponse>;
    schema: typeof NunchuxAlibabaVideoSynthesisRequestSchema;
  };
}

export interface NunchuxAlibabaAigcNamespace {
  videoGeneration: NunchuxAlibabaVideoGenerationNamespace;
}

export interface NunchuxAlibabaServicesNamespace {
  aigc: NunchuxAlibabaAigcNamespace;
}

export interface NunchuxAlibabaTaskResponse {
  request_id?: string;
  output: {
    task_id: string;
    /** PENDING, RUNNING, SUCCEEDED, FAILED, CANCELED, or a new upstream status. */
    task_status: string;
    model?: string;
    resolution?: string;
    duration?: number;
    /** Available on success; task IDs and video URLs expire after 24 hours. */
    video_url?: string;
    code?: string;
    message?: string;
  };
  usage?: {
    input_video_duration?: number;
    output_video_duration?: number;
    duration?: number;
    video_count?: number;
    [key: string]: unknown;
  };
}

export interface NunchuxAlibabaNamespace {
  services: NunchuxAlibabaServicesNamespace;
  /** Free Wan/HappyHorse task status read; takes no job slot. */
  tasks(
    taskId: string,
    signal?: AbortSignal
  ): Promise<NunchuxAlibabaTaskResponse>;
}

export interface NunchuxBytedanceGenerationTaskCreateResponse {
  id: string;
}

export interface NunchuxBytedanceTaskResponse {
  /** The task ID, an opaque string. */
  id: string;
  model?: string;
  /** queued or running while the task runs; succeeded, failed, cancelled or expired when it ends, or a new upstream status. */
  status: string;
  /** Present only when status is succeeded; the URL expires. */
  content?: { video_url: string };
  /** Present when the task did not succeed. */
  error?: { code?: string; message?: string };
  /** Clip length in seconds. */
  duration?: number;
  ratio?: string;
  resolution?: string;
  usage?: { completion_tokens: number; total_tokens?: number };
  created_at?: number;
  updated_at?: number;
  seed?: number;
  framespersecond?: number;
  service_tier?: string;
  execution_expires_after?: number;
  generate_audio?: boolean;
  draft?: boolean;
  priority?: number;
  output_format?: string;
}

export interface NunchuxBytedanceContentsGenerationsTasksNamespace {
  (
    body: NunchuxBytedanceGenerationTasksRequest,
    signal?: AbortSignal
  ): Promise<NunchuxBytedanceGenerationTaskCreateResponse>;
  schema: typeof NunchuxBytedanceGenerationTasksRequestSchema;
  /** Free Seedance task status read; takes no job slot. */
  retrieve(
    taskId: string,
    signal?: AbortSignal
  ): Promise<NunchuxBytedanceTaskResponse>;
}

export interface NunchuxBytedanceContentsGenerationsNamespace {
  tasks: NunchuxBytedanceContentsGenerationsTasksNamespace;
}

export interface NunchuxBytedanceContentsNamespace {
  generations: NunchuxBytedanceContentsGenerationsNamespace;
}

export interface NunchuxBytedanceNamespace {
  contents: NunchuxBytedanceContentsNamespace;
}

export interface NunchuxVideosGenerationsResponse {
  created: number;
  model: string;
  tier: "radical_speed" | "radical_value";
  seed: number;
  usage?: { output_seconds: number };
  metrics?: { inference_time: number };
  prompt_expansion?: { mode: string; outcome: string };
  data: {
    b64_json?: string;
    url?: string;
    width?: number;
    height?: number;
    duration?: number;
    frames?: number;
    frame_rate?: number;
    revised_prompt?: string;
  }[];
}

export interface NunchuxVideosNamespace {
  generations: {
    (
      body: NunchuxVideosGenerationsRequest,
      signal?: AbortSignal
    ): Promise<NunchuxVideosGenerationsResponse>;
    schema: typeof NunchuxVideosGenerationsRequestSchema;
  };
}

export interface NunchuxV1Namespace {
  alibaba: NunchuxAlibabaNamespace;
  bytedance: NunchuxBytedanceNamespace;
  /** Free account balance read; counts toward the requests-per-minute cap. */
  credits(signal?: AbortSignal): Promise<NunchuxCreditsResponse>;
  google: NunchuxGoogleNamespace;
  klingai: NunchuxKlingaiNamespace;
  minimax: NunchuxMinimaxNamespace;
  videos: NunchuxVideosNamespace;
}

export interface NunchuxProvider {
  v1: NunchuxV1Namespace;
  v2: NunchuxV2Namespace;
}

export interface NunchuxGoogleInteractionsResponse {
  id: string;
  object: string;
  model: string;
  status: string;
  created: number;
  updated: number;
  service_tier: string;
  usage: Record<string, unknown>;
  steps: {
    type?: string;
    signature?: string;
    content?: {
      type?: string;
      data?: string;
      mime_type?: string;
      text?: string;
    }[];
  }[];
}

export interface NunchuxGoogleV1betaNamespace {
  interactions: {
    (
      body: NunchuxGoogleInteractionsRequest,
      signal?: AbortSignal
    ): Promise<NunchuxGoogleInteractionsResponse>;
    schema: typeof NunchuxGoogleInteractionsRequestSchema;
  };
}
export interface NunchuxGoogleNamespace {
  v1beta: NunchuxGoogleV1betaNamespace;
}

export interface NunchuxV2GoogleV1betaNamespace {
  /** Synchronous: the image is in the response. Serves gemini-nano-banana-3, which /v1 refuses. */
  interactions: {
    (
      body: NunchuxGoogleV2InteractionsRequest,
      signal?: AbortSignal
    ): Promise<NunchuxGoogleInteractionsResponse>;
    schema: typeof NunchuxGoogleV2InteractionsRequestSchema;
  };
}
export interface NunchuxV2GoogleNamespace {
  v1beta: NunchuxV2GoogleV1betaNamespace;
}

export interface NunchuxKlingTask {
  id: string;
  /** Reported values include submitted, processing, succeeded and failed. */
  status: string;
  /** Failure detail, when available. */
  message?: string;
  /** Creation time in Unix milliseconds. */
  create_time?: number;
  /** Last update in Unix milliseconds. */
  update_time?: number;
  /** The caller's external_task_id from the submission. */
  external_id?: string;
  /** Completed clips have expiring URLs and durations in seconds. */
  outputs?: { type: string; id?: string; url: string; duration: string }[];
}

export interface NunchuxKlingTasksResponse {
  code: number;
  message: string;
  request_id?: string;
  /** Tasks in request order, with duplicate IDs removed. */
  data: NunchuxKlingTask[];
}

export interface NunchuxKlingTaskCreateResponse {
  code: number;
  message: string;
  request_id?: string;
  data: { id: string; status: string };
}

export interface NunchuxKlingaiImageToVideoNamespace {
  kling4p0: {
    (
      body: NunchuxKling4ImageToVideoRequest,
      signal?: AbortSignal
    ): Promise<NunchuxKlingTaskCreateResponse>;
    schema: typeof NunchuxKling4ImageToVideoRequestSchema;
  };
}

export interface NunchuxKlingaiOmniVideoNamespace {
  kling4p0: {
    (
      body: NunchuxKling4OmniVideoRequest,
      signal?: AbortSignal
    ): Promise<NunchuxKlingTaskCreateResponse>;
    schema: typeof NunchuxKling4OmniVideoRequestSchema;
  };
}

export interface NunchuxKlingaiTextToVideoNamespace {
  kling4p0: {
    (
      body: NunchuxKling4TextToVideoRequest,
      signal?: AbortSignal
    ): Promise<NunchuxKlingTaskCreateResponse>;
    schema: typeof NunchuxKling4TextToVideoRequestSchema;
  };
}

export interface NunchuxKlingaiNamespace {
  imageToVideo: NunchuxKlingaiImageToVideoNamespace;
  omniVideo: NunchuxKlingaiOmniVideoNamespace;
  /** Free status lookup for up to 20 comma-separated Kling 4.0 task IDs. */
  tasks(
    taskIds: string,
    signal?: AbortSignal
  ): Promise<NunchuxKlingTasksResponse>;
  textToVideo: NunchuxKlingaiTextToVideoNamespace;
}

export interface NunchuxMinimaxTaskResponse {
  task: {
    /** The task ID, an opaque string. */
    id: string;
    model: string;
    resolution?: string;
    /** Requested output seconds. */
    duration?: number;
    /** generation on the recorded text-to-video task. */
    task_type?: string;
    /** video on the recorded task. */
    modality?: string;
    /** queued or running while the task runs; succeeded, failed or cancelled when it ends, or a new upstream status. */
    status: string;
    /** Present only when status is succeeded. The URL is time-limited; a later poll returns a fresh one, for up to 7 days. */
    content?: { url: string };
    /** The failure detail, present when the task did not succeed. */
    error?: Record<string, unknown>;
    /** The billed quantities, present once the task succeeded. */
    usage?: {
      total_seconds: number;
      /** Reference-video seconds billed at the output rate. */
      input_seconds: number;
      output_seconds: number;
      input_image_count: number;
    };
  };
}

export interface NunchuxMinimaxV2QueryNamespace {
  /** Free MiniMax task status read; takes no job slot. */
  videoGeneration(
    taskId: string,
    signal?: AbortSignal
  ): Promise<NunchuxMinimaxTaskResponse>;
}

export interface NunchuxMinimaxVideoGenerationResponse {
  /** Poll it with v1.minimax.v2.query.videoGeneration. */
  task_id: string;
}

export interface NunchuxMinimaxV2Namespace {
  query: NunchuxMinimaxV2QueryNamespace;
  /** Submits a MiniMax video task; billed per second of output. */
  videoGeneration: {
    (
      body: NunchuxMinimaxVideoGenerationRequest,
      signal?: AbortSignal
    ): Promise<NunchuxMinimaxVideoGenerationResponse>;
    schema: typeof NunchuxMinimaxVideoGenerationRequestSchema;
  };
}

export interface NunchuxMinimaxNamespace {
  v2: NunchuxMinimaxV2Namespace;
}

export interface NunchuxOpenAiImageUsage {
  input_tokens: number;
  input_tokens_details?: {
    image_tokens?: number;
    text_tokens?: number;
  };
  output_tokens: number;
  output_tokens_details?: {
    image_tokens?: number;
    text_tokens?: number;
  };
  total_tokens: number;
}

export interface NunchuxOpenAiImagesGenerationsResponse {
  created: number;
  background?: string;
  output_format?: string;
  quality?: string;
  size?: string;
  data: {
    /** The image, base64-encoded. GPT Image returns no image URL. */
    b64_json: string;
    generation_id?: string;
  }[];
  /** Tokens Nunchux billed. Absent only when the hold is charged in full. */
  usage?: NunchuxOpenAiImageUsage;
}

export interface NunchuxOpenAiImagesNamespace {
  /**
   * Synchronous text-to-image. OpenAI's xhigh and max qualities are not
   * offered; high is the top setting, and auto renders at high.
   */
  generations: {
    (
      body: NunchuxOpenAiImagesGenerationsRequest,
      signal?: AbortSignal
    ): Promise<NunchuxOpenAiImagesGenerationsResponse>;
    schema: typeof NunchuxOpenAiImagesGenerationsRequestSchema;
  };
  /**
   * Synchronous image edit. The response has the same shape as generations.
   * OpenAI's xhigh and max qualities are not offered; high is the top
   * setting, and auto renders at high.
   */
  edits: {
    (
      body: NunchuxOpenAiImagesEditsRequest,
      signal?: AbortSignal
    ): Promise<NunchuxOpenAiImagesGenerationsResponse>;
    schema: typeof NunchuxOpenAiImagesEditsRequestSchema;
  };
}

export interface NunchuxOpenAiNamespace {
  images: NunchuxOpenAiImagesNamespace;
}

export interface NunchuxV2BytedanceContentsGenerationsTasksNamespace {
  (
    body: NunchuxBytedanceV2GenerationTasksRequest,
    signal?: AbortSignal
  ): Promise<NunchuxBytedanceGenerationTaskCreateResponse>;
  schema: typeof NunchuxBytedanceV2GenerationTasksRequestSchema;
  /** Free Seedance task status read; takes no job slot. */
  retrieve(
    taskId: string,
    signal?: AbortSignal
  ): Promise<NunchuxBytedanceTaskResponse>;
}

export interface NunchuxV2BytedanceContentsGenerationsNamespace {
  tasks: NunchuxV2BytedanceContentsGenerationsTasksNamespace;
}

export interface NunchuxV2BytedanceContentsNamespace {
  generations: NunchuxV2BytedanceContentsGenerationsNamespace;
}

export interface NunchuxSeedream55Response {
  created: number;
  model: string;
  data: {
    url: string;
    size: string;
    output_format: "png" | "jpeg";
    background: string;
  }[];
  usage: {
    generated_images: number;
    input_images: number;
    output_tokens: number;
    total_tokens: number;
  };
}

export interface NunchuxV2BytedanceImagesNamespace {
  generations: {
    (
      body: NunchuxSeedream55Request,
      signal?: AbortSignal
    ): Promise<NunchuxSeedream55Response>;
    schema: typeof NunchuxSeedream55RequestSchema;
  };
}

export interface NunchuxV2BytedanceNamespace {
  images: NunchuxV2BytedanceImagesNamespace;
  contents: NunchuxV2BytedanceContentsNamespace;
}

export interface NunchuxKlingImageTask {
  id: string;
  status: "submitted" | "processing" | "succeeded" | "failed";
  message?: string;
  /** Caller-supplied external_task_id, when provided. */
  external_id?: string;
  /** Each completed image has an expiring download URL. */
  outputs?: { type: "image"; url: string }[];
}

export interface NunchuxKlingImageTasksResponse {
  code: number;
  message: string;
  request_id?: string;
  data: NunchuxKlingImageTask[];
}

export interface NunchuxV2KlingaiImageGenerationNamespace {
  klingImage4p0: {
    (
      body: NunchuxKlingImage4Request,
      signal?: AbortSignal
    ): Promise<NunchuxKlingTaskCreateResponse>;
    schema: typeof NunchuxKlingImage4RequestSchema;
  };
}

export interface NunchuxV2KlingaiImageToVideoNamespace {
  kling4p0Flash: {
    (
      body: NunchuxKling4FlashImageToVideoRequest,
      signal?: AbortSignal
    ): Promise<NunchuxKlingTaskCreateResponse>;
    schema: typeof NunchuxKling4FlashImageToVideoRequestSchema;
  };
}

export interface NunchuxV2KlingaiOmniVideoNamespace {
  kling4p0Flash: {
    (
      body: NunchuxKling4FlashOmniVideoRequest,
      signal?: AbortSignal
    ): Promise<NunchuxKlingTaskCreateResponse>;
    schema: typeof NunchuxKling4FlashOmniVideoRequestSchema;
  };
}

export interface NunchuxV2KlingaiTextToVideoNamespace {
  kling4p0Flash: {
    (
      body: NunchuxKling4FlashTextToVideoRequest,
      signal?: AbortSignal
    ): Promise<NunchuxKlingTaskCreateResponse>;
    schema: typeof NunchuxKling4FlashTextToVideoRequestSchema;
  };
}

export interface NunchuxV2KlingaiNamespace {
  imageGeneration: NunchuxV2KlingaiImageGenerationNamespace;
  /** Free status and output lookup using the image task ID from submission. */
  imageTasks(
    taskIds: string,
    signal?: AbortSignal
  ): Promise<NunchuxKlingImageTasksResponse>;
  imageToVideo: NunchuxV2KlingaiImageToVideoNamespace;
  omniVideo: NunchuxV2KlingaiOmniVideoNamespace;
  /** Free Flash task lookup for up to 20 comma-separated IDs. */
  tasks(
    taskIds: string,
    signal?: AbortSignal
  ): Promise<NunchuxKlingTasksResponse>;
  textToVideo: NunchuxV2KlingaiTextToVideoNamespace;
}

export interface NunchuxV2Namespace {
  bytedance: NunchuxV2BytedanceNamespace;
  google: NunchuxV2GoogleNamespace;
  klingai: NunchuxV2KlingaiNamespace;
  openai: NunchuxOpenAiNamespace;
}
