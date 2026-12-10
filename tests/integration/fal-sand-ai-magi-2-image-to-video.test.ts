import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal MAGI-2 image-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  // fal's OpenAPI marks prompt optional, but two prompt-less calls on
  // 2026-12-09 failed with a free 500 downstream_service_error, so the
  // recording carries the short prompt the WaveSpeed MAGI-2 recording used.
  it("animates cat1.jpg for the shortest 4 s clip at 1080p", async () => {
    ctx = setupPolly("fal/sand-ai-magi-2-image-to-video");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    const result = await provider.run.sandAi.magi2.imageToVideo({
      image_url:
        "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
      prompt: "The cat slowly blinks.",
      duration: 4,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
    expect(typeof result.seed).toBe("number");
  }, 900000);
});
