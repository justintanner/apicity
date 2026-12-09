import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createFal } from "@apicity/fal";
import { FalWanV2p7ImageToVideoRequestSchema } from "@apicity/fal/zod";
import { scaleTimeout } from "../time-scale";

describe("fal wan v2.7 image-to-video integration", () => {
  let ctx: PollyContext;

  beforeEach(() => {
    ctx = setupPolly("fal/wan-v2p7-image-to-video");
  });

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "should generate a short 720p video from cat1.jpg",
    async () => {
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 300000,
      });

      const fixturePath = path.resolve(
        import.meta.dirname,
        "..",
        "fixtures",
        "legacy",
        "cat1.jpg"
      );
      const b64 = fs.readFileSync(fixturePath).toString("base64");
      const imageDataUrl = `data:image/jpeg;base64,${b64}`;

      const result = await provider.run.wan.v2p7.imageToVideo({
        prompt:
          "A white odd-eyed cat blinks slowly and tilts its head, soft breeze through fur, cinematic close-up.",
        image_url: imageDataUrl,
        resolution: "720p",
        duration: 2,
      });

      expect(result).toBeDefined();
      expect(result.video).toBeDefined();
      expect(typeof result.video.url).toBe("string");
      expect(result.video.url.startsWith("http")).toBe(true);
      expect(typeof result.seed).toBe("number");
    },
    scaleTimeout(300000)
  );

  it("should validate a valid payload", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.run.wan.v2p7.imageToVideo.schema.safeParse({
      prompt: "a cat",
      image_url: "https://example.com/cat.jpg",
    });
    expect(v.success).toBe(true);
  });

  it("should reject payload missing prompt", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.run.wan.v2p7.imageToVideo.schema.safeParse({});
    expect(v.success).toBe(false);
    if (v.success) throw new Error("expected failure");
    expect(v.error.issues.some((i) => i.path.includes("prompt"))).toBe(true);
  });

  it("should reject payload with wrong enum value", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.run.wan.v2p7.imageToVideo.schema.safeParse({
      prompt: "a cat",
      image_url: "https://example.com/cat.jpg",
      resolution: "4k",
    });
    expect(v.success).toBe(false);
  });

  it("should expose schema", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const schema = provider.run.wan.v2p7.imageToVideo.schema;
    // Bind the identity, not just presence: `apicity describe`
    // derives this endpoint's request JSON Schema from `.schema`, so
    // attaching a sibling's schema here would ship a wrong contract silently.
    expect(schema).toBe(FalWanV2p7ImageToVideoRequestSchema);
    expect(typeof schema.safeParse).toBe("function");
  });

  it("should expose the same function via run and post.run", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    expect(provider.run.wan.v2p7.imageToVideo).toBe(
      provider.post.run.wan.v2p7.imageToVideo
    );
  });
});
