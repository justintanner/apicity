import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal Nano Banana 3 dense perception", () => {
  let ctx: PollyContext;
  beforeEach(() => {
    ctx = setupPolly("fal/google-nano-banana-3-dense-perception");
  });
  afterEach(async () => {
    await teardownPolly(ctx);
  });
  it("maps the metric depth of cat1.jpg at the 1K tier", async () => {
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    // The owned fixture at the commit the Nano Banana 3 edit recording pins.
    const result = await provider.run.nanoBanana3.densePerception({
      image_url:
        "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
      task: "metric_depth",
      resolution: "1K",
      thinking_level: "minimal",
    });
    expect(result.task).toBe("metric_depth");
    expect(result.image.url).toMatch(/^https:\/\//);
    expect(result.image.content_type).toBe("image/png");
  }, 900000);
});
