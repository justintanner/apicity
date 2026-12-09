import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal Nano Banana 3 SVG layering", () => {
  let ctx: PollyContext;
  beforeEach(() => {
    ctx = setupPolly("fal/google-nano-banana-3-svg-layering");
  });
  afterEach(async () => {
    await teardownPolly(ctx);
  });
  it("generates a layered SVG and a PNG preview at the 1K tier", async () => {
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    const result = await provider.run.nanoBanana3.svgLayering({
      prompt: "A flat icon of a yellow sun above a blue wave",
      resolution: "1K",
      thinking_level: "minimal",
    });
    expect(result.svg.url).toMatch(/^https:\/\//);
    expect(result.svg.content_type).toBe("image/svg+xml");
    expect(result.preview_image?.url).toMatch(/^https:\/\//);
    expect(result.preview_image?.content_type).toBe("image/png");
  }, 900000);
});
