import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal Seedream 5.5 Layerize", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it(
    "decomposes the cat photo at 1K with at most two outputs",
    async () => {
      ctx = setupPolly("fal/seedream-v55-layerize");
      const fal = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      const result = await fal.run.bytedance.seedream.v5p5.layerize({
        image_url:
          "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
        image_size: "auto_1K",
        max_images: 2,
      });
      expect(result.images.length).toBeGreaterThanOrEqual(1);
      expect(result.images.length).toBeLessThanOrEqual(2);
      expect(result.layers.map((layer) => layer.image.url)).toEqual(
        result.images.map((image) => image.url)
      );
      expect(result.layers[0].z_index).toBe(0);
      for (const image of result.images)
        expect(image.url).toMatch(/^https?:\/\//);
    },
    scaleTimeout(900000)
  );
});
