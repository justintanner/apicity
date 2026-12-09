import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal Kling 4.0 long image", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it(
    "renders a short ecommerce page from one product image",
    async () => {
      ctx = setupPolly("fal/kling-v4-long-image");
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      const cat = readFileSync(
        new URL("../fixtures/cat1.jpg", import.meta.url)
      );
      const result = await provider.run.kling.v4.longImage({
        prompt:
          "Design a product detail page for a framed print of the cat in @Image1.",
        skill: "ecommerce",
        image_urls: [`data:image/jpeg;base64,${cat.toString("base64")}`],
        length: "short",
        resolution: "1K",
      });
      expect(result.image.url).toMatch(/^https?:\/\//);
    },
    scaleTimeout(900000)
  );
});
