import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedOpenaiGptImage2EditRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const PAYLOAD = {
  prompt: "Give the cat a small red knitted scarf.",
  images: [WAVESPEED_IMAGE],
  quality: "low",
  resolution: "1k",
} satisfies WaveSpeedOpenaiGptImage2EditRequest;

describe("wavespeed api.v3.openai.gptImage2.edit integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "edits the cat photo into a low-quality 1k GPT Image 2 image",
    async () => {
      ctx = setupPolly("wavespeed/openai-gpt-image-2-edit");
      const edit = wavespeedClient().api.v3.openai.gptImage2.edit;
      expect(edit.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        edit,
        PAYLOAD,
        "wavespeed/openai-gpt-image-2-edit",
        "openai/gpt-image-2/edit"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
