import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal Nano Banana 3 layer decomposition", () => {
  let ctx: PollyContext;
  beforeEach(() => {
    ctx = setupPolly("fal/google-nano-banana-3-layer-decomposition");
  });
  afterEach(async () => {
    await teardownPolly(ctx);
  });
  it("splits cat1.jpg into three layers at the 1K tier", async () => {
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    // The owned fixture at the commit the Nano Banana 3 edit recording pins.
    const result = await provider.run.nanoBanana3.layerDecomposition({
      image_url:
        "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
      num_layers: 3,
      resolution: "1K",
      thinking_level: "minimal",
    });
    expect(result.layers).toHaveLength(3);
    for (const layer of result.layers) expect(layer.url).toMatch(/^https:\/\//);
  }, 900000);
});
