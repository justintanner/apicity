import { describe, expect, it } from "vitest";
import { createXai, type XaiImageEditRequest } from "@apicity/xai";

import { TEST_PAYGATE_SECRET, mintXaiOtp } from "../harness";

const MODEL = "grok-imagine-image-quality";
const EDITS_DOT_PATH = "v1.images.edits";

interface FetchCall {
  url: string;
  method: string;
  body?: unknown;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function parseJsonBody(body: BodyInit | null | undefined): unknown {
  if (typeof body !== "string") return undefined;
  return JSON.parse(body) as unknown;
}

function createQueuedFetch(responses: unknown[]): {
  calls: FetchCall[];
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
} {
  const calls: FetchCall[] = [];

  return {
    calls,
    fetch: async (input, init) => {
      const response = responses.shift();
      if (response === undefined) {
        throw new Error("No queued response for fake fetch");
      }

      calls.push({
        url: input instanceof Request ? input.url : String(input),
        method:
          init?.method ?? (input instanceof Request ? input.method : "GET"),
        body: parseJsonBody(init?.body),
      });

      if (response instanceof Response) return response;
      return jsonResponse(response);
    },
  };
}

describe("xai Grok Imagine image generation and edits", () => {
  it("submits multi-reference edit payloads with image_url aliases normalized", async () => {
    const { calls, fetch } = createQueuedFetch([
      {
        data: [
          { url: "https://imgen.x.ai/merged-1.jpeg" },
          { url: "https://imgen.x.ai/merged-2.jpeg" },
        ],
      },
    ]);
    const provider = createXai({
      apiKey: "sk-test",
      fetch,
      paygate: { secret: TEST_PAYGATE_SECRET },
    });
    const req = {
      model: MODEL,
      prompt: "Combine these references into one scene",
      images: [
        {
          url: "https://docs.x.ai/assets/api-examples/images/a.png",
          type: "image_url",
        },
        { image_url: "data:image/jpeg;base64,cmVm" },
        { file_id: "file_ref_123" },
      ],
      n: 2,
      aspect_ratio: "3:2",
    } satisfies XaiImageEditRequest;

    const result = await provider.post.v1.images.edits(
      req,
      mintXaiOtp(EDITS_DOT_PATH, req)
    );

    expect(calls).toEqual([
      {
        url: "https://api.x.ai/v1/images/edits",
        method: "POST",
        body: {
          ...req,
          images: [
            {
              url: "https://docs.x.ai/assets/api-examples/images/a.png",
              type: "image_url",
            },
            { url: "data:image/jpeg;base64,cmVm" },
            { file_id: "file_ref_123" },
          ],
        },
      },
    ]);
    expect(result.data).toHaveLength(2);
  });

  it("normalizes stored file IDs for multi-image edits", async () => {
    const { calls, fetch } = createQueuedFetch([
      {
        data: [{ url: "https://imgen.x.ai/file-id-blend.jpeg" }],
      },
    ]);
    const provider = createXai({
      apiKey: "sk-test",
      fetch,
      paygate: { secret: TEST_PAYGATE_SECRET },
    });
    const req = {
      model: MODEL,
      prompt: "Blend these private stored references into one scene",
      image_file_ids: ["file_subject", "file_background"],
      response_format: "url",
    } satisfies XaiImageEditRequest;

    const result = await provider.post.v1.images.edits(
      req,
      mintXaiOtp(EDITS_DOT_PATH, req)
    );

    expect(calls).toEqual([
      {
        url: "https://api.x.ai/v1/images/edits",
        method: "POST",
        body: {
          model: MODEL,
          prompt: "Blend these private stored references into one scene",
          images: [{ file_id: "file_subject" }, { file_id: "file_background" }],
          response_format: "url",
        },
      },
    ]);
    expect(result.data[0].url).toBe("https://imgen.x.ai/file-id-blend.jpeg");
  });

  it("normalizes stored file IDs for iterative image edits", async () => {
    const fileOutput = {
      file_id: "file_city_neon",
      filename: "city-neon.jpg",
    };
    const { calls, fetch } = createQueuedFetch([
      {
        data: [
          {
            url: "https://imgen.x.ai/city-neon.jpg",
            file_output: fileOutput,
          },
        ],
      },
    ]);
    const provider = createXai({
      apiKey: "sk-test",
      fetch,
      paygate: { secret: TEST_PAYGATE_SECRET },
    });
    const req = {
      model: MODEL,
      prompt: "Add neon signs to the buildings",
      image_file_id: "file_city",
      storage_options: { filename: "city-neon.jpg" },
    } satisfies XaiImageEditRequest;

    const result = await provider.post.v1.images.edits(
      req,
      mintXaiOtp(EDITS_DOT_PATH, req)
    );

    expect(calls).toEqual([
      {
        url: "https://api.x.ai/v1/images/edits",
        method: "POST",
        body: {
          model: MODEL,
          prompt: "Add neon signs to the buildings",
          image: { file_id: "file_city" },
          storage_options: { filename: "city-neon.jpg" },
        },
      },
    ]);
    expect(result.data[0].file_output?.file_id).toBe("file_city_neon");
  });

  it("validates image request enums and edit image requirements", () => {
    const provider = createXai({ apiKey: "sk-test" });

    expect(
      provider.post.v1.images.generations.schema.safeParse({
        model: MODEL,
        prompt: "A city skyline",
        aspect_ratio: "auto",
        resolution: "2k",
        response_format: "b64_json",
        storage_options: { filename: "city.jpg", public_url: true },
        user: "user-789",
      }).success
    ).toBe(true);

    expect(
      provider.post.v1.images.generations.schema.safeParse({
        prompt: "A city skyline",
        aspect_ratio: "5:4",
      }).success
    ).toBe(false);
    expect(
      provider.post.v1.images.generations.schema.safeParse({
        prompt: "A city skyline",
        resolution: "4k",
      }).success
    ).toBe(false);
    expect(
      provider.post.v1.images.generations.schema.safeParse({
        prompt: "A city skyline",
        response_format: "jpeg",
      }).success
    ).toBe(false);
    expect(
      provider.post.v1.images.edits.schema.safeParse({
        model: MODEL,
        prompt: "Add a hat",
        image_file_ids: ["file_subject", "file_style"],
      }).success
    ).toBe(true);
    expect(
      provider.post.v1.images.edits.schema.safeParse({
        model: MODEL,
        prompt: "Add a hat",
      }).success
    ).toBe(false);
    expect(
      provider.post.v1.images.edits.schema.safeParse({
        model: MODEL,
        prompt: "Add a hat",
        image: {},
      }).success
    ).toBe(false);
    expect(
      provider.post.v1.images.edits.schema.safeParse({
        model: MODEL,
        prompt: "Combine references",
        images: [
          { url: "https://example.com/1.png" },
          { image_url: "data:image/png;base64,AA==" },
          { file_id: "file_ref_123" },
          { url: "https://example.com/4.png" },
          { url: "https://example.com/5.png" },
          { url: "https://example.com/6.png" },
        ],
      }).success
    ).toBe(false);
  });
});
