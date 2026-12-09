import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  setupPollyIgnoringBody,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { createFal } from "@apicity/fal";
import { FalWanV2p7EditRequestSchema } from "@apicity/fal/zod";
import { scaleTimeout } from "../time-scale";

describe("fal wan v2.7 edit integration", () => {
  let ctx: PollyContext;

  beforeEach(() => {
    ctx = setupPollyIgnoringBody("fal/wan-v2p7-edit");
  });

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "should edit an image from a text prompt",
    async () => {
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 300000,
      });

      const result = await provider.run.wan.v2p7.edit({
        prompt: "Turn image 1 into a watercolor painting.",
        image_urls: [
          "https://storage.googleapis.com/falserverless/model_tests/wan/dragon-warrior.jpg",
        ],
        num_images: 1,
        enable_safety_checker: true,
      });

      expect(result).toBeDefined();
      expect(Array.isArray(result.images)).toBe(true);
      expect(result.images.length).toBeGreaterThan(0);
      expect(typeof result.images[0].url).toBe("string");
      expect(result.images[0].url.startsWith("http")).toBe(true);
      expect(typeof result.seed).toBe("number");
    },
    scaleTimeout(300000)
  );

  it("should validate a valid payload", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.run.wan.v2p7.edit.schema.safeParse({
      prompt: "make it a watercolor",
      image_urls: ["https://example.com/image.jpg"],
    });
    expect(v.success).toBe(true);
  });

  it("should reject payload missing image_urls", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.run.wan.v2p7.edit.schema.safeParse({
      prompt: "a cat",
    });
    expect(v.success).toBe(false);
    if (v.success) throw new Error("expected failure");
    expect(v.error.issues.some((i) => i.path.includes("image_urls"))).toBe(
      true
    );
  });

  it("should reject empty image_urls array", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.run.wan.v2p7.edit.schema.safeParse({
      prompt: "a cat",
      image_urls: [],
    });
    expect(v.success).toBe(false);
  });

  it("should reject more than 4 image_urls", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.run.wan.v2p7.edit.schema.safeParse({
      prompt: "a cat",
      image_urls: [
        "https://example.com/a.jpg",
        "https://example.com/b.jpg",
        "https://example.com/c.jpg",
        "https://example.com/d.jpg",
        "https://example.com/e.jpg",
      ],
    });
    expect(v.success).toBe(false);
  });

  it("should reject num_images outside 1-4 range", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.run.wan.v2p7.edit.schema.safeParse({
      prompt: "a cat",
      image_urls: ["https://example.com/a.jpg"],
      num_images: 5,
    });
    expect(v.success).toBe(false);
  });

  it("should reject negative_prompt longer than 500 characters", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.run.wan.v2p7.edit.schema.safeParse({
      prompt: "a cat",
      image_urls: ["https://example.com/a.jpg"],
      negative_prompt: "x".repeat(501),
    });
    expect(v.success).toBe(false);
  });

  it("should expose schema", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const schema = provider.run.wan.v2p7.edit.schema;
    // Bind the identity, not just presence: `apicity describe`
    // derives this endpoint's request JSON Schema from `.schema`, so
    // attaching a sibling's schema here would ship a wrong contract silently.
    expect(schema).toBe(FalWanV2p7EditRequestSchema);
    expect(typeof schema.safeParse).toBe("function");
  });

  it("should expose the same function via run and post.run", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    expect(provider.run.wan.v2p7.edit).toBe(provider.post.run.wan.v2p7.edit);
  });
});
