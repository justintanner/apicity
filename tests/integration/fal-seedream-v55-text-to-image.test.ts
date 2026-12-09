import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal Seedream 5.5 text-to-image", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it(
    "generates one image from a prompt",
    async () => {
      ctx = setupPolly("fal/seedream-v55-text-to-image");
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      const result = await provider.run.bytedance.seedream.v5p5.textToImage({
        image_size: "auto_1K",
        prompt: "A ceramic teapot beside a sunlit window.",
      });
      expect(result.images).toHaveLength(1);
      expect(result.images[0]).toMatchObject({
        content_type: "image/png",
      });
      expect(result.images[0].url).toMatch(/^https?:\/\//);
    },
    scaleTimeout(900000)
  );
});
