import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal MiniMax H3 Max Turbo text-to-video", () => {
  let ctx: PollyContext;
  beforeEach(() => {
    ctx = setupPolly("fal/minimax-h3-max-turbo-text-to-video");
  });
  afterEach(async () => {
    await teardownPolly(ctx);
  });
  it(
    "generates a clip from a prompt at the cheapest tier",
    async () => {
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      const result = await provider.run.minimax.h3MaxTurbo.textToVideo({
        prompt:
          "A white kitten chases a butterfly across a sunlit garden. Gentle camera tracking, natural movement, soft afternoon light filtering through the leaves.",
        duration: 0.92,
        resolution: "480P",
        prompt_expansion_mode: "disabled",
      });
      expect(result.video.url).toMatch(/^https?:\/\//);
      expect(result.expanded_prompt ?? null).toBeNull();
    },
    scaleTimeout(900000)
  );
});
