import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal FLUX 3.1 Image (Fast) text-to-image", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // Minimal generation: prompt only, no optional input, so fal defaults to
  // one 1K image ($0.015).
  it("generates one image from a prompt", async () => {
    ctx = setupPolly("fal/flux-3-1-fast-text-to-image");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    const result = await provider.run.blackforestlabs.flux3p1.fast.textToImage({
      prompt: "A blue ceramic mug on a white background.",
    });
    expect(result.images).toHaveLength(1);
    expect(result.images[0].url).toMatch(/^https?:\/\//);
  }, 900000);
});
