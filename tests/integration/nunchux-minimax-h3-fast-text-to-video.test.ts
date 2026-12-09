import { describe, expect, it } from "vitest";
import { setupPolly, teardownPolly } from "../harness";
import { nunchuxVideoGenerations } from "../nunchux-helpers";
import { scaleTimeout } from "../time-scale";

describe("Nunchux MiniMax H3 Fast text-to-video", () => {
  it(
    "renders a text prompt at the 480-pixel Radical Value tier",
    async () => {
      const ctx = setupPolly("nunchux/minimax-h3-fast-text-to-video");
      try {
        const result = await nunchuxVideoGenerations()({
          model: "nunchux-minimax-h3-fast-fl2va",
          prompt: "A small red paper boat drifts across a pond.",
          duration: 4,
          tier: "radical_value",
          extra: { short_edge: 480 },
          response_format: "url",
        });
        expect(result.model).toBe("nunchux-minimax-h3-fast-fl2va");
        expect(result.tier).toBe("radical_value");
        expect(result.data).toHaveLength(1);
        expect(result.data[0]?.url).toMatch(/^https:\/\//);
        expect(result.data[0]?.duration).toBeGreaterThanOrEqual(4);
      } finally {
        await teardownPolly(ctx);
      }
    },
    scaleTimeout(210_000)
  );
});
