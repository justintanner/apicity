import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  setupPollyIgnoringBody,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { createFal } from "@apicity/fal";
import { FalQwenImageRequestSchema } from "@apicity/fal/zod";
import { scaleTimeout } from "../time-scale";

describe("fal qwen-image text-to-image integration", () => {
  let ctx: PollyContext;

  beforeEach(() => {
    ctx = setupPollyIgnoringBody("fal/qwen-image");
  });

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "should generate an image from a text prompt",
    async () => {
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 300000,
      });

      const result = await provider.run.qwenImage({
        prompt:
          "An action shot of a black lab swimming in an inground suburban swimming pool.",
        num_images: 1,
        image_size: "square_hd",
        output_format: "png",
        num_inference_steps: 30,
      });

      expect(result).toBeDefined();
      expect(Array.isArray(result.images)).toBe(true);
      expect(result.images.length).toBeGreaterThan(0);
      expect(typeof result.images[0].url).toBe("string");
      expect(result.images[0].url.startsWith("http")).toBe(true);
      expect(typeof result.prompt).toBe("string");
      expect(typeof result.seed).toBe("number");
    },
    scaleTimeout(300000)
  );

  it("should validate a valid payload", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.run.qwenImage.schema.safeParse({
      prompt: "a cat",
    });
    expect(v.success).toBe(true);
  });

  it("should reject payload missing prompt", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.run.qwenImage.schema.safeParse({});
    expect(v.success).toBe(false);
    if (v.success) throw new Error("expected failure");
    expect(v.error.issues.some((i) => i.path.includes("prompt"))).toBe(true);
  });

  it("should reject payload with wrong enum value", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.run.qwenImage.schema.safeParse({
      prompt: "a cat",
      output_format: "gif",
    });
    expect(v.success).toBe(false);
  });

  it("should expose schema", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const schema = provider.run.qwenImage.schema;
    // Bind the identity, not just presence: `apicity describe`
    // derives this endpoint's request JSON Schema from `.schema`, so
    // attaching a sibling's schema here would ship a wrong contract silently.
    expect(schema).toBe(FalQwenImageRequestSchema);
    expect(typeof schema.safeParse).toBe("function");
  });

  it("should expose the same function via run and post.run", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    expect(provider.run.qwenImage).toBe(provider.post.run.qwenImage);
  });
});
