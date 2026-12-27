import { afterEach, describe, expect, it, vi } from "vitest";

import { BachError, createBach, isBachErrorBody } from "@apicity/bach";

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

const TASK_ID = "550e8400-e29b-41d4-a716-446655440000";

// The finished-task sample from https://www.bach.art/api/docs/query_task.
const SUCCEEDED = {
  code: 200,
  message: "Success",
  data: {
    task_id: TASK_ID,
    status: "TASK_SUCCEEDED",
    created_at: 1778313600,
    started_at: 1778313610,
    completed_at: 1778313700,
    video_url: "https://example.com/result.mp4",
    usage: { video_output: 5 },
  },
  timestamp: 1778313700,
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

async function rejection(call: Promise<unknown>): Promise<BachError> {
  const error = await call.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(BachError);
  return error as BachError;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("bach provider", () => {
  it("queries a video task with the key as a Bearer token", async () => {
    const { requests, fetch } = capture(() => jsonResponse(SUCCEEDED));
    const bach = createBach({ apiKey: "sk-bach-key", fetch });

    await expect(bach.api.vdr.video.v2.retrieve(TASK_ID)).resolves.toEqual(
      SUCCEEDED
    );

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      `https://api-gen-na.bach.art/api/vdr/video/v2/${TASK_ID}`
    );
    expect(requests[0].init.method).toBe("GET");
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer sk-bach-key",
    });
    expect(requests[0].init.body).toBeUndefined();
  });

  it("resolves a failed generation with its reason and zero billed seconds", async () => {
    const failed = {
      code: 200,
      message: "Success",
      data: {
        task_id: TASK_ID,
        status: "TASK_FAILED",
        created_at: 1778313600,
        completed_at: 1778313700,
        usage: { video_output: 0 },
        message: "reference media is unreachable",
      },
      timestamp: 1778313700,
    };
    const { fetch } = capture(() => jsonResponse(failed));

    await expect(
      createBach({ apiKey: "sk-bach-key", fetch }).api.vdr.video.v2.retrieve(
        TASK_ID
      )
    ).resolves.toEqual(failed);
  });

  it("strips trailing slashes from baseURL and encodes the task id", async () => {
    const { requests, fetch } = capture(() => jsonResponse(SUCCEEDED));
    const bach = createBach({
      apiKey: "sk-bach-key",
      baseURL: `https://bach.test/api/vdr${"/".repeat(50_000)}`,
      fetch,
    });

    await bach.api.vdr.video.v2.retrieve("a/b c?d");

    expect(requests[0].url).toBe(
      "https://bach.test/api/vdr/video/v2/a%2Fb%20c%3Fd"
    );
  });

  it("reads BACH_API_KEY when no apiKey is passed", async () => {
    vi.stubEnv("BACH_API_KEY", "sk-bach-env");
    const { requests, fetch } = capture(() => jsonResponse(SUCCEEDED));

    await createBach({ fetch }).api.vdr.video.v2.retrieve(TASK_ID);

    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer sk-bach-env",
    });
  });

  it("rejects without a key before sending anything", async () => {
    vi.stubEnv("BACH_API_KEY", "");
    const { requests, fetch } = capture(() => jsonResponse(SUCCEEDED));

    const error = await rejection(
      createBach({ fetch }).api.vdr.video.v2.retrieve(TASK_ID)
    );

    expect(error).toMatchObject({
      name: "BachError",
      message: "Bach API key is required. Pass apiKey or set BACH_API_KEY.",
      status: 401,
    });
    expect(requests).toHaveLength(0);
  });

  it("rejects an error envelope with its status, code and body", async () => {
    // Recorded 2026-12-27 for a request without the Authorization header.
    const body = {
      message: "Authorization header is missing.",
      code: 1101,
      data: {},
    };
    const { fetch } = capture(() => jsonResponse(body, 401));

    const error = await rejection(
      createBach({ apiKey: "sk-bach-key", fetch }).api.vdr.video.v2.retrieve(
        TASK_ID
      )
    );

    expect(error).toMatchObject({
      message: "Bach API error 401: Authorization header is missing.",
      status: 401,
      code: 1101,
      body,
    });
  });

  it("rejects an envelope code other than 200 on an HTTP 200 answer", async () => {
    const body = { code: 1200, message: "not available", data: {} };
    const { fetch } = capture(() => jsonResponse(body));

    const error = await rejection(
      createBach({ apiKey: "sk-bach-key", fetch }).api.vdr.video.v2.retrieve(
        TASK_ID
      )
    );

    expect(error).toMatchObject({ status: 200, code: 1200, body });
  });

  it("redacts the key from an error body that echoes it", async () => {
    const { fetch } = capture(() =>
      jsonResponse({ code: 1100, message: "bad key sk-bach-key" }, 401)
    );

    const error = await rejection(
      createBach({ apiKey: "sk-bach-key", fetch }).api.vdr.video.v2.retrieve(
        TASK_ID
      )
    );

    expect(error.message).toBe("Bach API error 401: bad key [REDACTED]");
    expect(JSON.stringify(error.body)).not.toContain("sk-bach-key");
  });

  it("rejects a non-JSON error with its status and a bounded message", async () => {
    const page = `<html>${"x".repeat(500)}</html>`;
    const { fetch } = capture(() => new Response(page, { status: 502 }));

    const error = await rejection(
      createBach({ apiKey: "sk-bach-key", fetch }).api.vdr.video.v2.retrieve(
        TASK_ID
      )
    );

    expect(error).toMatchObject({ status: 502, body: page });
    expect(error.code).toBeUndefined();
    expect(error.message).toBe(`Bach API error 502: ${page.slice(0, 200)}`);
  });

  it("rejects a successful answer that is not a JSON object", async () => {
    const { fetch } = capture(() => new Response("ok", { status: 200 }));

    const error = await rejection(
      createBach({ apiKey: "sk-bach-key", fetch }).api.vdr.video.v2.retrieve(
        TASK_ID
      )
    );

    expect(error).toMatchObject({
      message: "Bach API returned invalid JSON",
      status: 200,
      body: "ok",
    });
  });

  it("reports a timeout as 408, a caller abort as 499 and no response as 500", async () => {
    const timedOut = await rejection(
      createBach({
        apiKey: "sk-bach-key",
        timeout: 1,
        fetch: hangingFetch,
      }).api.vdr.video.v2.retrieve(TASK_ID)
    );
    expect(timedOut.status).toBe(408);

    const caller = new AbortController();
    const pending = rejection(
      createBach({
        apiKey: "sk-bach-key",
        fetch: hangingFetch,
      }).api.vdr.video.v2.retrieve(TASK_ID, caller.signal)
    );
    caller.abort();
    expect((await pending).status).toBe(499);

    const unsent = await rejection(
      createBach({
        apiKey: "sk-bach-key",
        fetch: async () => {
          throw new TypeError("fetch failed for sk-bach-key");
        },
      }).api.vdr.video.v2.retrieve(TASK_ID)
    );
    expect(unsent).toMatchObject({
      message: "Bach request failed: fetch failed for [REDACTED]",
      status: 500,
    });
  });

  it("recognises the error envelope", () => {
    expect(isBachErrorBody({ code: 1200, message: "x", data: {} })).toBe(true);
    expect(isBachErrorBody(SUCCEEDED)).toBe(false);
    expect(isBachErrorBody({ code: 1200 })).toBe(false);
    expect(isBachErrorBody({ code: "1200", message: "x" })).toBe(false);
    expect(isBachErrorBody("x")).toBe(false);
    expect(isBachErrorBody(null)).toBe(false);
  });
});
