/** HTTP status; 408 for timeout, 499 for caller abort, 500 for transport errors. */
export class BachError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown,
    /** Upstream envelope `code`, e.g. 1200 for an unknown task. */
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
 * Bach's error envelope. Recorded 2026-12-27: 1200 (404) for an unknown task
 * and 1100 (401) for a rejected key. Documented: 1101 (401) for a missing
 * Authorization header and 1103 (401) for an expired legacy token.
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

/** Only `TASK_SUCCEEDED` and `TASK_FAILED` are terminal. */
export type BachVideoTaskStatus =
  | "TASK_PENDING"
  | "TASK_PROCESSING"
  | "TASK_SUCCEEDED"
  | "TASK_FAILED"
  | (string & {});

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

export interface BachApiVdrVideoV2Namespace {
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
