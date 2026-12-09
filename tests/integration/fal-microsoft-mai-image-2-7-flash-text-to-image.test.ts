import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal MAI-Image-2.7 Flash text-to-image", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // The minimal request: a prompt and no optional input, so fal renders the
  // default square_hd preset at 1K.
  it(
    "generates one image from a prompt",
    async () => {
      ctx = setupPolly("fal/microsoft-mai-image-2-7-flash-text-to-image");
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      const result = await provider.run.microsoft.maiImage2p7.flash.textToImage(
        {
          prompt: "A ceramic teapot beside a sunlit window.",
        }
      );
      expect(result.images).toHaveLength(1);
      expect(result.images[0]).toMatchObject({
        content_type: "image/png",
        width: 1024,
        height: 1024,
      });
      expect(result.images[0].url).toMatch(/^https?:\/\//);
    },
    scaleTimeout(900000)
  );
});
