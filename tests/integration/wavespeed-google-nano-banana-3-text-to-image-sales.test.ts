import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedGoogleNanoBanana3TextToImageRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The model test for a text-to-image recording: a technical sales creative
// for Apicity in each of the two frames. A prompt is generated once, at
// authoring time, and committed as a literal; the request asks the endpoint
// for the frame the prompt was written for.

// From `pnpm run gen:t2i-prompt -- --provider wavespeed --model
// google/nano-banana-3 --endpoint api.v3.google.nanoBanana3.textToImage
// --format 9:16 --max-chars 1200` (2026-12-25).
const VERTICAL_PROMPT =
  "A vertical 9:16 digital sales creative styled as a printed receipt on #07190f near-black. All content sits between 13% and 79% from the top. Torn perforated paper edges at 13% and 79% rendered in pale mint #c6f2d8, suggesting thermal receipt stock. Background fills the frame in solid #07190f. At 18% a large bold monospace headline in #72e7aa mint reads 'Every wavespeed route, one receipt'. Below at 29% a #63c7d8 cyan hairline rule spans 80% of frame width. From 33% to 57% three pale-mint #c6f2d8 monospace proof lines read as left-aligned receipt line items: '159 endpoints, 10 boards', '161 HAR recordings committed', 't2i · t2v · i2i · i2v · r2v · v2v'. At 61% a second #63c7d8 cyan double rule. At 66% a rounded pill in #72e7aa mint contains monospace text 'apicity commands --provider wavespeed'. At 73% the wordmark 'apicity' in large faint #72e7aa mint monospace at 18% opacity as a centred watermark. No people, no logos, no QR code, no URLs. Flat graphic design, zero photography, zero gradients on text, shallow constructed depth on paper layer only.";

// The same command with `--format 1:1` (2026-12-25), run after the vertical
// prompt was in this file, so Step 1 chose a creative the first had not used.
const SQUARE_PROMPT =
  "A square 1:1 digital sales creative on a #07190f near-black green background. All elements sit within the central 86% of the frame. At the top 18% of the frame, one headline in #72e7aa mint monospace bold, all caps: 'Ten leaderboards. One provider.' Centred horizontally. Below it, occupying from 22% to 72% of frame height, a tight 2-column by 5-row grid of 10 rectangular cells with #0e2a1a dark-green fill and a 1px #72e7aa mint border. Each cell contains no written text—shapes only, alternating #c6f2d8 pale-mint and #63c7d8 cyan horizontal ruled lines suggesting labels and counts, purely decorative. Below the grid, three proof lines stacked from 74% to 86% of frame height, in #c6f2d8 pale mint monospace, each at most 6 words: 'wavespeed: 85 top-10 model routes' then 't2i (9), i2v (9), t2v (11)' then 'r2v (14), i2i (12), v2v (14)'. At 90% from top, centred, in #72e7aa mint monospace small caps: 'apicity commands --provider wavespeed'. Bottom-right corner at 97% height, wordmark 'apicity' in #72e7aa mint lowercase monospace. No people, no logos, no illustrations, no QR code. Flat graphic design, editorial precision, zero drop shadows.";

// One 1k image each (0.04 USD list; the aspect ratio adds nothing).
const VERTICAL = {
  prompt: VERTICAL_PROMPT,
  aspect_ratio: "9:16",
  resolution: "1k",
} satisfies WaveSpeedGoogleNanoBanana3TextToImageRequest;

const SQUARE = {
  prompt: SQUARE_PROMPT,
  aspect_ratio: "1:1",
  resolution: "1k",
} satisfies WaveSpeedGoogleNanoBanana3TextToImageRequest;

describe("wavespeed api.v3.google.nanoBanana3.textToImage sales creatives", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "draws the vertical 9:16 creative",
    async () => {
      ctx = setupPolly(
        "wavespeed/google-nano-banana-3-text-to-image-sales-9x16"
      );
      const textToImage =
        wavespeedClient().api.v3.google.nanoBanana3.textToImage;
      expect(textToImage.schema.safeParse(VERTICAL).success).toBe(true);

      await recordWaveSpeed(
        textToImage,
        VERTICAL,
        "wavespeed/google-nano-banana-3-text-to-image-sales-9x16",
        "google/nano-banana-3/text-to-image"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );

  it(
    "draws the square 1:1 creative",
    async () => {
      ctx = setupPolly(
        "wavespeed/google-nano-banana-3-text-to-image-sales-1x1"
      );
      const textToImage =
        wavespeedClient().api.v3.google.nanoBanana3.textToImage;
      expect(textToImage.schema.safeParse(SQUARE).success).toBe(true);

      await recordWaveSpeed(
        textToImage,
        SQUARE,
        "wavespeed/google-nano-banana-3-text-to-image-sales-1x1",
        "google/nano-banana-3/text-to-image"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
