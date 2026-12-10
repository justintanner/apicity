import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal MAGI-2 reference-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  // MAGI-2 image-to-video calls without a prompt failed upstream on
  // 2026-12-09, so the recording carries the same short prompt as that
  // sibling's recording, with one reference image and no reference video or
  // audio.
  it("renders the shortest 4 s clip at 1080p from one reference image", async () => {
    ctx = setupPolly("fal/sand-ai-magi-2-reference-to-video");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    const result = await provider.run.sandAi.magi2.referenceToVideo({
      reference_image_urls: [
        "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
      ],
      prompt: "The cat slowly blinks.",
      duration: 4,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
    expect(typeof result.seed).toBe("number");
  }, 900000);
});
