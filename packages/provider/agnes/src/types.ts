import type {
  AgnesAgnesapiRequestSchema,
  AgnesV1VideosRequestSchema,
} from "./zod";

/** HTTP status; 408 for timeout, 499 for caller abort, 500 for transport errors. */
export class AgnesError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown,
    /** Upstream `error.code`: a number (404) or a string; "" is dropped. */
    public readonly code?: string | number,
    /** Upstream `error.type`, e.g. "AgnesAI_error" on a rejected key. */
    public readonly type?: string
  ) {
    super(message);
    this.name = "AgnesError";
  }
}

export interface AgnesOptions {
  /** Sent as Authorization: Bearer; defaults to AGNES_AI_API_KEY. */
  apiKey?: string;
  /** Host root; defaults to https://apihub.agnes-ai.com (no `/v1`). */
  baseURL?: string;
  timeout?: number;
  fetch?: typeof fetch;
}

export interface AgnesErrorDetail {
  code?: string | number;
  message: string;
  type?: string;
  [key: string]: unknown;
}

export interface AgnesErrorBody {
  error: AgnesErrorDetail;
}

export function isAgnesErrorBody(value: unknown): value is AgnesErrorBody {
  if (value === null || typeof value !== "object") return false;
  if (!("error" in value)) return false;
  const detail = value.error;
  return (
    detail !== null &&
    typeof detail === "object" &&
    "message" in detail &&
    typeof detail.message === "string"
  );
}

/**
 * Agnes video model ids. The listed ids keep autocomplete; the open member
 * admits a newer `agnes-video-<version>` id before this package lists it.
 */
export type AgnesVideoModel =
  | "agnes-video-3.0-preview"
  | "agnes-video-2.5"
  | "agnes-video-2.5-flash"
  | (string & {});

export interface AgnesAgnesapiRequest {
  /** The `video_id` from the create response. */
  video_id: string;
  /** The model the task was created with. */
  model_name: AgnesVideoModel;
}

/**
 * Documented: `queued`, `in_progress`, `completed`, `failed`. The query also
 * answers `pending` while a task waits for capacity (recorded 2026-12-12).
 * Only `completed` and `failed` are terminal.
 */
export type AgnesVideoStatus =
  | "queued"
  | "pending"
  | "in_progress"
  | "completed"
  | "failed"
  | (string & {});

/** Input media the task consumed, as the query reports it. */
export interface AgnesVideoUsage {
  input_seconds?: number;
  input_image_count?: number;
  input_audio_seconds?: number;
  [key: string]: unknown;
}

export interface AgnesVideoTask {
  /** Task id (`task_…`). */
  id: string;
  object?: "video" | (string & {});
  model?: string;
  /** Only `completed` and `failed` are terminal; keep querying otherwise. */
  status: AgnesVideoStatus;
  progress?: number;
  internal_status?: string;
  internal_progress?: number;
  /** Duration in seconds, as a string such as "5". */
  seconds?: string;
  /** Resolution tier, such as "1080P". */
  size?: string;
  quality?: string;
  /** Unix seconds. */
  created_at?: number;
  /** Unix seconds when rendering started; absent while the task waits. */
  started_at?: number | null;
  /** Unix seconds once the task is terminal. */
  completed_at?: number | null;
  /** Unix seconds after which `url` stops serving the video. */
  expires_at?: number | null;
  /** Finished video URL, at the top level once `status` is `completed`. */
  url?: string | null;
  /** Failure details when `status` is `failed`. */
  error?: unknown;
  usage?: AgnesVideoUsage;
  remixed_from_video_id?: string | null;
  [key: string]: unknown;
}

export interface AgnesV1VideosRequest {
  /** Video model id; Agnes Video 3.0 Preview is `agnes-video-3.0-preview`. */
  model: AgnesVideoModel;
  /** Subject, action, scene, and camera movement. */
  prompt: string;
  /** Agnes Video 3.0 Preview is text-to-video only. */
  mode: "text";
  /** Whole seconds as a string, such as "5"; billed per output second. */
  seconds?: string;
  /** Output resolution tier; Agnes Video 3.0 Preview renders "1080P". */
  size?: "1080P";
  /** Output aspect ratio, such as "16:9". */
  aspect_ratio?: string;
  seed?: number;
  /** Number of outputs; only 1. */
  n?: 1;
}

export interface AgnesVideoCreateResponse {
  /** Task id (`task_…`). */
  id: string;
  task_id?: string;
  /**
   * Pass this to `agnesapi` with the same `model_name`. The docs show a
   * `video_…` id; Agnes Video 3.0 Preview answered with the task id itself.
   */
  video_id: string;
  object?: "video" | (string & {});
  model?: string;
  status: AgnesVideoStatus;
  progress?: number;
  seconds?: string;
  size?: string;
  quality?: string;
  /** Unix seconds. */
  created_at?: number;
  [key: string]: unknown;
}

export interface AgnesV1VideosMethod {
  /**
   * Creates a paid video task and answers at once with its `video_id`. Never
   * resubmit automatically: a create whose answer was lost may still have
   * created, and billed, a task.
   */
  (
    req: AgnesV1VideosRequest,
    signal?: AbortSignal
  ): Promise<AgnesVideoCreateResponse>;
  schema: typeof AgnesV1VideosRequestSchema;
}

export interface AgnesV1Namespace {
  videos: AgnesV1VideosMethod;
}

export interface AgnesAgnesapiMethod {
  /**
   * Reads a video task's status and, once completed, its video URL. A query
   * is free; a timeout or a 429 does not fail the task, so query the same
   * `video_id` again instead of creating another paid task.
   */
  (req: AgnesAgnesapiRequest, signal?: AbortSignal): Promise<AgnesVideoTask>;
  schema: typeof AgnesAgnesapiRequestSchema;
}

export interface AgnesProvider {
  v1: AgnesV1Namespace;
  agnesapi: AgnesAgnesapiMethod;
}
