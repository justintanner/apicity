import { describe, expect, it } from "vitest";
import { type FalKlingV4VideoToVideoEditRequest } from "@apicity/fal";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-23
// (sha256 6b77dabd8cb452df550e38c2a03125a725c2f26ba13b993d53863ce7509090e2).
const endpoint = "kling/v4/video-to-video/edit";
const recorded = {
  prompt: "Make it snow in @Video1.",
  video_url: "https://example.com/clip.mp4",
  resolution: "720p",
} satisfies FalKlingV4VideoToVideoEditRequest;

describe("Kling 4 video edit contract", () => {
  it("prices the edited clip when its input duration is declared", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]).toBeDefined();
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "kling4"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Kling 4 Video Edit"
    );
    const request = { provider: "fal" as const, endpoint, payload: recorded };
    expect(computeEstimate(request).warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
    expect(
      computeEstimate({ ...request, costHints: { inputDurationSeconds: 3 } })
        .usd
    ).toBeCloseTo(6 * 0.094);
  });
});
