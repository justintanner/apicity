import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal Nano Banana 3 segment", () => {
  let ctx: PollyContext;
  beforeEach(() => {
    ctx = setupPolly("fal/google-nano-banana-3-segment");
  });
  afterEach(async () => {
    await teardownPolly(ctx);
  });
  it(
    "cuts the cat out of cat1.jpg at the 1K tier",
    async () => {
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      // The owned fixture at the commit the Nano Banana 3 edit recording pins.
      const result = await provider.run.nanoBanana3.segment({
        image_url:
          "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
        objects: ["cat"],
        resolution: "1K",
        thinking_level: "minimal",
      });
      expect(result.images).toHaveLength(1);
      expect(result.images[0].url).toMatch(/^https:\/\//);
      expect(typeof result.description).toBe("string");
    },
    scaleTimeout(900000)
  );
});
