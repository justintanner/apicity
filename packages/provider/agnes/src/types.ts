import type { AgnesAgnesapiRequestSchema } from "./zod";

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
  /** The `video_id` from the create response, not its `id` or `task_id`. */
  video_id: string;
  /** The model the task was created with. */
  model_name: AgnesVideoModel;
}

export type AgnesVideoStatus =
  | "queued"
  | "in_progress"
  | "completed"
  | "failed"
  | (string & {});

export interface AgnesVideoTask {
  /** Task id (`task_…`); not the `video_id` the query takes. */
  id: string;
  object?: "video" | (string & {});
  model?: string;
  /** `queued` and `in_progress` are pending; `completed` and `failed` are terminal. */
  status: AgnesVideoStatus;
  progress?: number;
  /** Duration in seconds, as a string such as "5". */
  seconds?: string;
  /** Resolution tier, such as "1080P". */
  size?: string;
  /** Finished video URL, at the top level once `status` is `completed`. */
  url?: string | null;
  /** Failure details when `status` is `failed`. */
  error?: unknown;
  [key: string]: unknown;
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
  agnesapi: AgnesAgnesapiMethod;
}
