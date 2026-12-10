import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  teardownPolly,
  type PollyContext,
  mintXaiOtp,
} from "../harness";
import { createXaiProvider } from "../xai-provider";
import type { XaiImageGenerateRequest } from "@apicity/xai";

describe("xai image generation integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should generate an image from a prompt", async () => {
    ctx = setupPolly("xai/image-generate-basic");
    const provider = createXaiProvider();
    const req = {
      prompt: "A simple red apple on a white background",
      model: "grok-imagine-image",
      n: 1,
    } satisfies XaiImageGenerateRequest;
    const result = await provider.post.v1.images.generations(
      req,
      mintXaiOtp("v1.images.generations", req)
    );

    expect(result.data).toBeInstanceOf(Array);
    expect(result.data.length).toBeGreaterThan(0);
    expect(result.data[0].url || result.data[0].b64_json).toBeTruthy();
  });
});
