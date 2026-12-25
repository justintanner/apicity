import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedMetaMuseImage2TextToImageRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/meta-muse-image-2-text-to-image";

// Generated 2026-12-25 with pnpm run gen:t2i-prompt -- --provider wavespeed
// --model meta/muse-image-2 --endpoint api.v3.meta.museImage2.textToImage
// --format 9:16 --max-chars 1200. Edited the copy to avoid changing line
// counts and use a complete CLI command.
const VERTICAL_PROMPT =
  "A vertical 9:16 digital sales creative on a #07190f near-black green background. All type and objects sit between 13% and 80% from the top. At 13% from top, centered wordmark 'apicity' in #72e7aa mint monospace bold, 5% tall. At 20% from top, a headline in #72e7aa mint monospace bold, centered on two lines, 'Every type already written for you'. Filling 28% to 60% of the frame, an isometric 3D architectural cutaway of an open crate rendered in translucent glass. Three horizontal floor slabs stacked inside, bottom to top, in alternating #72e7aa mint and #63c7d8 cyan tinted glass, each slab casting a faint glow on the near-black wall behind it. No labels or text written on the slabs. A single slim pillar of #63c7d8 cyan light rises from the top slab like a signal tower, its tip blooming into a soft radial glow. At 62% from top, two centered proof lines in #c6f2d8 pale mint monospace, 'Typed WaveSpeed requests' then 'Zod schemas included'. At 75% from top, centered in #63c7d8 cyan monospace bold, fit this exact command on one line 'apicity commands --provider wavespeed'.";

const PAYLOAD = {
  prompt: VERTICAL_PROMPT,
  aspect_ratio: "9:16",
  resolution: "1k",
  output_format: "jpeg",
} satisfies WaveSpeedMetaMuseImage2TextToImageRequest;

describe("wavespeed api.v3.meta.museImage2.textToImage integration", () => {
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
    "renders one vertical Apicity creative with Muse Image 2",
    async () => {
      ctx = setupPolly(recording);
      const { textToImage } = wavespeedClient().api.v3.meta.museImage2;
      expect(textToImage.schema.parse(PAYLOAD)).toEqual(PAYLOAD);

      const prediction = await recordWaveSpeed(
        textToImage,
        PAYLOAD,
        recording,
        "meta/muse-image-2/text-to-image"
      );
      expect(prediction.outputs).toHaveLength(1);
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
