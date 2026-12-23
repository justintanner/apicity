import { afterEach, describe, expect, it } from "vitest";
import {
  createFal,
  type FalBytedanceSeedance2p6FlashImageToVideoRequest,
} from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

// tests/fixtures/cat1.jpg (768x1024) at its pinned raw URL.
const CAT =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";

describe("fal Seedance 2.6 Flash image-to-video", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // The cheapest call: the shortest duration (4 s) at the lowest resolution
  // (720p), with the cat photo and a short prompt and no other input.
  it("animates the cat photo for 4 s at 720p", async () => {
    ctx = setupPolly("fal/bytedance-seedance2p6-flash-image-to-video");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 1800000,
    });
    const payload = {
      prompt: "The cat blinks slowly and turns its head toward the camera.",
      image_url: CAT,
      resolution: "720p",
      duration: "4",
    } satisfies FalBytedanceSeedance2p6FlashImageToVideoRequest;
    expect(
      provider.run.bytedance.seedance2p6.flash.imageToVideo.schema.safeParse(
        payload
      ).success
    ).toBe(true);
    const result =
      await provider.run.bytedance.seedance2p6.flash.imageToVideo(payload);
    expect(result.video.url).toMatch(/^https?:\/\//);
    expect(typeof result.seed).toBe("number");
  }, 1800000);
});
