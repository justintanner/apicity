import { guardHeaders } from "./guard-headers";
import { attachExamples } from "./example";
import { FirecrawlError, isFirecrawlErrorBody } from "./types";
import type {
  FirecrawlCreditUsageResponse,
  FirecrawlOptions,
  FirecrawlProvider,
  FirecrawlV2ScrapeRequest,
  FirecrawlV2ScrapeResponse,
} from "./types";
import { FirecrawlV2ScrapeRequestSchema } from "./zod";

// Drops trailing slashes in one linear pass. A `/\/+$/` replace backtracks
// quadratically on a caller's long run of slashes (CodeQL js/polynomial-redos).
function trimTrailingSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url.charCodeAt(end - 1) === 47) end--;
  return url.slice(0, end);
}

export function createFirecrawl(
  options: FirecrawlOptions = {}
): FirecrawlProvider {
  const baseURL = trimTrailingSlashes(
    options.baseURL ?? "https://api.firecrawl.dev"
  );
  const doFetch = guardHeaders(options.fetch ?? fetch);
  // A scrape's own `timeout` reaches 300 s, so the client waits past it
  // rather than abandon a call Firecrawl may still bill.
  const timeout = options.timeout ?? 330000;

  function apiKey(): string {
    const key = options.apiKey ?? process.env.FIRECRAWL_API_KEY;
    if (!key) {
      throw new FirecrawlError(
        "Firecrawl API key is required. Pass apiKey or set FIRECRAWL_API_KEY.",
        401
      );
    }
    return key;
  }

  async function request<T>(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
    signal?: AbortSignal
  ): Promise<T> {
    const key = apiKey();
    const controller = new AbortController();
    const relayAbort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener("abort", relayAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await doFetch(`${baseURL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${key}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
      });
      const raw = (await response.text()).replaceAll(key, "[REDACTED]");
      let parsed: unknown = raw;
      try {
        parsed = JSON.parse(raw) as unknown;
      } catch {
        /* Keep non-JSON answers as text. */
      }
      // A 2xx answer can still carry `success: false`.
      if (!response.ok || isFirecrawlErrorBody(parsed)) {
        const envelope = isFirecrawlErrorBody(parsed) ? parsed : undefined;
        throw new FirecrawlError(
          `Firecrawl API error ${response.status}: ${envelope?.error ?? raw.slice(0, 200)}`,
          response.status,
          parsed,
          typeof envelope?.code === "string" ? envelope.code : undefined
        );
      }
      if (
        parsed === null ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        throw new FirecrawlError(
          "Firecrawl API returned invalid JSON",
          response.status,
          parsed
        );
      }
      return parsed as T;
    } catch (error) {
      if (error instanceof FirecrawlError) throw error;
      if (signal?.aborted)
        throw new FirecrawlError("Firecrawl request aborted by caller", 499);
      if (controller.signal.aborted)
        throw new FirecrawlError("Firecrawl request timed out", 408);
      throw new FirecrawlError(
        `Firecrawl request failed: ${(error instanceof Error ? error.message : String(error)).replaceAll(key, "[REDACTED]")}`,
        500
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", relayAbort);
    }
  }

  return attachExamples({
    v2: {
      // POST https://api.firecrawl.dev/v2/scrape
      // Docs: https://docs.firecrawl.dev/api-reference/endpoint/scrape
      scrape: Object.assign(
        async (req: FirecrawlV2ScrapeRequest, signal?: AbortSignal) => {
          return request<FirecrawlV2ScrapeResponse>(
            "POST",
            "/v2/scrape",
            req,
            signal
          );
        },
        { schema: FirecrawlV2ScrapeRequestSchema }
      ),
      team: {
        // GET https://api.firecrawl.dev/v2/team/credit-usage
        // Docs: https://docs.firecrawl.dev/api-reference/endpoint/credit-usage
        creditUsage: async (signal?: AbortSignal) => {
          return request<FirecrawlCreditUsageResponse>(
            "GET",
            "/v2/team/credit-usage",
            undefined,
            signal
          );
        },
      },
    },
  });
}
