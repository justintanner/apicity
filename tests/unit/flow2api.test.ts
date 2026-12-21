import { afterEach, describe, expect, it, vi } from "vitest";

import {
  Flow2ApiError,
  createFlow2Api,
  isFlow2ApiErrorBody,
} from "@apicity/flow2api";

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

const MODELS = {
  object: "list",
  data: [
    {
      id: "nano-banana-3",
      object: "model",
      owned_by: "flow2api",
      description: "Nano Banana 3",
    },
  ],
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
  vi.useRealTimers();
});

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((caught: unknown) => caught);
}

describe("flow2api provider", () => {
  it("reads the catalog from the default origin with a Bearer key", async () => {
    const { requests, fetch } = capture(() => jsonResponse(MODELS));
    const flow2api = createFlow2Api({ apiKey: "f2a-key", fetch });

    await expect(flow2api.v1.models()).resolves.toEqual(MODELS);

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe("http://localhost:8000/v1/models");
    expect(requests[0].init.method).toBe("GET");
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer f2a-key",
      "Accept-Language": "en",
    });
    expect(requests[0].init.body).toBeUndefined();
  });

  it("uses baseURL as the server origin, without trailing slashes", async () => {
    const { requests, fetch } = capture(() => jsonResponse(MODELS));
    const flow2api = createFlow2Api({
      apiKey: "f2a-key",
      baseURL: `http://flow2api.example.test:8080${"/".repeat(50000)}`,
      fetch,
    });
    await flow2api.v1.models();
    expect(requests[0].url).toBe("http://flow2api.example.test:8080/v1/models");
  });

  it("falls back to FLOW2API_API_KEY", async () => {
    vi.stubEnv("FLOW2API_API_KEY", "f2a-env-key");
    const { requests, fetch } = capture(() => jsonResponse(MODELS));
    await createFlow2Api({ fetch }).v1.models();
    expect(requests[0].init.headers).toMatchObject({
      Authorization: "Bearer f2a-env-key",
    });
  });

  it("fails before any request when no key is set", async () => {
    vi.stubEnv("FLOW2API_API_KEY", "");
    const { requests, fetch } = capture(() => jsonResponse(MODELS));
    const error = await rejection(createFlow2Api({ fetch }).v1.models());
    expect(error).toBeInstanceOf(Flow2ApiError);
    expect(error).toMatchObject({ status: 401 });
    expect(requests).toHaveLength(0);
  });

  it("keeps a FastAPI detail string", async () => {
    const body = { detail: "Invalid API key" };
    const { fetch } = capture(() => jsonResponse(body, 401));
    const error = await rejection(
      createFlow2Api({ apiKey: "f2a-key", fetch }).v1.models()
    );
    expect(error).toBeInstanceOf(Flow2ApiError);
    expect(error).toMatchObject({
      name: "Flow2ApiError",
      status: 401,
      body,
      message: "Flow2API error 401: Invalid API key",
    });
  });

  it("joins a 422 detail list into one message", async () => {
    const body = {
      detail: [
        {
          type: "missing",
          loc: ["body", "contents"],
          msg: "Field required",
          input: {},
        },
        { type: "string_type", loc: ["body", "model"], msg: "Bad model" },
      ],
    };
    const { fetch } = capture(() => jsonResponse(body, 422));
    const error = await rejection(
      createFlow2Api({ apiKey: "f2a-key", fetch }).v1.models()
    );
    expect(error).toMatchObject({
      status: 422,
      body,
      message:
        "Flow2API error 422: body.contents: Field required; body.model: Bad model",
    });
  });

  it("keeps a Gemini-style error envelope", async () => {
    const body = {
      error: {
        code: 400,
        message: "Prompt cannot be empty",
        status: "INVALID_ARGUMENT",
      },
    };
    const { fetch } = capture(() => jsonResponse(body, 400));
    const error = await rejection(
      createFlow2Api({ apiKey: "f2a-key", fetch }).v1.models()
    );
    expect(error).toMatchObject({
      status: 400,
      body,
      message: "Flow2API error 400: Prompt cannot be empty",
    });
  });

  it("keeps a non-JSON error body as text, with the key redacted", async () => {
    const { fetch } = capture(
      () => new Response("bad gateway for f2a-key", { status: 502 })
    );
    const error = await rejection(
      createFlow2Api({ apiKey: "f2a-key", fetch }).v1.models()
    );
    expect(error).toMatchObject({
      status: 502,
      body: "bad gateway for [REDACTED]",
      message: "Flow2API error 502: bad gateway for [REDACTED]",
    });
  });

  it("rejects a 2xx answer that is not a JSON object", async () => {
    const { fetch } = capture(() => jsonResponse([1, 2], 200));
    await expect(
      createFlow2Api({ apiKey: "f2a-key", fetch }).v1.models()
    ).rejects.toMatchObject({
      status: 200,
      message: "Flow2API returned invalid JSON",
    });
  });

  it("times out with 408", async () => {
    const flow2api = createFlow2Api({
      apiKey: "f2a-key",
      timeout: 5,
      fetch: hangingFetch,
    });
    await expect(flow2api.v1.models()).rejects.toMatchObject({ status: 408 });
  });

  it("waits 25 minutes by default, since generations are synchronous", async () => {
    vi.useFakeTimers();
    const flow2api = createFlow2Api({ apiKey: "f2a-key", fetch: hangingFetch });
    let settled = false;
    const pending = flow2api.v1.models().finally(() => {
      settled = true;
    });
    pending.catch(() => {});
    await vi.advanceTimersByTimeAsync(1_499_999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).rejects.toMatchObject({ status: 408 });
  });

  it("reports a caller abort as 499", async () => {
    const controller = new AbortController();
    const flow2api = createFlow2Api({ apiKey: "f2a-key", fetch: hangingFetch });
    const pending = flow2api.v1.models(controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ status: 499 });
  });

  it("redacts the key from a transport failure", async () => {
    const fetch: typeof globalThis.fetch = async () => {
      throw new Error("connect failed with f2a-key");
    };
    await expect(
      createFlow2Api({ apiKey: "f2a-key", fetch }).v1.models()
    ).rejects.toMatchObject({
      status: 500,
      message: "Flow2API request failed: connect failed with [REDACTED]",
    });
  });
});

describe("flow2api v1beta.models.generateContent", () => {
  const REPLY = {
    candidates: [
      {
        content: {
          role: "model",
          parts: [{ inlineData: { mimeType: "image/jpeg", data: "/9j/" } }],
        },
        finishReason: "STOP",
        index: 0,
      },
    ],
    modelVersion: "gemini-3.1-flash-image-thinking-medium-landscape",
  };

  it("posts the request to the model's colon verb", async () => {
    const { requests, fetch } = capture(() => jsonResponse(REPLY));
    const flow2api = createFlow2Api({ apiKey: "f2a-key", fetch });
    const req = {
      contents: [{ role: "user" as const, parts: [{ text: "a lake" }] }],
      generationConfig: { imageConfig: { aspectRatio: "16:9" as const } },
    };

    await expect(
      flow2api.v1beta.models.generateContent("nano-banana-3", req)
    ).resolves.toEqual(REPLY);

    expect(requests[0].url).toBe(
      "http://localhost:8000/v1beta/models/nano-banana-3:generateContent"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer f2a-key",
      "Accept-Language": "en",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(requests[0].init.body))).toEqual(req);
  });

  it("encodes the model path segment", async () => {
    const { requests, fetch } = capture(() => jsonResponse(REPLY));
    await createFlow2Api({
      apiKey: "f2a-key",
      fetch,
    }).v1beta.models.generateContent("a/b c", {
      contents: [{ parts: [{ text: "x" }] }],
    });
    expect(requests[0].url).toBe(
      "http://localhost:8000/v1beta/models/a%2Fb%20c:generateContent"
    );
  });

  it("attaches a schema that accepts the recorded request shapes", () => {
    const { schema } = createFlow2Api({ apiKey: "f2a-key" }).v1beta.models
      .generateContent;
    expect(
      schema.safeParse({
        contents: [
          {
            role: "user",
            parts: [
              { text: "Make it snow." },
              { inlineData: { mimeType: "video/mp4", data: "AAAA" } },
            ],
          },
        ],
        generationConfig: {
          aspectRatio: "16:9",
          videoConfig: { durationSeconds: 3 },
          thinkingConfig: { thinkingLevel: "MINIMAL" },
        },
      }).success
    ).toBe(true);
    expect(schema.safeParse({ contents: [] }).success).toBe(false);
    expect(
      schema.safeParse({
        contents: [{ parts: [{ text: "x" }] }],
        generationConfig: { videoConfig: { durationSeconds: 16 } },
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        contents: [{ parts: [{ text: "x" }] }],
        generationConfig: { imageConfig: { aspectRatio: "7:3" } },
      }).success
    ).toBe(false);
  });
});

describe("isFlow2ApiErrorBody", () => {
  it("accepts the FastAPI and Gemini-style envelopes only", () => {
    expect(isFlow2ApiErrorBody({ detail: "Invalid API key" })).toBe(true);
    expect(
      isFlow2ApiErrorBody({
        detail: [{ type: "missing", loc: ["body"], msg: "Field required" }],
      })
    ).toBe(true);
    expect(
      isFlow2ApiErrorBody({
        error: { code: 400, message: "bad", status: "INVALID_ARGUMENT" },
      })
    ).toBe(true);
    expect(isFlow2ApiErrorBody({ detail: 42 })).toBe(false);
    expect(isFlow2ApiErrorBody({ error: "text only" })).toBe(false);
    expect(isFlow2ApiErrorBody({ error: { code: 400 } })).toBe(false);
    expect(isFlow2ApiErrorBody(MODELS)).toBe(false);
    expect(isFlow2ApiErrorBody([{ detail: "x" }])).toBe(false);
    expect(isFlow2ApiErrorBody(null)).toBe(false);
    expect(isFlow2ApiErrorBody("error")).toBe(false);
  });
});
