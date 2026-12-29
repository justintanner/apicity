import type {
  BachBatchUploadCommitRequestSchema,
  BachVideoV2RequestSchema,
} from "./zod";

/** HTTP status; 408 for timeout, 499 for caller abort, 500 for transport errors. */
export class BachError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown,
    /** Upstream envelope `code`, e.g. 1000 for invalid input or 1200 for an unknown task or batch. */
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
 * body, 1200 (404) for an unknown task or upload batch, and 1100 (401) for a rejected key.
 * Recorded 2026-12-29: 10004 (400) for an upload with an empty asset list; an
 * upload answers 10001 to 10016 and names the rule in `data.reason`.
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
  /** Multimodal reference sub-mode; defaults to `"auto"`. `"edit"` needs `task: "r2v"` and one video. */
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
   * Billed output seconds, rounded up; the reference video's length for an
   * edit, and 0 on failure.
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

export type BachBatchUploadType = "url" | "base64";

export type BachBatchUploadFormat =
  | "jpg"
  | "jpeg"
  | "png"
  | "gif"
  | "bmp"
  | "webp"
  | "tiff"
  | "tif"
  | "mp4"
  | "mov"
  | "wav"
  | "mp3";

/** One image, video or audio file: Bach's field names say image for all three. */
export interface BachBatchUploadAsset {
  /** Public URL whose path ends in a supported extension, or Base64 data. */
  image_data: string;
  /**
   * Returned in the results, and part of the asset's link. An asset with the
   * name of an earlier one replaces it, and the link can go on serving the
   * earlier file, so give each asset its own name or none.
   */
  image_name?: string;
  /** For Base64 data without a data URL prefix, which needs it. */
  format?: BachBatchUploadFormat;
}

export interface BachBatchUploadAssetList {
  /** How every asset in this list is given. */
  upload_type: BachBatchUploadType;
  /** Your own batch id; Bach generates one when omitted. */
  batch_id?: string;
  /** Not empty; images, videos and audio all go here. */
  images: BachBatchUploadAsset[];
}

/** URLs or Base64 data, sent as JSON. */
export interface BachBatchUploadJsonRequest extends BachBatchUploadAssetList {
  files?: never;
  items?: never;
  image_names?: never;
}

/** Local files, sent as multipart/form-data. Needs `files`, `items` or both. */
export interface BachBatchUploadFormRequest {
  /**
   * Bach reads the format from a `File`'s name, or from a `Blob`'s media
   * `type`, and refuses a file that has neither.
   */
  files?: Blob[];
  /** URLs or Base64 data that join the same batch, after `files`. */
  items?: BachBatchUploadAssetList;
  /** One name for each file, in the same order. */
  image_names?: string[];
  /** Your own batch id; wins over the one inside `items`. */
  batch_id?: string;
  upload_type?: never;
  images?: never;
}

export type BachBatchUploadCommitRequest =
  | BachBatchUploadJsonRequest
  | BachBatchUploadFormRequest;

/** `TASK_SUCCEEDED` means that the batch is finished, not that every asset passed. */
export type BachBatchUploadStatus =
  | "TASK_PENDING"
  | "TASK_PROCESSING"
  | "TASK_SUCCEEDED"
  | (string & {});

export interface BachBatchUploadCommitData {
  batch_id: string;
  /** Number of assets submitted: `files` plus the assets in `items`. */
  total_count: number;
  /** Submission note. */
  message: string;
  status: BachBatchUploadStatus;
  [key: string]: unknown;
}

export interface BachBatchUploadCommitResponse {
  /** 200 on success; any other code rejects with `BachError`. */
  code: number;
  /** Documented, but absent from every recorded success. */
  message?: string;
  data: BachBatchUploadCommitData;
  /** Response time, Unix seconds. */
  timestamp?: number;
  [key: string]: unknown;
}

export type BachBatchUploadResultStatus =
  | "TASK_SUCCEEDED"
  | "TASK_FAILED"
  | (string & {});

export interface BachBatchUploadResult {
  /**
   * Position in the batch, from 0: `files` first, then the assets in `items`.
   * Bach does not sort the results by it, so match by `index`.
   */
  index: number;
  /**
   * The asset's `image_name`, or the file's entry in `image_names`. Absent
   * when you gave none: a `File`'s own name does not come back.
   */
  image_name?: string;
  /** Signed link, good for 30 days; only on `TASK_SUCCEEDED`. */
  image_url?: string;
  status: BachBatchUploadResultStatus;
  /** Failure reason; only on `TASK_FAILED`. */
  error_message?: string;
  [key: string]: unknown;
}

export interface BachBatchUploadStatusData {
  batch_id: string;
  total_count: number;
  processed_count: number;
  success_count: number;
  failed_count: number;
  /** Not in the docs, but in every recorded answer. */
  pending_count?: number;
  /**
   * `TASK_SUCCEEDED` means that the batch is finished, not that every asset
   * was uploaded: each result has its own `status`.
   */
  status: BachBatchUploadStatus;
  /** One result for each asset; absent until the batch is finished. */
  results?: BachBatchUploadResult[];
  [key: string]: unknown;
}

export interface BachBatchUploadStatusResponse {
  /** 200 on success; any other code rejects with `BachError`. */
  code: number;
  /** Documented, but absent from every recorded success. */
  message?: string;
  data: BachBatchUploadStatusData;
  /** Response time, Unix seconds. */
  timestamp?: number;
  [key: string]: unknown;
}

export interface BachApiVdrBatchUploadCommitNamespace {
  /**
   * Uploads images, videos or audio for free and answers at once with a
   * `batch_id`; Bach processes the batch afterwards. If one asset fails a
   * check at submit time, the call rejects and no batch is made. The
   * provider's `timeout` (60 s by default) covers sending the files, so raise
   * it for a large batch.
   */
  (
    req: BachBatchUploadCommitRequest,
    signal?: AbortSignal
  ): Promise<BachBatchUploadCommitResponse>;
  schema: typeof BachBatchUploadCommitRequestSchema;
}

export interface BachApiVdrBatchUploadNamespace {
  commit: BachApiVdrBatchUploadCommitNamespace;
  /**
   * Reads one batch's progress and, once `data.status` is `TASK_SUCCEEDED`,
   * the link or the failure reason of each asset. The query is free; Bach
   * asks for 2 to 5 seconds between two of them. An unknown or expired batch
   * rejects with code 1200.
   */
  status: (
    batchId: string,
    signal?: AbortSignal
  ) => Promise<BachBatchUploadStatusResponse>;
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
  batchUpload: BachApiVdrBatchUploadNamespace;
  video: BachApiVdrVideoNamespace;
}

export interface BachApiNamespace {
  vdr: BachApiVdrNamespace;
}

export interface BachProvider {
  api: BachApiNamespace;
}
