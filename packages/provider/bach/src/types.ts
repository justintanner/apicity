import type { BachVideoV2RequestSchema } from "./zod";

/** HTTP status; 408 for timeout, 499 for caller abort, 500 for transport errors. */
export class BachError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown,
    /** Upstream envelope `code`, e.g. 1000 for invalid input or 1200 for an unknown task. */
    public readonly code?: number
  ) {
    super(message);
    this.name = "BachError";
  }
}

export interface BachOptions {
  /** An `sk-bach-` key, sent as Authorization: Bearer; defaults to BACH_API_KEY. */
  apiKey?: string;
  /** Defaults to https://api-gen-na.bach.art/api/vdr, the documented base URL. */
  baseURL?: string;
  timeout?: number;
  fetch?: typeof fetch;
}

/**
 * Bach's error envelope. Recorded 2026-12-27: 1000 (400) for a refused create
 * body, 1200 (404) for an unknown task, and 1100 (401) for a rejected key.
 * Documented: 1101 (401) for a missing Authorization header and 1103 (401) for
 * an expired legacy token.
 */
export interface BachErrorBody {
  code: number;
  message: string;
  data?: unknown;
  [key: string]: unknown;
}

export function isBachErrorBody(value: unknown): value is BachErrorBody {
  if (value === null || typeof value !== "object") return false;
  return (
    "code" in value &&
    typeof value.code === "number" &&
    value.code !== 200 &&
    "message" in value &&
    typeof value.message === "string"
  );
}

export type BachVideoModel =
  | "Bach-1.0-Pro"
  | "Bach-1.0-Pro-Ads"
  | "Bach-1.0-Pro-Film";

export type BachVideoTaskType = "t2v" | "i2v" | "r2v";

export type BachVideoTaskMode = "auto" | "edit";

export type BachVideoAspectRatio =
  | "4:3"
  | "3:4"
  | "16:9"
  | "9:16"
  | "21:9"
  | "1:1"
  | "auto";

export type BachVideoResolution = "480p" | "1080p" | "4k";

export type BachVideoReferenceInputType = "image" | "video" | "audio";

export interface BachVideoReferenceInput {
  type: BachVideoReferenceInputType;
  /** Publicly reachable HTTP/HTTPS URL. */
  url: string;
  /** Optional start offset within this asset, in seconds (≥ 0). */
  start_time?: number;
}

export interface BachVideoV2Input {
  /** Generation mode; defaults to `"t2v"`. */
  task?: BachVideoTaskType;
  /** Defaults to `"auto"`. `"edit"` requires `task: "r2v"` and one 5–16 s video. */
  task_mode?: BachVideoTaskMode;
  /** Text prompt describing the video (not blank, ≤ 6,500 chars). */
  prompt: string;
  /** Output duration in seconds (default 5; decimals allowed, billed rounded up). 5–16 for t2v/i2v, 4–30 for r2v; ignored in edit. */
  duration?: number;
  /** Whether the output keeps an audio track; defaults to `true`. */
  generate_audio?: boolean;
  /** Output aspect ratio; defaults to `"16:9"` for t2v/r2v, always `"auto"` for i2v, ignored in edit. */
  aspect_ratio?: BachVideoAspectRatio;
  /** Output resolution; defaults to `"1080p"`. */
  resolution?: BachVideoResolution;
  /** Random seed (integer 1–100000). */
  seed?: number;
  /** First-frame image URL (`i2v` only). */
  image_url?: string;
  /** Last-frame image URL (`i2v` only). */
  end_image_url?: string;
  /** Reference media items (`r2v` only). */
  reference_inputs?: BachVideoReferenceInput[];
}

export interface BachVideoV2Request {
  /** Model id; defaults to `"Bach-1.0-Pro"`. Case-insensitive upstream. */
  model_name?: BachVideoModel;
  /** Optional HTTP/HTTPS webhook callback URL (≤ 500 chars). */
  callback_url?: string;
  input: BachVideoV2Input;
}

/** Only `TASK_SUCCEEDED` and `TASK_FAILED` are terminal. */
export type BachVideoTaskStatus =
  | "TASK_PENDING"
  | "TASK_PROCESSING"
  | "TASK_SUCCEEDED"
  | "TASK_FAILED"
  | (string & {});

export interface BachVideoTaskCreateData {
  task_id: string;
  status: BachVideoTaskStatus;
  /** Unix seconds. */
  created_at: number;
  [key: string]: unknown;
}

export interface BachVideoTaskCreateResponse {
  /** 200 on success; any other code rejects with `BachError`. */
  code: number;
  message: string;
  data: BachVideoTaskCreateData;
  /** Response time, Unix seconds. */
  timestamp?: number;
  [key: string]: unknown;
}

export interface BachVideoTaskUsage {
  /**
   * Billed output seconds, rounded up. An edit reports the reference video's
   * length here. Bach bills reference seconds separately. Zero on failure.
   */
  video_output: number;
  [key: string]: unknown;
}

export interface BachVideoTask {
  task_id: string;
  /** Keep querying until `TASK_SUCCEEDED` or `TASK_FAILED`. */
  status: BachVideoTaskStatus;
  /** Unix seconds. */
  created_at: number;
  /** Unix seconds; absent until generation starts. */
  started_at?: number;
  /** Estimated generation time in seconds; only while processing. */
  estimated_seconds?: number;
  /** Unix seconds; only in a terminal state. */
  completed_at?: number;
  /** Video download URL; only on `TASK_SUCCEEDED`. */
  video_url?: string;
  /** Only in a terminal state. */
  usage?: BachVideoTaskUsage;
  /** Failure reason; only on `TASK_FAILED`. */
  message?: string;
  [key: string]: unknown;
}

export interface BachVideoTaskResponse {
  /** 200 on success; any other code rejects with `BachError`. */
  code: number;
  message: string;
  data: BachVideoTask;
  /** Response time, Unix seconds. */
  timestamp?: number;
  [key: string]: unknown;
}

export interface BachApiVdrVideoV2Namespace {
  /**
   * Creates a paid video generation task and answers at once with its
   * `task_id`. Never resubmit automatically: a create whose answer was lost
   * may still have created, and billed, a task.
   */
  (
    req: BachVideoV2Request,
    signal?: AbortSignal
  ): Promise<BachVideoTaskCreateResponse>;
  schema: typeof BachVideoV2RequestSchema;
  /**
   * Reads one video task's status and, once it succeeded, its video URL and
   * billed seconds. The query is free, so after a timeout query the same id
   * again. A failed generation still resolves, with `data.status`
   * `TASK_FAILED` and the reason in `data.message`.
   */
  retrieve: (
    taskId: string,
    signal?: AbortSignal
  ) => Promise<BachVideoTaskResponse>;
}

export interface BachApiVdrVideoNamespace {
  v2: BachApiVdrVideoV2Namespace;
}

export interface BachApiVdrNamespace {
  video: BachApiVdrVideoNamespace;
}

export interface BachApiNamespace {
  vdr: BachApiVdrNamespace;
}

export interface BachProvider {
  api: BachApiNamespace;
}
