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

export interface FirecrawlV2TeamNamespace {
  /** Free read of the team's remaining and plan credits. */
  creditUsage(signal?: AbortSignal): Promise<FirecrawlCreditUsageResponse>;
}

export interface FirecrawlV2Namespace {
  team: FirecrawlV2TeamNamespace;
}

export interface FirecrawlProvider {
  v2: FirecrawlV2Namespace;
}
