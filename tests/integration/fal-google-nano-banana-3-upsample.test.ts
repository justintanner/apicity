import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal Nano Banana 3 upsample", () => {
  let ctx: PollyContext;
  beforeEach(() => {
    ctx = setupPolly("fal/google-nano-banana-3-upsample");
  });
  afterEach(async () => {
    await teardownPolly(ctx);
  });
  it(
    "upsamples cat1.jpg to the 2K tier",
    async () => {
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      // The owned fixture at the commit the Nano Banana 3 edit recording pins.
      const result = await provider.run.nanoBanana3.upsample({
        image_urls: [
          "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
        ],
        resolution: "2K",
      });
      expect(result.images).toHaveLength(1);
      expect(result.images[0].url).toMatch(/^https:\/\//);
    },
    scaleTimeout(900000)
  );
});
