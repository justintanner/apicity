import { afterEach, describe, expect, it, vi } from "vitest";

import {
  BachBatchUploadCommitRequestSchema,
  BachError,
  BachVideoV2RequestObjectSchema,
  BachVideoV2RequestSchema,
  createBach,
  isBachErrorBody,
  type BachBatchUploadCommitRequest,
  type BachVideoV2Request,
} from "@apicity/bach";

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
    expect(isBachErrorBody({ code: 1000, message: "bad input" })).toBe(true);
    expect(isBachErrorBody(SUCCEEDED)).toBe(false);
    expect(isBachErrorBody({ code: 1200 })).toBe(false);
    expect(isBachErrorBody({ code: "1200", message: "x" })).toBe(false);
    expect(isBachErrorBody("x")).toBe(false);
    expect(isBachErrorBody(null)).toBe(false);
  });

  it("creates a video task via POST with Content-Type and Bearer auth", async () => {
    const created = {
      code: 200,
      message: "Success",
      data: {
        task_id: TASK_ID,
        status: "TASK_PENDING",
        created_at: 1778313600,
      },
      timestamp: 1778313600,
    };
    const body: BachVideoV2Request = {
      model_name: "Bach-1.0-Pro",
      input: {
        task: "i2v",
        prompt: "The cat slowly blinks.",
        duration: 5,
        resolution: "480p",
        image_url: "https://example.com/cat.jpg",
      },
    };
    const { requests, fetch } = capture(() => jsonResponse(created));
    const bach = createBach({ apiKey: "sk-bach-key", fetch });

    await expect(bach.api.vdr.video.v2(body)).resolves.toEqual(created);

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api-gen-na.bach.art/api/vdr/video/v2"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer sk-bach-key",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(requests[0].init.body))).toEqual(body);
  });

  it("rejects a 400 validation refusal without a data field", async () => {
    const body = {
      message: "input.resolution must be one of: 480p, 720p, 1080p, 4k.",
      code: 1000,
    };
    const { fetch } = capture(() => jsonResponse(body, 400));

    const error = await rejection(
      createBach({ apiKey: "sk-bach-key", fetch }).api.vdr.video.v2({
        input: { prompt: "A cat" },
      })
    );

    expect(error).toMatchObject({
      status: 400,
      code: 1000,
      body,
    });
  });

  it("attaches BachVideoV2RequestSchema with reachable .shape", () => {
    const bach = createBach({ apiKey: "sk-bach-key" });
    expect(bach.api.vdr.video.v2.schema).toBe(BachVideoV2RequestSchema);
    expect(Object.keys(BachVideoV2RequestSchema.shape)).toEqual([
      "model_name",
      "callback_url",
      "input",
    ]);
    expect(Object.keys(BachVideoV2RequestObjectSchema.shape)).toEqual([
      "model_name",
      "callback_url",
      "input",
    ]);
  });
});

describe("BachVideoV2RequestSchema", () => {
  const IMG = "https://example.com/image.jpg";
  const VID = "https://example.com/clip.mp4";
  const AUD = "https://example.com/audio.mp3";

  it("accepts valid t2v, i2v, r2v, and edit payloads", () => {
    const valid: unknown[] = [
      // Minimal default t2v
      { input: { prompt: "A quiet coastal road at dusk." } },
      // Full t2v across all models and decimal duration
      {
        model_name: "Bach-1.0-Pro-Film",
        callback_url: "https://example.com/webhook",
        input: {
          task: "t2v",
          prompt: "A quiet coastal road at dusk.",
          duration: 5.5,
          generate_audio: false,
          aspect_ratio: "21:9",
          resolution: "4k",
          seed: 42,
        },
      },
      // i2v with first frame only
      {
        model_name: "Bach-1.0-Pro",
        input: {
          task: "i2v",
          prompt: "The cat slowly blinks.",
          duration: 5,
          resolution: "480p",
          image_url: IMG,
        },
      },
      // i2v with end frame only
      {
        model_name: "Bach-1.0-Pro-Ads",
        input: {
          task: "i2v",
          prompt: "Camera settles on the bottle.",
          end_image_url: IMG,
        },
      },
      // i2v with both frames
      {
        input: {
          task: "i2v",
          prompt: "Transition smoothly.",
          duration: 16,
          image_url: IMG,
          end_image_url: IMG,
        },
      },
      // r2v with images + audio, 4 s minimum
      {
        input: {
          task: "r2v",
          prompt: "Animate @Image1 to @Audio1.",
          duration: 4,
          reference_inputs: [
            { type: "image", url: IMG },
            { type: "audio", url: AUD, start_time: 0 },
          ],
        },
      },
      // r2v at > 16 s with up to 16 images + 2 audio = 18 items
      {
        input: {
          task: "r2v",
          prompt: "Montage of @Image1.",
          duration: 20,
          reference_inputs: [
            ...Array.from({ length: 16 }, () => ({
              type: "image" as const,
              url: IMG,
            })),
            { type: "audio", url: AUD },
            { type: "audio", url: AUD },
          ],
        },
      },
      // r2v with task_mode edit and exactly one video + images/audio
      {
        input: {
          task: "r2v",
          task_mode: "edit",
          prompt: "Replace the sky in @Video1 with a sunset.",
          reference_inputs: [
            { type: "video", url: VID },
            { type: "image", url: IMG },
            { type: "audio", url: AUD, start_time: 1.5 },
          ],
        },
      },
    ];

    for (const payload of valid) {
      expect(
        BachVideoV2RequestSchema.safeParse(payload).success,
        JSON.stringify(payload)
      ).toBe(true);
    }
  });

  it("rejects invalid field values and cross-field combinations", () => {
    const invalid: Array<[string, unknown]> = [
      ["blank prompt", { input: { prompt: "   " } }],
      ["prompt over 6500 chars", { input: { prompt: "a".repeat(6501) } }],
      [
        "unknown model_name",
        { model_name: "Bach-2.0", input: { prompt: "A cat" } },
      ],
      [
        "non-http callback_url",
        { callback_url: "ftp://example.com/hook", input: { prompt: "A cat" } },
      ],
      [
        "callback_url over 500 chars",
        {
          callback_url: `https://example.com/${"a".repeat(490)}`,
          input: { prompt: "A cat" },
        },
      ],
      [
        "undocumented resolution",
        { input: { prompt: "A cat", resolution: "720p" } },
      ],
      ["seed below 1", { input: { prompt: "A cat", seed: 0 } }],
      ["seed above 100000", { input: { prompt: "A cat", seed: 100001 } }],
      ["non-integer seed", { input: { prompt: "A cat", seed: 1.5 } }],
      ["t2v duration below 5", { input: { prompt: "A cat", duration: 4 } }],
      ["t2v duration above 16", { input: { prompt: "A cat", duration: 17 } }],
      [
        "t2v with image_url",
        { input: { task: "t2v", prompt: "A cat", image_url: IMG } },
      ],
      [
        "t2v with reference_inputs",
        {
          input: {
            task: "t2v",
            prompt: "A cat",
            reference_inputs: [{ type: "image", url: IMG }],
          },
        },
      ],
      [
        "t2v with task_mode edit",
        { input: { task: "t2v", task_mode: "edit", prompt: "A cat" } },
      ],
      [
        "i2v missing image_url and end_image_url",
        { input: { task: "i2v", prompt: "A cat" } },
      ],
      [
        "i2v duration below 5",
        {
          input: { task: "i2v", prompt: "A cat", duration: 4, image_url: IMG },
        },
      ],
      [
        "i2v duration above 16",
        {
          input: {
            task: "i2v",
            prompt: "A cat",
            duration: 16.5,
            image_url: IMG,
          },
        },
      ],
      [
        "i2v with reference_inputs",
        {
          input: {
            task: "i2v",
            prompt: "A cat",
            image_url: IMG,
            reference_inputs: [{ type: "image", url: IMG }],
          },
        },
      ],
      [
        "i2v with task_mode edit",
        {
          input: {
            task: "i2v",
            task_mode: "edit",
            prompt: "A cat",
            image_url: IMG,
          },
        },
      ],
      [
        "r2v missing reference_inputs",
        { input: { task: "r2v", prompt: "Hi" } },
      ],
      [
        "r2v empty reference_inputs",
        { input: { task: "r2v", prompt: "Hi", reference_inputs: [] } },
      ],
      [
        "r2v audio-only reference_inputs",
        {
          input: {
            task: "r2v",
            prompt: "Hi",
            reference_inputs: [{ type: "audio", url: AUD }],
          },
        },
      ],
      [
        "r2v with image_url",
        {
          input: {
            task: "r2v",
            prompt: "Hi",
            image_url: IMG,
            reference_inputs: [{ type: "image", url: IMG }],
          },
        },
      ],
      [
        "r2v duration below 4",
        {
          input: {
            task: "r2v",
            prompt: "Hi",
            duration: 3.9,
            reference_inputs: [{ type: "image", url: IMG }],
          },
        },
      ],
      [
        "r2v duration above 30",
        {
          input: {
            task: "r2v",
            prompt: "Hi",
            duration: 30.1,
            reference_inputs: [{ type: "image", url: IMG }],
          },
        },
      ],
      [
        "r2v > 9 images at duration <= 16",
        {
          input: {
            task: "r2v",
            prompt: "Hi",
            duration: 16,
            reference_inputs: Array.from({ length: 10 }, () => ({
              type: "image",
              url: IMG,
            })),
          },
        },
      ],
      [
        "r2v > 12 total items at duration <= 16",
        {
          input: {
            task: "r2v",
            prompt: "Hi",
            duration: 16,
            reference_inputs: [
              ...Array.from({ length: 9 }, () => ({ type: "image", url: IMG })),
              { type: "video", url: VID },
              { type: "video", url: VID },
              { type: "audio", url: AUD },
              { type: "audio", url: AUD },
            ],
          },
        },
      ],
      [
        "r2v > 16 images at duration > 16",
        {
          input: {
            task: "r2v",
            prompt: "Hi",
            duration: 20,
            reference_inputs: Array.from({ length: 17 }, () => ({
              type: "image",
              url: IMG,
            })),
          },
        },
      ],
      [
        "r2v > 18 total items at duration > 16",
        {
          input: {
            task: "r2v",
            prompt: "Hi",
            duration: 20,
            reference_inputs: [
              ...Array.from({ length: 16 }, () => ({
                type: "image",
                url: IMG,
              })),
              { type: "video", url: VID },
              { type: "audio", url: AUD },
              { type: "audio", url: AUD },
            ],
          },
        },
      ],
      [
        "r2v > 3 videos",
        {
          input: {
            task: "r2v",
            prompt: "Hi",
            reference_inputs: Array.from({ length: 4 }, () => ({
              type: "video",
              url: VID,
            })),
          },
        },
      ],
      [
        "r2v > 3 audios",
        {
          input: {
            task: "r2v",
            prompt: "Hi",
            reference_inputs: [
              { type: "image", url: IMG },
              ...Array.from({ length: 4 }, () => ({ type: "audio", url: AUD })),
            ],
          },
        },
      ],
      [
        "negative reference start_time",
        {
          input: {
            task: "r2v",
            prompt: "Hi",
            reference_inputs: [{ type: "video", url: VID, start_time: -0.5 }],
          },
        },
      ],
      [
        "edit mode with 0 videos",
        {
          input: {
            task: "r2v",
            task_mode: "edit",
            prompt: "Hi",
            reference_inputs: [{ type: "image", url: IMG }],
          },
        },
      ],
      [
        "edit mode with 2 videos",
        {
          input: {
            task: "r2v",
            task_mode: "edit",
            prompt: "Hi",
            reference_inputs: [
              { type: "video", url: VID },
              { type: "video", url: VID },
            ],
          },
        },
      ],
      [
        "edit mode ignores duration > 16 for image limit",
        {
          input: {
            task: "r2v",
            task_mode: "edit",
            prompt: "Hi",
            duration: 25,
            reference_inputs: [
              { type: "video", url: VID },
              ...Array.from({ length: 10 }, () => ({
                type: "image",
                url: IMG,
              })),
            ],
          },
        },
      ],
    ];

    for (const [label, payload] of invalid) {
      expect(BachVideoV2RequestSchema.safeParse(payload).success, label).toBe(
        false
      );
    }
  });
});

describe("bach batch upload", () => {
  const JPG = "https://example.com/a.jpg";
  // Recorded 2026-12-29: a success has no `message` beside `code`.
  const COMMITTED = {
    code: 200,
    data: {
      batch_id: "x1y2z3a4b5c6",
      total_count: 1,
      message:
        "Batch upload task submitted. please use batch id to query upload progress.",
      status: "TASK_PENDING",
    },
    timestamp: 1798522629,
  };

  async function send(req: BachBatchUploadCommitRequest) {
    const { requests, fetch } = capture(() => jsonResponse(COMMITTED));
    const bach = createBach({ apiKey: "sk-bach-key", fetch });
    await expect(bach.api.vdr.batchUpload.commit(req)).resolves.toEqual(
      COMMITTED
    );
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api-gen-na.bach.art/api/vdr/batch-upload/commit"
    );
    expect(requests[0].init.method).toBe("POST");
    return requests[0].init;
  }

  async function sendForm(req: BachBatchUploadCommitRequest) {
    const init = await send(req);
    // No Content-Type: fetch adds it with the boundary.
    expect(init.headers).toEqual({ Authorization: "Bearer sk-bach-key" });
    expect(init.body).toBeInstanceOf(FormData);
    return init.body as FormData;
  }

  it("sends Base64 assets as the documented JSON body", async () => {
    const body: BachBatchUploadCommitRequest = {
      upload_type: "base64",
      batch_id: "my-batch",
      images: [
        { image_data: "aGk=", image_name: "logo.png", format: "png" },
        { image_data: "data:image/jpeg;base64,aGk=" },
      ],
    };
    const init = await send(body);

    expect(init.headers).toEqual({
      Authorization: "Bearer sk-bach-key",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init.body))).toEqual(body);
  });

  it("sends files, names, items and the batch id as one form", async () => {
    const items = {
      upload_type: "url" as const,
      images: [{ image_data: JPG, image_name: "c.jpg" }],
    };
    const form = await sendForm({
      files: [
        new File(["one"], "a.png", { type: "image/png" }),
        new Blob(["three"], { type: "audio/mpeg" }),
      ],
      items,
      image_names: ["first.png", "second.mp3"],
      batch_id: "my-batch",
    });

    expect([...form.keys()]).toEqual([
      "files",
      "files",
      "items",
      "image_names",
      "image_names",
      "batch_id",
    ]);
    const files = form.getAll("files") as File[];
    expect(files.map((file) => [file.name, file.type])).toEqual([
      ["a.png", "image/png"],
      ["blob", "audio/mpeg"],
    ]);
    expect(await Promise.all(files.map((file) => file.text()))).toEqual([
      "one",
      "three",
    ]);
    expect(JSON.parse(String(form.get("items")))).toEqual(items);
    expect(form.getAll("image_names")).toEqual(["first.png", "second.mp3"]);
    expect(form.get("batch_id")).toBe("my-batch");
  });

  it("sends an asset list alone as a form when it is given as items", async () => {
    const items = {
      upload_type: "url" as const,
      images: [{ image_data: JPG }],
    };
    const form = await sendForm({ items });

    expect([...form.keys()]).toEqual(["items"]);
    expect(JSON.parse(String(form.get("items")))).toEqual(items);
  });

  it("queries a batch by its encoded id and passes on an unfinished answer", async () => {
    // Recorded 2026-12-29: `results` is absent until the batch is finished.
    const processing = {
      code: 200,
      data: {
        batch_id: "x1y2z3a4b5c6",
        total_count: 40,
        processed_count: 4,
        success_count: 4,
        failed_count: 0,
        pending_count: 36,
        status: "TASK_PROCESSING",
      },
      timestamp: 1798528600,
    };
    const { requests, fetch } = capture(() => jsonResponse(processing));
    const bach = createBach({ apiKey: "sk-bach-key", fetch });

    const upload = await bach.api.vdr.batchUpload.status("a/b c?d");

    expect(upload).toEqual(processing);
    expect(upload.data.results).toBeUndefined();
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api-gen-na.bach.art/api/vdr/batch-upload/status/a%2Fb%20c%3Fd"
    );
    expect(requests[0].init.method).toBe("GET");
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer sk-bach-key",
    });
    expect(requests[0].init.body).toBeUndefined();
  });

  it("reports a timeout as 408 and a caller abort as 499 for a form", async () => {
    const req = { files: [new File(["x"], "a.png")] };
    const timedOut = await rejection(
      createBach({
        apiKey: "sk-bach-key",
        timeout: 1,
        fetch: hangingFetch,
      }).api.vdr.batchUpload.commit(req)
    );
    expect(timedOut.status).toBe(408);

    const caller = new AbortController();
    const pending = rejection(
      createBach({
        apiKey: "sk-bach-key",
        fetch: hangingFetch,
      }).api.vdr.batchUpload.commit(req, caller.signal)
    );
    caller.abort();
    expect((await pending).status).toBe(499);
  });

  it("does not type a request that mixes the two forms", () => {
    // @ts-expect-error `files` would drop the list, which belongs in `items`.
    const mixed: BachBatchUploadCommitRequest = {
      upload_type: "url",
      images: [{ image_data: JPG }],
      files: [new Blob(["x"], { type: "image/png" })],
    };
    expect(BachBatchUploadCommitRequestSchema.safeParse(mixed).success).toBe(
      false
    );
  });

  const urls = (count: number, extension: string) => ({
    upload_type: "url",
    images: Array.from({ length: count }, (_, i) => ({
      image_data: `https://example.com/${i}.${extension}`,
    })),
  });
  const files = (count: number, type: string) =>
    Array.from({ length: count }, () => new Blob(["x"], { type }));

  it("accepts the documented requests up to each count limit", () => {
    const valid: Array<[string, unknown]> = [
      ["query string", { ...urls(1, "jpg?size=2") }],
      ["upper-case extension", urls(1, "JPG")],
      ["300 images", urls(300, "webp")],
      ["10 videos", urls(10, "mov")],
      ["50 audio files", urls(50, "wav")],
      [
        "base64 with format",
        {
          upload_type: "base64",
          images: [{ image_data: "aGk=", format: "mp4" }],
        },
      ],
      [
        "base64 data URL",
        {
          upload_type: "base64",
          images: [{ image_data: "data:audio/mpeg;base64,aGk=" }],
        },
      ],
      ["files", { files: files(2, "image/png"), image_names: ["a", "b"] }],
      ["items", { items: urls(1, "png"), batch_id: "mine" }],
      ["mixed", { files: files(200, "image/png"), items: urls(100, "png") }],
    ];
    for (const [label, payload] of valid) {
      const result = BachBatchUploadCommitRequestSchema.safeParse(payload);
      expect(result.success, label).toBe(true);
    }
  });

  it("rejects what Bach refuses without looking inside a file", () => {
    const invalid: Array<[string, unknown, string]> = [
      ["no assets", { upload_type: "url", images: [] }, "images"],
      [
        "empty image_data",
        { upload_type: "url", images: [{ image_data: "" }] },
        "images.0.image_data",
      ],
      [
        "url without an extension",
        { upload_type: "url", images: [{ image_data: "https://e.com/a" }] },
        "images.0.image_data",
      ],
      ["unsupported extension", urls(1, "svg"), "images.0.image_data"],
      [
        "extension in the query only",
        {
          upload_type: "url",
          images: [{ image_data: "https://example.com/a?name=b.jpg" }],
        },
        "images.0.image_data",
      ],
      [
        "ftp url",
        { upload_type: "url", images: [{ image_data: "ftp://e.com/a.jpg" }] },
        "images.0.image_data",
      ],
      [
        "base64 without a format",
        {
          upload_type: "base64",
          images: [{ image_data: "aGk=", image_name: "a.png" }],
        },
        "images.0.format",
      ],
      ["301 images", urls(301, "jpg"), "images"],
      ["11 videos", urls(11, "mp4"), "images"],
      ["51 audio files", urls(51, "mp3"), "images"],
      [
        "too few names",
        { files: files(2, "image/png"), image_names: ["a"] },
        "image_names",
      ],
      [
        "names without files",
        { items: urls(1, "png"), image_names: ["a"] },
        "image_names",
      ],
      [
        "files and items over a limit together",
        { files: files(200, "image/png"), items: urls(101, "png") },
        "files",
      ],
      [
        "a bad URL inside items",
        { files: files(1, "image/png"), items: urls(1, "svg") },
        "items.images.0.image_data",
      ],
    ];
    for (const [label, payload, path] of invalid) {
      const result = BachBatchUploadCommitRequestSchema.safeParse(payload);
      expect(
        result.error?.issues.map((issue) => issue.path.join(".")),
        label
      ).toEqual([path]);
    }
  });

  it("rejects a form without files and items, and an unknown upload_type", () => {
    for (const payload of [
      {},
      { files: [] },
      { batch_id: "mine" },
      { upload_type: "zip", images: [{ image_data: JPG }] },
    ]) {
      expect(
        BachBatchUploadCommitRequestSchema.safeParse(payload).success,
        JSON.stringify(payload)
      ).toBe(false);
    }
  });

  it("attaches the request schema", () => {
    expect(createBach().api.vdr.batchUpload.commit.schema).toBe(
      BachBatchUploadCommitRequestSchema
    );
  });
});
