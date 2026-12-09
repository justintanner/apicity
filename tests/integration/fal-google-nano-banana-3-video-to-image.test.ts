import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal Nano Banana 3 video to image", () => {
  let ctx: PollyContext;
  beforeEach(() => {
    ctx = setupPolly("fal/google-nano-banana-3-video-to-image");
  });
  afterEach(async () => {
    await teardownPolly(ctx);
  });
  it("makes a 1K image from the 3 s cat1 clip", async () => {
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    // The owned 3 s clip of the cat, at the commit the Nano Banana 3
    // recordings pin for cat1.jpg.
    const result = await provider.run.nanoBanana3.videoToImage({
      prompt: "A movie poster of this cat.",
      video_url:
        "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4",
      resolution: "1K",
      thinking_level: "minimal",
    });
    expect(result.images).toHaveLength(1);
    expect(result.images[0].url).toMatch(/^https:\/\//);
    expect(typeof result.description).toBe("string");
  }, 900000);
});
