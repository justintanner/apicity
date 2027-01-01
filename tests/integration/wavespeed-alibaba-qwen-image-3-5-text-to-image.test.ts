import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedAlibabaQwenImage3p5TextToImageRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/alibaba-qwen-image-3-5-text-to-image";

// Generated 2026-12-31 with pnpm run gen:t2i-prompt -- --provider wavespeed
// --model alibaba/qwen-image-3.5/text-to-image --endpoint
// api.v3.alibaba.qwenImage3p5.textToImage --format 1:1 --max-chars 1200.
// Edited to keep five pieces of in-image text (under the 6-piece limit) and
// reflect wavespeed's 87 top-10 routes once this endpoint lands.
const SQUARE_PROMPT =
  "A square 1:1 digital sales creative on a #07190f near-black green background. All elements sit within the central 86% of the frame. At the top 16% of the frame, centered wordmark 'apicity' in #72e7aa mint monospace bold lowercase, sized at 4% of frame height. Below it at 22%, the headline '87 routes to top-ranked models' in #72e7aa mint monospace bold, sized at 5.5% of frame height, centered. From 32% to 68% of the frame, a terminal-style ranked list of three rows, left-aligned, occupying 70% of frame width centered horizontally. The top row for wavespeed is highlighted: a solid #63c7d8 cyan vertical bar 1.2% wide on its left edge, the text 'wavespeed, most routes in Apicity' in #72e7aa mint monospace at 3.8% frame height. The two rows below it are dim decorative horizontal rule bars in #c6f2d8 pale mint at low opacity with no written text and no highlight bars. At 72%, centered proof line '11 leaderboard categories covered' in #c6f2d8 pale mint monospace at 2.6% frame height. At 82%, the command 'apicity frontier t2i' in #63c7d8 cyan monospace at 2.8% frame height. No people, no icons, no third-party logos. Dark matte finish, zero gradients, flat typographic layout, designed advertisement quality.";

// One 1:1 image at 1k: $0.012 list.
const PAYLOAD = {
  prompt: SQUARE_PROMPT,
  aspect_ratio: "1:1",
  resolution: "1k",
} satisfies WaveSpeedAlibabaQwenImage3p5TextToImageRequest;

describe("wavespeed api.v3.alibaba.qwenImage3p5.textToImage integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("replays WaveSpeed's 404 for an unknown prediction", async () => {
    ctx = setupPolly("wavespeed/prediction-not-found");
    const error = await wavespeedClient()
      .api.v3.predictions.result("00000000000000000000000000000000")
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(WaveSpeedError);
    expect(error).toMatchObject({ status: 404, code: 404 });
  });

  it(
    "renders one square Apicity creative with Qwen Image 3.5",
    async () => {
      ctx = setupPolly(recording);
      const { textToImage } = wavespeedClient().api.v3.alibaba.qwenImage3p5;
      expect(textToImage.schema.parse(PAYLOAD)).toEqual(PAYLOAD);

      const prediction = await recordWaveSpeed(
        textToImage,
        PAYLOAD,
        recording,
        "alibaba/qwen-image-3.5/text-to-image"
      );
      expect(prediction.outputs).toHaveLength(1);
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
