import { afterEach, describe, expect, it, vi } from "vitest";

import {
  FirecrawlError,
  createFirecrawl,
  isFirecrawlErrorBody,
} from "@apicity/firecrawl";
import { FirecrawlV2ScrapeRequestSchema } from "@apicity/firecrawl/zod";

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

const JOBS_SEARCH = {
  provider: "hirebase",
  capability: "jobs/search",
  options: { job_titles: ["Data Engineer"], limit: 1 },
};

const SCRAPE_ANSWER = {
  success: true,
  scrape_id: "scrape-1",
  data: {
    alexandria: [
      {
        provider: "hirebase",
        capability: "jobs/search",
        creditsCost: 2,
        data: { jobs: [{ _id: "job-1", job_title: "Data Engineer" }] },
        records: 1,
      },
    ],
    creditsCost: 2,
  },
};

describe("firecrawl v2.scrape", () => {
  it("posts the alexandria body as JSON with the key as a Bearer token", async () => {
    const { requests, fetch } = capture(() => jsonResponse(SCRAPE_ANSWER));
    const firecrawl = createFirecrawl({ apiKey: "fc-key", fetch });

    await expect(
      firecrawl.v2.scrape({ alexandria: JOBS_SEARCH })
    ).resolves.toEqual(SCRAPE_ANSWER);

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe("https://api.firecrawl.dev/v2/scrape");
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer fc-key",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(requests[0].init.body))).toEqual({
      alexandria: JOBS_SEARCH,
    });
  });

  it("keeps a failed call's error inside a successful answer", async () => {
    const answer = {
      success: true,
      scrape_id: "scrape-2",
      data: {
        alexandria: [
          {
            provider: "hirebase",
            capability: "jobs/get",
            creditsCost: 0,
            error: { code: "not_found", message: "No such job", status: 404 },
          },
        ],
        creditsCost: 0,
      },
    };
    const { fetch } = capture(() => jsonResponse(answer));
    const response = await createFirecrawl({
      apiKey: "fc-key",
      fetch,
    }).v2.scrape({
      alexandria: [
        {
          provider: "hirebase",
          capability: "jobs/get",
          options: { job_id: "x" },
        },
      ],
    });
    const [result] = response.data.alexandria;
    if (result.error === undefined) throw new Error("expected a failed call");
    expect(result.error.code).toBe("not_found");
    expect(result.creditsCost).toBe(0);
  });

  it("rejects an unknown capability with its upstream code", async () => {
    const body = {
      success: false,
      error: 'Unknown capability "jobs/not-a-tool" on hirebase.',
      code: "unknown_capability",
    };
    const { fetch } = capture(() => jsonResponse(body, 404));
    await expect(
      createFirecrawl({ apiKey: "fc-key", fetch }).v2.scrape({
        alexandria: { provider: "hirebase", capability: "jobs/not-a-tool" },
      })
    ).rejects.toMatchObject({ status: 404, code: "unknown_capability", body });
  });

  it("exposes the request schema on the endpoint", () => {
    const firecrawl = createFirecrawl({ apiKey: "fc-key" });
    expect(firecrawl.v2.scrape.schema).toBe(FirecrawlV2ScrapeRequestSchema);
  });
});

describe("FirecrawlV2ScrapeRequestSchema", () => {
  const call = { provider: "hirebase", capability: "jobs/search" };

  it("accepts one call or a batch of 1 to 20", () => {
    expect(
      FirecrawlV2ScrapeRequestSchema.safeParse({ alexandria: JOBS_SEARCH })
        .success
    ).toBe(true);
    expect(
      FirecrawlV2ScrapeRequestSchema.safeParse({
        alexandria: Array.from({ length: 20 }, () => call),
        timeout: 60000,
      }).success
    ).toBe(true);
  });

  it("refuses an empty batch, 21 calls, a blank capability and a bad timeout", () => {
    for (const body of [
      { alexandria: [] },
      { alexandria: Array.from({ length: 21 }, () => call) },
      { alexandria: { provider: "hirebase", capability: "" } },
      { alexandria: call, timeout: 999 },
      { alexandria: call, timeout: 300001 },
      {},
    ]) {
      expect(
        FirecrawlV2ScrapeRequestSchema.safeParse(body).success,
        JSON.stringify(body).slice(0, 80)
      ).toBe(false);
    }
  });
});
