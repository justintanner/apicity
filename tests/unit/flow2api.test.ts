import { afterEach, describe, expect, it, vi } from "vitest";

import {
  Flow2ApiError,
  createFlow2Api,
  isFlow2ApiErrorBody,
} from "@apicity/flow2api";
import type { Flow2ApiGenerationConfig } from "@apicity/flow2api";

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

  it("reads the base model aliases as a child of v1.models", async () => {
    const ALIASES = {
      object: "list",
      data: [
        {
          id: "omni-1.2-flash",
          object: "model",
          owned_by: "flow2api",
          description: "Omni 1.2 Flash - supports durationSeconds (3-15)",
          is_alias: true,
        },
      ],
    };
    const { requests, fetch } = capture(() => jsonResponse(ALIASES));
    const flow2api = createFlow2Api({ apiKey: "f2a-key", fetch });

    expect(typeof flow2api.v1.models).toBe("function");
    await expect(flow2api.v1.models.aliases()).resolves.toEqual(ALIASES);
    expect(requests[0].url).toBe("http://localhost:8000/v1/models/aliases");
    expect(requests[0].init.method).toBe("GET");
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

describe("flow2api v1beta.models", () => {
  const CATALOG = {
    models: [
      {
        name: "models/nano-banana-3",
        displayName: "nano-banana-3",
        description: "Nano Banana 3",
        version: "flow2api",
        inputTokenLimit: 0,
        outputTokenLimit: 0,
        supportedGenerationMethods: [
          "generateContent",
          "streamGenerateContent",
        ],
      },
    ],
  };

  it("reads the Gemini-shaped catalog with a GET", async () => {
    const { requests, fetch } = capture(() => jsonResponse(CATALOG));
    const flow2api = createFlow2Api({ apiKey: "f2a-key", fetch });

    await expect(flow2api.v1beta.models()).resolves.toEqual(CATALOG);
    expect(requests[0].url).toBe("http://localhost:8000/v1beta/models");
    expect(requests[0].init.method).toBe("GET");
    expect(requests[0].init.body).toBeUndefined();
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer f2a-key",
      "Accept-Language": "en",
    });
  });

  it("retrieves one model by its encoded id", async () => {
    const [model] = CATALOG.models;
    const { requests, fetch } = capture(() => jsonResponse(model));
    const flow2api = createFlow2Api({ apiKey: "f2a-key", fetch });

    await expect(flow2api.v1beta.models.retrieve("a/b c")).resolves.toEqual(
      model
    );
    expect(requests[0].url).toBe(
      "http://localhost:8000/v1beta/models/a%2Fb%20c"
    );
    expect(requests[0].init.method).toBe("GET");
    expect(requests[0].init.body).toBeUndefined();
  });

  it("keeps generateContent and streamGenerateContent as children", () => {
    const { models } = createFlow2Api({ apiKey: "f2a-key" }).v1beta;
    expect(typeof models).toBe("function");
    expect(typeof models.generateContent).toBe("function");
    expect(typeof models.streamGenerateContent).toBe("function");
    expect(models.generateContent.schema).toBeDefined();
    expect(models.streamGenerateContent.schema).toBe(
      models.generateContent.schema
    );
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

// An event stream that yields each piece as its own network chunk.
function eventStream(pieces: string[]): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const piece of pieces) controller.enqueue(encoder.encode(piece));
      controller.close();
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8" },
  });
}

const event = (body: unknown) => `data: ${JSON.stringify(body)}\n\n`;

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const items: T[] = [];
  for await (const item of iterable) items.push(item);
  return items;
}

describe("flow2api v1beta.models.streamGenerateContent", () => {
  const progress = (text: string) => ({
    candidates: [{ index: 0, content: { role: "model", parts: [{ text }] } }],
    modelVersion: "gemini-3.1-flash-image-thinking-medium-landscape",
  });
  const IMAGE = {
    candidates: [
      {
        index: 0,
        content: {
          role: "model",
          parts: [{ inlineData: { mimeType: "image/jpeg", data: "/9j/" } }],
        },
        finishReason: "STOP",
      },
    ],
    modelVersion: "gemini-3.1-flash-image-thinking-medium-landscape",
  };

  it("posts to the stream verb and yields each event in order", async () => {
    const { requests, fetch } = capture(() =>
      eventStream([event(progress("started\n")), event(IMAGE)])
    );
    const flow2api = createFlow2Api({ apiKey: "f2a-key", fetch });
    const req = { contents: [{ parts: [{ text: "a lake" }] }] };

    const chunks = await collect(
      await flow2api.v1beta.models.streamGenerateContent("a/b", req)
    );

    expect(requests[0].url).toBe(
      "http://localhost:8000/v1beta/models/a%2Fb:streamGenerateContent"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer f2a-key",
      "Accept-Language": "en",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(requests[0].init.body))).toEqual(req);
    expect(chunks).toEqual([progress("started\n"), IMAGE]);
  });

  it("reassembles an event split across network chunks", async () => {
    const whole = event(IMAGE);
    const { fetch } = capture(() =>
      eventStream([whole.slice(0, 40), whole.slice(40, 90), whole.slice(90)])
    );
    const chunks = await collect(
      await createFlow2Api({
        apiKey: "f2a-key",
        fetch,
      }).v1beta.models.streamGenerateContent("nano-banana-3", {
        contents: [{ parts: [{ text: "x" }] }],
      })
    );
    expect(chunks).toEqual([IMAGE]);
  });

  it("skips non-JSON lines such as [DONE]", async () => {
    const { fetch } = capture(() =>
      eventStream([event(IMAGE), "data: [DONE]\n\n"])
    );
    const chunks = await collect(
      await createFlow2Api({
        apiKey: "f2a-key",
        fetch,
      }).v1beta.models.streamGenerateContent("nano-banana-3", {
        contents: [{ parts: [{ text: "x" }] }],
      })
    );
    expect(chunks).toEqual([IMAGE]);
  });

  it("rejects the iteration on a mid-stream Gemini error event", async () => {
    const failed = {
      error: {
        code: 503,
        message: "No available token",
        status: "UNAVAILABLE",
      },
    };
    const { fetch } = capture(() =>
      eventStream([event(progress("started\n")), event(failed)])
    );
    const stream = await createFlow2Api({
      apiKey: "f2a-key",
      fetch,
    }).v1beta.models.streamGenerateContent("nano-banana-3", {
      contents: [{ parts: [{ text: "x" }] }],
    });
    const seen: unknown[] = [];
    const error = await rejection(
      (async () => {
        for await (const chunk of stream) seen.push(chunk);
      })()
    );

    expect(seen).toEqual([progress("started\n")]);
    expect(error).toBeInstanceOf(Flow2ApiError);
    expect(error).toMatchObject({
      status: 503,
      body: failed,
      message: "Flow2API error 503: No available token",
    });
  });

  it("rejects the call itself on a JSON error before the stream", async () => {
    const body = {
      error: {
        code: 400,
        message: "Prompt cannot be empty",
        status: "INVALID_ARGUMENT",
      },
    };
    const { fetch } = capture(() => jsonResponse(body, 400));
    const error = await rejection(
      createFlow2Api({
        apiKey: "f2a-key",
        fetch,
      }).v1beta.models.streamGenerateContent("nano-banana-3", {
        contents: [{ parts: [{ text: "" }] }],
      })
    );
    expect(error).toBeInstanceOf(Flow2ApiError);
    expect(error).toMatchObject({
      status: 400,
      body,
      message: "Flow2API error 400: Prompt cannot be empty",
    });
  });

  it("reports a caller abort mid-stream as 499", async () => {
    const controller = new AbortController();
    const encoder = new TextEncoder();
    const fetch: typeof globalThis.fetch = async (_url, init) => {
      const body = new ReadableStream<Uint8Array>({
        start(stream) {
          stream.enqueue(encoder.encode(event(progress("started\n"))));
          init?.signal?.addEventListener(
            "abort",
            () => stream.error(new Error("aborted")),
            { once: true }
          );
        },
      });
      return new Response(body, {
        headers: { "Content-Type": "text/event-stream" },
      });
    };
    const stream = await createFlow2Api({
      apiKey: "f2a-key",
      fetch,
    }).v1beta.models.streamGenerateContent(
      "nano-banana-3",
      { contents: [{ parts: [{ text: "x" }] }] },
      controller.signal
    );
    const error = await rejection(
      (async () => {
        for await (const chunk of stream) {
          expect(chunk).toEqual(progress("started\n"));
          controller.abort();
        }
      })()
    );
    expect(error).toBeInstanceOf(Flow2ApiError);
    expect(error).toMatchObject({ status: 499 });
  });

  it("times a silent stream out with 408", async () => {
    vi.useFakeTimers();
    const fetch: typeof globalThis.fetch = async (_url, init) => {
      const body = new ReadableStream<Uint8Array>({
        start(stream) {
          init?.signal?.addEventListener(
            "abort",
            () => stream.error(new Error("aborted")),
            { once: true }
          );
        },
      });
      return new Response(body, {
        headers: { "Content-Type": "text/event-stream" },
      });
    };
    const stream = await createFlow2Api({
      apiKey: "f2a-key",
      fetch,
      timeout: 1000,
    }).v1beta.models.streamGenerateContent("nano-banana-3", {
      contents: [{ parts: [{ text: "x" }] }],
    });
    const pending = rejection(collect(stream));
    await vi.advanceTimersByTimeAsync(1000);
    const error = await pending;
    expect(error).toBeInstanceOf(Flow2ApiError);
    expect(error).toMatchObject({ status: 408 });
  });

  it("shares the generateContent request schema", () => {
    const { models } = createFlow2Api({ apiKey: "f2a-key" }).v1beta;
    expect(models.streamGenerateContent.schema).toBe(
      models.generateContent.schema
    );
  });
});

describe("flow2api v1.chat.completions", () => {
  const COMPLETION = {
    id: "chatcmpl-1797859997",
    object: "chat.completion",
    created: 1797859997,
    model: "flow2api",
    choices: [
      {
        index: 0,
        message: {
          role: "assistant",
          content: "![Generated Image](https://flow-content.google/image/x)",
        },
        finish_reason: "stop",
      },
    ],
  };
  const chunk = (delta: Record<string, string>, finish: string | null) => ({
    id: "chatcmpl-1797859997",
    object: "chat.completion.chunk",
    created: 1797859997,
    model: "flow2api",
    choices: [{ index: 0, delta, finish_reason: finish }],
  });

  it("posts a non-streaming request and resolves to one completion", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETION));
    const flow2api = createFlow2Api({ apiKey: "f2a-key", fetch });
    const req = {
      model: "nano-banana-3",
      messages: [{ role: "user", content: "a lake" }],
    };

    const completion = await flow2api.v1.chat.completions(req);

    expect(completion).toEqual(COMPLETION);
    expect(requests[0].url).toBe("http://localhost:8000/v1/chat/completions");
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer f2a-key",
      "Accept-Language": "en",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(requests[0].init.body))).toEqual(req);
  });

  it("streams chunks when stream is true and stops at [DONE]", async () => {
    const progress = chunk({ reasoning_content: "started\n" }, null);
    const media = chunk({ content: "![Generated Image](https://x/y)" }, "stop");
    const { requests, fetch } = capture(() =>
      eventStream([event(progress), event(media), "data: [DONE]\n\n"])
    );
    const stream = await createFlow2Api({
      apiKey: "f2a-key",
      fetch,
    }).v1.chat.completions({
      model: "nano-banana-3",
      messages: [{ role: "user", content: "a lake" }],
      stream: true,
    });

    expect(await collect(stream)).toEqual([progress, media]);
    expect(JSON.parse(String(requests[0].init.body))).toMatchObject({
      stream: true,
    });
  });

  it("rejects a stream's OpenAI-style error event with its status_code", async () => {
    const failed = {
      error: {
        message: "No token is available for image generation.",
        type: "server_error",
        code: "generation_failed",
        status_code: 503,
      },
    };
    const { fetch } = capture(() =>
      eventStream([event(failed), "data: [DONE]\n\n"])
    );
    const stream = await createFlow2Api({
      apiKey: "f2a-key",
      fetch,
    }).v1.chat.completions({
      model: "nano-banana-3",
      messages: [{ role: "user", content: "a lake" }],
      stream: true,
    });
    const error = await rejection(collect(stream));

    expect(error).toBeInstanceOf(Flow2ApiError);
    expect(error).toMatchObject({
      status: 503,
      body: failed,
      message:
        "Flow2API error 503: No token is available for image generation.",
    });
  });

  it("rejects a non-streaming generation error with the reply's status", async () => {
    const failed = {
      error: {
        message: "No token is available for image generation.",
        type: "server_error",
        code: "generation_failed",
        status_code: 503,
      },
    };
    const { fetch } = capture(() => jsonResponse(failed, 503));
    const error = await rejection(
      createFlow2Api({ apiKey: "f2a-key", fetch }).v1.chat.completions({
        model: "nano-banana-3",
        messages: [{ role: "user", content: "a lake" }],
      })
    );

    expect(error).toMatchObject({
      status: 503,
      body: failed,
      message:
        "Flow2API error 503: No token is available for image generation.",
    });
  });

  it("attaches a schema with an open model id grammar", () => {
    const { schema } = createFlow2Api({ apiKey: "f2a-key" }).v1.chat
      .completions;
    const ok = (model: string) =>
      schema.safeParse({ model, messages: [{ role: "user", content: "x" }] })
        .success;

    expect(ok("nano-banana-3")).toBe(true);
    expect(ok("omni-1.2-flash-3s-landscape")).toBe(true);
    expect(ok("nano-banana-pro")).toBe(true);
    expect(ok("Nano Banana 3")).toBe(false);
    expect(ok("nano--banana")).toBe(false);
    expect(
      schema.safeParse({
        model: "nano-banana-3",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "Make it snow." },
              {
                type: "image_url",
                image_url: { url: "data:image/jpeg;base64,AA" },
              },
            ],
          },
        ],
        stream: true,
        generationConfig: { imageConfig: { aspectRatio: "16:9" } },
      }).success
    ).toBe(true);
    expect(schema.safeParse({ messages: [] }).success).toBe(false);
  });
});

// The error text the operator's server answered on 2026-12-25, in the
// envelope each route wraps it in; no generation was run to record it.
describe("flow2api UNKNOWN_MODEL_KEY hint", () => {
  const REFUSED =
    "Generation failed: Flow frontend RPC rejected: rpc=ogiZ0b, " +
    "code=[5, None, [['type.googleapis.com/google.rpc.ErrorInfo', " +
    "['UNKNOWN_MODEL_KEY']]]]";
  const GEMINI = {
    error: { code: 500, message: REFUSED, status: "INTERNAL" },
  };
  const OPENAI = {
    error: { message: REFUSED, type: "server_error", status_code: 500 },
  };
  const contents = [{ parts: [{ text: "a lake" }] }];
  const generationConfig = {
    imageConfig: { aspectRatio: "16:9" as const, imageSize: "4K" as const },
    thinkingConfig: { thinkingLevel: "HIGH" as const },
  };
  const messages = [{ role: "user", content: "a lake" }];
  const HINT =
    "Google Flow does not know the model key the server picked for " +
    "model nano-banana-3, thinkingLevel HIGH, imageSize 4K, " +
    "aspectRatio 16:9. Change one of these before trying again " +
    "(thinkingLevel first, if set): every try spends a captcha solve.";

  function client(respond: () => Response) {
    return createFlow2Api({
      apiKey: "f2a-key",
      fetch: capture(respond).fetch,
    });
  }

  it("names the model, thinkingLevel and imageSize on generateContent", async () => {
    const error = await rejection(
      client(() => jsonResponse(GEMINI, 500)).v1beta.models.generateContent(
        "nano-banana-3",
        { contents, generationConfig }
      )
    );
    expect(error).toBeInstanceOf(Flow2ApiError);
    expect(error).toMatchObject({
      status: 500,
      body: GEMINI,
      message: `Flow2API error 500: ${REFUSED}`,
      hint: HINT,
    });
  });

  it("carries the hint on a stream's error event", async () => {
    const stream = await client(() =>
      eventStream([event(GEMINI)])
    ).v1beta.models.streamGenerateContent("nano-banana-3", {
      contents,
      generationConfig,
    });
    expect(await rejection(collect(stream))).toMatchObject({
      status: 500,
      hint: HINT,
    });
  });

  it("carries the hint on both chat completion forms", async () => {
    const req = { model: "nano-banana-3", messages, generationConfig };
    expect(
      await rejection(
        client(() => jsonResponse(OPENAI, 500)).v1.chat.completions(req)
      )
    ).toMatchObject({ status: 500, hint: HINT });

    const stream = await client(() =>
      eventStream([event(OPENAI)])
    ).v1.chat.completions({ ...req, stream: true });
    expect(await rejection(collect(stream))).toMatchObject({
      status: 500,
      hint: HINT,
    });
  });

  it("reads the top-level size and says what was left unset", async () => {
    const hintFor = async (config?: Flow2ApiGenerationConfig) =>
      (
        (await rejection(
          client(() => jsonResponse(GEMINI, 500)).v1beta.models.generateContent(
            "omni-1.2-flash",
            { contents, generationConfig: config }
          )
        )) as Flow2ApiError
      ).hint;

    expect(await hintFor()).toContain(
      "model omni-1.2-flash, thinkingLevel unset, imageSize unset. "
    );
    expect(
      await hintFor({
        imageSize: "2K",
        aspectRatio: "9:16",
        videoConfig: { durationSeconds: 5 },
      })
    ).toContain(
      "thinkingLevel unset, imageSize 2K, aspectRatio 9:16, durationSeconds 5. "
    );
  });

  it("leaves other errors without a hint", async () => {
    const other = {
      error: {
        code: 503,
        message: "No available token",
        status: "UNAVAILABLE",
      },
    };
    const error = await rejection(
      client(() => jsonResponse(other, 503)).v1beta.models.generateContent(
        "nano-banana-3",
        { contents, generationConfig }
      )
    );
    expect(error).toMatchObject({ status: 503 });
    expect((error as Flow2ApiError).hint).toBeUndefined();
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
