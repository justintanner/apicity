import { afterEach, describe, expect, it, vi } from "vitest";

import { AgnesError, createAgnes, isAgnesErrorBody } from "@apicity/agnes";
import {
  AgnesAgnesapiRequestSchema,
  AgnesV1VideosRequestSchema,
  AgnesVideoModelSchema,
} from "@apicity/agnes/zod";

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

// The documented completed-task sample, as a query answers it.
const COMPLETED = {
  id: "task_YOUR_TASK_ID",
  object: "video",
  status: "completed",
  progress: 100,
  seconds: "5",
  size: "1080P",
  url: "https://example.com/generated/video.mp4",
  error: null,
};

const REQUEST = {
  video_id: "video_YOUR_VIDEO_ID",
  model_name: "agnes-video-3.0-preview",
} as const;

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

describe("agnes provider", () => {
  it("queries a video task with the key as a Bearer token", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const agnes = createAgnes({ apiKey: "agnes-key", fetch });

    await expect(agnes.agnesapi(REQUEST)).resolves.toEqual(COMPLETED);

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://apihub.agnes-ai.com/agnesapi?video_id=video_YOUR_VIDEO_ID&model_name=agnes-video-3.0-preview"
    );
    expect(requests[0].init.method).toBe("GET");
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer agnes-key",
    });
    expect(requests[0].init.body).toBeUndefined();
  });

  it("strips trailing slashes from baseURL and encodes the query", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const agnes = createAgnes({
      apiKey: "agnes-key",
      baseURL: "https://agnes.test//",
      fetch,
    });

    await agnes.agnesapi({
      video_id: "a/b c&d",
      model_name: "agnes-video-2.5",
    });

    expect(requests[0].url).toBe(
      "https://agnes.test/agnesapi?video_id=a%2Fb+c%26d&model_name=agnes-video-2.5"
    );
  });

  it("trims a long run of trailing slashes from baseURL", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const agnes = createAgnes({
      apiKey: "agnes-key",
      baseURL: `https://agnes.test${"/".repeat(50_000)}`,
      fetch,
    });

    await agnes.agnesapi(REQUEST);

    expect(requests[0].url).toBe(
      "https://agnes.test/agnesapi?video_id=video_YOUR_VIDEO_ID&model_name=agnes-video-3.0-preview"
    );
  });

  it("reads AGNES_AI_API_KEY when no apiKey is passed", async () => {
    vi.stubEnv("AGNES_AI_API_KEY", "env-key");
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));

    await createAgnes({ fetch }).agnesapi(REQUEST);

    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer env-key",
    });
  });

  it("rejects without a key before sending anything", async () => {
    vi.stubEnv("AGNES_AI_API_KEY", "");
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));

    const error = await createAgnes({ fetch })
      .agnesapi(REQUEST)
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AgnesError);
    expect(error).toMatchObject({
      name: "AgnesError",
      message:
        "Agnes API key is required. Pass apiKey or set AGNES_AI_API_KEY.",
      status: 401,
    });
    expect(requests).toHaveLength(0);
  });

  it("rejects a numeric-code envelope with its status, code and message", async () => {
    const body = {
      error: { code: 404, message: "task not found (request id: 1)" },
    };
    const { fetch } = capture(() => jsonResponse(body, 404));

    const error = await createAgnes({ apiKey: "agnes-key", fetch })
      .agnesapi(REQUEST)
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AgnesError);
    expect(error).toMatchObject({
      name: "AgnesError",
      message: "Agnes API error 404: task not found (request id: 1)",
      status: 404,
      code: 404,
      type: undefined,
      body,
    });
  });

  it("drops an empty string code and keeps the envelope type", async () => {
    const body = {
      error: {
        code: "",
        message: "Invalid token (request id: 2)",
        type: "AgnesAI_error",
      },
    };
    const { fetch } = capture(() => jsonResponse(body, 401));

    const error = (await createAgnes({ apiKey: "agnes-key", fetch })
      .agnesapi(REQUEST)
      .catch((caught: unknown) => caught)) as AgnesError;

    expect(error).toMatchObject({
      message: "Agnes API error 401: Invalid token (request id: 2)",
      status: 401,
      type: "AgnesAI_error",
    });
    expect(error.code).toBeUndefined();
  });

  it("redacts the key from an error body that echoes it", async () => {
    const { fetch } = capture(() =>
      jsonResponse({ error: { code: "", message: "bad token agnes-key" } }, 401)
    );

    const error = (await createAgnes({ apiKey: "agnes-key", fetch })
      .agnesapi(REQUEST)
      .catch((caught: unknown) => caught)) as AgnesError;

    expect(error.message).toBe("Agnes API error 401: bad token [REDACTED]");
    expect(JSON.stringify(error.body)).not.toContain("agnes-key");
  });

  it("rejects a non-JSON error with its status and a bounded message", async () => {
    const page = `<html>${"x".repeat(500)}</html>`;
    const { fetch } = capture(() => new Response(page, { status: 502 }));

    const error = (await createAgnes({ apiKey: "agnes-key", fetch })
      .agnesapi(REQUEST)
      .catch((caught: unknown) => caught)) as AgnesError;

    expect(error).toMatchObject({
      name: "AgnesError",
      status: 502,
      body: page,
    });
    expect(error.code).toBeUndefined();
    expect(error.message).toBe(`Agnes API error 502: ${page.slice(0, 200)}`);
  });

  it("rejects a successful answer that is not a JSON object", async () => {
    const { fetch } = capture(() => new Response("ok", { status: 200 }));

    await expect(
      createAgnes({ apiKey: "agnes-key", fetch }).agnesapi(REQUEST)
    ).rejects.toMatchObject({
      message: "Agnes API returned invalid JSON",
      status: 200,
      body: "ok",
    });
  });

  it("reports a timeout as 408, a caller abort as 499 and no response as 500", async () => {
    await expect(
      createAgnes({
        apiKey: "agnes-key",
        timeout: 1,
        fetch: hangingFetch,
      }).agnesapi(REQUEST)
    ).rejects.toMatchObject({ status: 408 });

    const caller = new AbortController();
    const pending = createAgnes({
      apiKey: "agnes-key",
      fetch: hangingFetch,
    }).agnesapi(REQUEST, caller.signal);
    caller.abort();
    await expect(pending).rejects.toMatchObject({ status: 499 });

    await expect(
      createAgnes({
        apiKey: "agnes-key",
        fetch: async () => {
          throw new TypeError("fetch failed for agnes-key");
        },
      }).agnesapi(REQUEST)
    ).rejects.toMatchObject({
      message: "Agnes request failed: fetch failed for [REDACTED]",
      status: 500,
    });
  });

  it("recognises the error envelope", () => {
    expect(isAgnesErrorBody({ error: { code: 404, message: "x" } })).toBe(true);
    expect(isAgnesErrorBody({ error: { code: "" } })).toBe(false);
    expect(isAgnesErrorBody({ message: "x" })).toBe(false);
    expect(isAgnesErrorBody("x")).toBe(false);
  });

  it("attaches the request schema to the query", () => {
    const agnes = createAgnes({ apiKey: "agnes-key" });
    expect(agnes.agnesapi.schema).toBe(AgnesAgnesapiRequestSchema);
    expect(AgnesAgnesapiRequestSchema.safeParse(REQUEST).success).toBe(true);
    expect(
      AgnesAgnesapiRequestSchema.safeParse({ ...REQUEST, video_id: "" }).success
    ).toBe(false);
    expect(
      AgnesAgnesapiRequestSchema.safeParse({ video_id: "video_1" }).success
    ).toBe(false);
  });

  it("creates a video task with a JSON body and a Bearer key", async () => {
    const created = {
      id: "task_1",
      video_id: "task_1",
      task_id: "task_1",
      object: "video",
      model: "agnes-video-3.0-preview",
      status: "queued",
      progress: 0,
      seconds: "5",
      size: "1080P",
    };
    const { requests, fetch } = capture(() => jsonResponse(created));
    const agnes = createAgnes({ apiKey: "agnes-key", fetch });
    const payload = {
      model: "agnes-video-3.0-preview",
      prompt: "A cat",
      mode: "text",
      seconds: "5",
      size: "1080P",
      aspect_ratio: "16:9",
    } as const;

    await expect(agnes.v1.videos(payload)).resolves.toEqual(created);

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe("https://apihub.agnes-ai.com/v1/videos");
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer agnes-key",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(requests[0].init.body))).toEqual(payload);
  });

  it("rejects a create error with the envelope status and message", async () => {
    const body = {
      error: {
        code: "",
        message: "insufficient balance",
        type: "AgnesAI_error",
      },
    };
    const { fetch } = capture(() => jsonResponse(body, 402));

    await expect(
      createAgnes({ apiKey: "agnes-key", fetch }).v1.videos({
        model: "agnes-video-3.0-preview",
        prompt: "A cat",
        mode: "text",
      })
    ).rejects.toMatchObject({
      name: "AgnesError",
      message: "Agnes API error 402: insufficient balance",
      status: 402,
      type: "AgnesAI_error",
      body,
    });
  });

  it("reads the flat gateway envelope of a full video queue", async () => {
    // Answered to a create on 2026-12-12 (request id shortened).
    const body = {
      code: "video_queue_full",
      message:
        "video queue is full, please retry later (request id: 2026121204)",
      data: null,
    };
    const { fetch } = capture(() => jsonResponse(body, 503));

    await expect(
      createAgnes({ apiKey: "agnes-key", fetch }).v1.videos({
        model: "agnes-video-2.5-flash",
        prompt: "A cat",
        mode: "text",
      })
    ).rejects.toMatchObject({
      name: "AgnesError",
      message:
        "Agnes API error 503: video queue is full, please retry later (request id: 2026121204)",
      status: 503,
      code: "video_queue_full",
      type: undefined,
      body,
    });
  });

  it("attaches the create schema and bounds its fields", () => {
    const agnes = createAgnes({ apiKey: "agnes-key" });
    expect(agnes.v1.videos.schema).toBe(AgnesV1VideosRequestSchema);
    const ok = {
      model: "agnes-video-3.0-preview",
      prompt: "A cat",
      mode: "text",
      seconds: "5",
      size: "1080P",
      aspect_ratio: "16:9",
      seed: 7,
      n: 1,
    };
    expect(AgnesV1VideosRequestSchema.safeParse(ok).success).toBe(true);
    for (const bad of [
      { ...ok, mode: "keyframe" },
      { ...ok, seconds: 5 },
      { ...ok, seconds: "5.5" },
      { ...ok, seconds: "0" },
      { ...ok, size: "720P" },
      { ...ok, aspect_ratio: "wide" },
      { ...ok, seed: 1.5 },
      { ...ok, n: 2 },
      { ...ok, prompt: "" },
      { ...ok, model: "agnes-3.0-flash" },
    ]) {
      expect(
        AgnesV1VideosRequestSchema.safeParse(bad).success,
        JSON.stringify(bad)
      ).toBe(false);
    }
  });

  it("keeps video model ids open to versioned Agnes video aliases only", () => {
    for (const id of [
      "agnes-video-3.0-preview",
      "agnes-video-2.5",
      "agnes-video-2.5-flash",
      "agnes-video-3.0",
      "agnes-video-3.1-flash",
    ]) {
      expect(AgnesVideoModelSchema.safeParse(id).success, id).toBe(true);
    }
    for (const id of [
      "agnes-3.0-flash",
      "agnes-image-2.5-flash",
      "agnes-video",
      "agnes-video-3.0-Preview",
      "video-3.0-preview",
    ]) {
      expect(AgnesVideoModelSchema.safeParse(id).success, id).toBe(false);
    }
  });
});
