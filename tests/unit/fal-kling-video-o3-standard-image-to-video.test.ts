import { describe, expect, it } from "vitest";
import { type FalKlingVideoO3StandardImageToVideoRequest } from "@apicity/fal";
import { FalKlingVideoO3StandardImageToVideoRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-15
// (sha256 00992346f735bc23454b2c552bb4ead23bb1b95f987ccc40c37bd7e6e515ddf8,
// the planning archive's JSON) and the free 422 probes of the same day.
const endpoint = "fal-ai/kling-video/o3/standard/image-to-video";
// The recorded call. The integration test sends tests/fixtures/cat1.jpg as a
// data URL; a short URL stands in here. The prompt is reused with that
// fixture from tests/integration/fal-wan3p0-image-to-video.test.ts.
const recorded = {
  image_url: "https://example.com/cat1.jpg",
  prompt: "the cat blinks",
  duration: "3",
} satisfies FalKlingVideoO3StandardImageToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Kling O3 Standard image-to-video contract", () => {
  it("needs exactly one of prompt and multi_prompt", () => {
    // From the prompt's description; a guarded 422 probe cannot reach it.
    const multi = [{ prompt: "the cat blinks", duration: "3" }];
    expect(accepts({ prompt: undefined, multi_prompt: multi })).toBe(true);
    expect(accepts({ prompt: null, multi_prompt: multi })).toBe(true);
    expect(accepts({ multi_prompt: multi })).toBe(false);
    expect(accepts({ prompt: undefined })).toBe(false);
    expect(accepts({ prompt: null, multi_prompt: null })).toBe(false);
  });

  it("prices the requested seconds by the audio flag", () => {
    // The card bills $0.084 per second with audio off and $0.112 with audio
    // on. fal counts it in seconds of $0.14: the recorded 3 s call with audio
    // off billed 1.8 units ($0.252) and the usage API agrees.
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]).toBeDefined();
    expect(MODEL_SLUGS.fal[endpoint]).toBe("klingo3s");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Kling o3 Standard");
    const estimate = (payload: Record<string, unknown>) =>
      computeEstimate({ provider: "fal", endpoint, payload });
    const recordedEstimate = estimate(recorded);
    expect(recordedEstimate.usd).toBeCloseTo(0.252, 10);
    expect(recordedEstimate.breakdown).toEqual({
      units: 3,
      unit: "seconds",
      perUnitUsd: 0.084,
    });
    expect(recordedEstimate.warnings).toEqual([]);
    // generate_audio and duration default to false and "5".
    expect(
      estimate({ image_url: recorded.image_url, prompt: "x" }).usd
    ).toBeCloseTo(0.42, 10);
    // The card's own example: 5 s with audio on costs $0.56.
    expect(
      estimate({ ...recorded, duration: "5", generate_audio: true }).usd
    ).toBeCloseTo(0.56, 10);
    expect(estimate({ ...recorded, duration: "15" }).usd).toBeCloseTo(1.26, 10);
    // Shots carry their own durations, which the card does not price.
    const shots = estimate({
      image_url: recorded.image_url,
      multi_prompt: [{ prompt: "the cat blinks", duration: "3" }],
    });
    expect(shots.usd).toBe(0);
    expect(shots.warnings.length).toBeGreaterThan(0);
  });
});
