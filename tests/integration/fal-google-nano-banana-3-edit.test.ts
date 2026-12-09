import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal Nano Banana 3 edit", () => {
  let ctx: PollyContext;
  beforeEach(() => {
    ctx = setupPolly("fal/google-nano-banana-3-edit");
  });
  afterEach(async () => {
    await teardownPolly(ctx);
  });
  it(
    "edits cat1.jpg with the existing scarf prompt",
    async () => {
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      // Reuse the owned fixture and prompt from fal-google-nano-banana-2-1-edit.
      const result = await provider.run.nanoBanana3.edit({
        prompt: "Give the cat in image 1 a small red knitted scarf.",
        image_urls: [
          "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
        ],
        num_images: 1,
        resolution: "1K",
        thinking_level: "minimal",
      });
      expect(Array.isArray(result.images)).toBe(true);
      expect(result.images.length).toBeGreaterThan(0);
      expect(result.images[0].url).toMatch(/^https:\/\//);
      expect(typeof result.description).toBe("string");
    },
    scaleTimeout(900000)
  );
});
