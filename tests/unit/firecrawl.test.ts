import { afterEach, describe, expect, it, vi } from "vitest";

import {
  FirecrawlError,
  createFirecrawl,
  isFirecrawlErrorBody,
} from "@apicity/firecrawl";

interface CapturedRequest {
  url: string;
  init: RequestInit;
}

function capture(respond: () => Response) {
  const requests: CapturedRequest[] = [];
  const fetch: typeof globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), init: init ?? {} });
    return respond();
  };
  return { requests, fetch };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// The answer recorded on 2026-12-16 for a free-plan team.
const CREDIT_USAGE = {
  success: true,
  data: {
    remainingCredits: 1048,
    planCredits: 1000,
    billingPeriodStart: "2026-12-16T03:53:14.001Z",
    billingPeriodEnd: "2027-01-16T03:53:14.001Z",
  },
};

// Never answers; rejects once the request's signal aborts.
const hangingFetch: typeof globalThis.fetch = (_url, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener(
      "abort",
      () => reject(new Error("aborted")),
      { once: true }
    );
  });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("firecrawl provider", () => {
  it("reads credit usage with the key as a Bearer token", async () => {
    const { requests, fetch } = capture(() => jsonResponse(CREDIT_USAGE));
    const firecrawl = createFirecrawl({ apiKey: "fc-key", fetch });

    await expect(firecrawl.v2.team.creditUsage()).resolves.toEqual(
      CREDIT_USAGE
    );

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.firecrawl.dev/v2/team/credit-usage"
    );
    expect(requests[0].init.method).toBe("GET");
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer fc-key",
    });
    expect(requests[0].init.body).toBeUndefined();
  });

  it("strips trailing slashes from baseURL in linear time", async () => {
    const { requests, fetch } = capture(() => jsonResponse(CREDIT_USAGE));
    const firecrawl = createFirecrawl({
      apiKey: "fc-key",
      baseURL: `https://proxy.example/${"/".repeat(50000)}`,
      fetch,
    });
    await firecrawl.v2.team.creditUsage();
    expect(requests[0].url).toBe("https://proxy.example/v2/team/credit-usage");
  });

  it("falls back to FIRECRAWL_API_KEY", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "fc-env-key");
    const { requests, fetch } = capture(() => jsonResponse(CREDIT_USAGE));
    await createFirecrawl({ fetch }).v2.team.creditUsage();
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer fc-env-key",
    });
  });

  it("fails before any request when no key is set", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "");
    const { requests, fetch } = capture(() => jsonResponse(CREDIT_USAGE));
    const error = await createFirecrawl({ fetch })
      .v2.team.creditUsage()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(FirecrawlError);
    expect(error).toMatchObject({ status: 401 });
    expect(requests).toHaveLength(0);
  });

  it("keeps the status, code and body of an error envelope", async () => {
    const body = {
      success: false,
      error: "Insufficient credits to perform this request.",
      code: "insufficient_credits",
    };
    const { fetch } = capture(() => jsonResponse(body, 402));
    const error = await createFirecrawl({ apiKey: "fc-key", fetch })
      .v2.team.creditUsage()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(FirecrawlError);
    expect(error).toMatchObject({
      name: "FirecrawlError",
      status: 402,
      code: "insufficient_credits",
      body,
      message:
        "Firecrawl API error 402: Insufficient credits to perform this request.",
    });
  });

  it("rejects a 2xx answer that says success: false", async () => {
    const body = { success: false, error: "Could not find credit usage" };
    const { fetch } = capture(() => jsonResponse(body, 200));
    const error = await createFirecrawl({ apiKey: "fc-key", fetch })
      .v2.team.creditUsage()
      .catch((caught: unknown) => caught);
    expect(error).toMatchObject({ status: 200, body, code: undefined });
  });

  it("keeps a non-JSON error body as text, with the key redacted", async () => {
    const { fetch } = capture(
      () => new Response("bad gateway for fc-key", { status: 502 })
    );
    const error = await createFirecrawl({ apiKey: "fc-key", fetch })
      .v2.team.creditUsage()
      .catch((caught: unknown) => caught);
    expect(error).toMatchObject({
      status: 502,
      body: "bad gateway for [REDACTED]",
      message: "Firecrawl API error 502: bad gateway for [REDACTED]",
    });
  });

  it("rejects a 2xx answer that is not a JSON object", async () => {
    const { fetch } = capture(() => jsonResponse([1, 2], 200));
    await expect(
      createFirecrawl({ apiKey: "fc-key", fetch }).v2.team.creditUsage()
    ).rejects.toMatchObject({
      status: 200,
      message: "Firecrawl API returned invalid JSON",
    });
  });

  it("times out with 408", async () => {
    const firecrawl = createFirecrawl({
      apiKey: "fc-key",
      timeout: 5,
      fetch: hangingFetch,
    });
    await expect(firecrawl.v2.team.creditUsage()).rejects.toMatchObject({
      status: 408,
    });
  });

  it("reports a caller abort as 499", async () => {
    const controller = new AbortController();
    const firecrawl = createFirecrawl({
      apiKey: "fc-key",
      fetch: hangingFetch,
    });
    const pending = firecrawl.v2.team.creditUsage(controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ status: 499 });
  });

  it("redacts the key from a transport failure", async () => {
    const fetch: typeof globalThis.fetch = async () => {
      throw new Error("connect failed with fc-key");
    };
    await expect(
      createFirecrawl({ apiKey: "fc-key", fetch }).v2.team.creditUsage()
    ).rejects.toMatchObject({
      status: 500,
      message: "Firecrawl request failed: connect failed with [REDACTED]",
    });
  });
});

describe("isFirecrawlErrorBody", () => {
  it("accepts the documented envelope only", () => {
    expect(
      isFirecrawlErrorBody({
        success: false,
        error: "Unauthorized: Invalid token",
      })
    ).toBe(true);
    expect(isFirecrawlErrorBody({ success: true, data: {} })).toBe(false);
    expect(isFirecrawlErrorBody({ success: false })).toBe(false);
    expect(isFirecrawlErrorBody({ error: "no success flag" })).toBe(false);
    expect(isFirecrawlErrorBody(null)).toBe(false);
    expect(isFirecrawlErrorBody("error")).toBe(false);
  });
});
