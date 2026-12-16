import type { FirecrawlV2ScrapeRequestSchema } from "./zod";

/** HTTP status; 408 for timeout, 499 for caller abort, 500 for transport errors. */
export class FirecrawlError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown,
    /** Upstream `code`, e.g. "insufficient_credits"; absent on a rejected key. */
    public readonly code?: string
  ) {
    super(message);
    this.name = "FirecrawlError";
  }
}

export interface FirecrawlOptions {
  /** Sent as Authorization: Bearer; defaults to FIRECRAWL_API_KEY. */
  apiKey?: string;
  /** Host root; defaults to https://api.firecrawl.dev (paths carry `/v2`). */
  baseURL?: string;
  timeout?: number;
  fetch?: typeof fetch;
}

/**
 * Firecrawl's error envelope: `{ success: false, error, code? }`. A rejected
 * key answers 401 `{ success: false, error: "Unauthorized: Invalid token" }`.
 */
export interface FirecrawlErrorBody {
  success: false;
  error: string;
  code?: string;
  chargeId?: string;
  jobId?: string;
  [key: string]: unknown;
}

export function isFirecrawlErrorBody(
  value: unknown
): value is FirecrawlErrorBody {
  if (value === null || typeof value !== "object") return false;
  return (
    "success" in value &&
    value.success === false &&
    "error" in value &&
    typeof value.error === "string"
  );
}

export interface FirecrawlCreditUsage {
  /** Credits left, coupon and pay-as-you-go credits included. */
  remainingCredits: number;
  /** Credits the plan grants each billing period. */
  planCredits: number;
  /** ISO date-time the current billing period started, or null. */
  billingPeriodStart: string | null;
  /** ISO date-time the current billing period ends, or null. */
  billingPeriodEnd: string | null;
  [key: string]: unknown;
}

export interface FirecrawlCreditUsageResponse {
  success: true;
  data: FirecrawlCreditUsage;
}

/**
 * One catalogued provider tool to run from Firecrawl's Alexandria catalogue,
 * such as Hirebase `jobs/search`.
 */
export interface FirecrawlAlexandriaCall {
  /** Catalogued provider, e.g. "hirebase"; "firecrawl" for Find Tools. */
  provider: string;
  /** Provider-relative capability, e.g. "jobs/search". */
  capability: string;
  /** Capability options as its contract defines them, e.g. `{ limit: 1 }`. */
  options?: Record<string, unknown>;
}

/**
 * The Alexandria form of `POST /v2/scrape`: run provider tools instead of
 * scraping a URL. Only `timeout`, `origin` and `integration` may sit beside
 * `alexandria`; `url`, `formats` and other scrape options answer 400.
 */
export interface FirecrawlV2ScrapeRequest {
  /** One call, or a batch of 1 to 20 calls answered in request order. */
  alexandria: FirecrawlAlexandriaCall | FirecrawlAlexandriaCall[];
  /** Milliseconds, 1,000 to 300,000; Firecrawl defaults to 60,000. */
  timeout?: number;
  origin?: string;
  integration?: string;
}

/** A call that ran: its answer and the credits it billed. */
export interface FirecrawlAlexandriaCallResult<TData = unknown> {
  provider: string;
  capability: string;
  /** Credits this call billed; an empty page or an unknown id bills 0. */
  creditsCost: number;
  /** The tool's answer, as its contract defines it. */
  data: TData;
  /** Records returned, when the tool counts them. */
  records?: number;
  /** The upstream provider's HTTP status, when it has one. */
  upstreamStatus?: number;
  /** Absent on a call that ran; see {@link FirecrawlAlexandriaResult}. */
  error?: undefined;
  [key: string]: unknown;
}

/** A call that failed; it bills nothing. */
export interface FirecrawlAlexandriaCallError {
  provider?: string;
  capability?: string;
  /** Always 0 for a failed call. */
  creditsCost?: number;
  data?: undefined;
  error: {
    code: string;
    message: string;
    /** The upstream provider's HTTP status, when it has one. */
    status?: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/** Narrow with `result.error !== undefined`: only a failed call has `error`. */
export type FirecrawlAlexandriaResult =
  | FirecrawlAlexandriaCallResult
  | FirecrawlAlexandriaCallError;

export interface FirecrawlV2ScrapeResponse {
  success: true;
  /** Request id; a retry with the same `x-request-id` replays this answer. */
  scrape_id: string;
  data: {
    /** One result per call, in request order. */
    alexandria: FirecrawlAlexandriaResult[];
    /** Credits billed across the successful calls. */
    creditsCost: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/** A Hirebase salary range; a range that cannot be a wage is null. */
export interface FirecrawlHirebaseSalaryRange {
  min?: number | null;
  max?: number | null;
  currency?: string | null;
  /** e.g. "yearly" or "hourly". */
  period?: string | null;
  [key: string]: unknown;
}

/**
 * One live job from Hirebase `jobs/search` or `jobs/get`. `description` is
 * Hirebase's own HTML summary of the posting, not the posting's text.
 */
export interface FirecrawlHirebaseJob {
  /** Hirebase job id, for `jobs/get`. */
  _id: string;
  job_title: string;
  description?: string;
  application_link?: string;
  location_raw?: string;
  /** "Remote", "Hybrid" or "In-Person". */
  location_type?: string;
  /** "Full Time", "Part Time", "Contract / Temporary" or "Internship". */
  job_type?: string;
  /** YYYY-MM-DD. */
  date_posted?: string;
  job_board?: string;
  company_name?: string;
  company_slug?: string;
  /** The company's website domain. */
  company_link?: string;
  company_data?: Record<string, unknown>;
  locations?: Array<Record<string, unknown>>;
  salary_range?: FirecrawlHirebaseSalaryRange | null;
  yoe_range?: { min?: number | null; max?: number | null } | null;
  experience_level?: string | null;
  recruiter_agency?: boolean;
  [key: string]: unknown;
}

/** The `data` of a Hirebase `jobs/search` result. */
export interface FirecrawlHirebaseJobsSearchData {
  jobs: FirecrawlHirebaseJob[];
  total_count?: number;
  company_count?: number;
  page?: number;
  limit?: number;
  total_pages?: number;
  /** Set when no job matched `job_titles` as sent: the jobs are close matches. */
  title_fallback?: unknown;
  keyword_fallback?: unknown;
  [key: string]: unknown;
}

export interface FirecrawlV2ScrapeMethod {
  /**
   * Runs Alexandria provider tools and bills each call's listed credits,
   * e.g. Hirebase `jobs/search` bills 2 credits per job returned, at most
   * `limit` (1 to 100, default 10). Never resubmit a paid call automatically.
   */
  (
    req: FirecrawlV2ScrapeRequest,
    signal?: AbortSignal
  ): Promise<FirecrawlV2ScrapeResponse>;
  schema: typeof FirecrawlV2ScrapeRequestSchema;
}

export interface FirecrawlV2TeamNamespace {
  /** Free read of the team's remaining and plan credits. */
  creditUsage(signal?: AbortSignal): Promise<FirecrawlCreditUsageResponse>;
}

export interface FirecrawlV2Namespace {
  scrape: FirecrawlV2ScrapeMethod;
  team: FirecrawlV2TeamNamespace;
}

export interface FirecrawlProvider {
  v2: FirecrawlV2Namespace;
}
