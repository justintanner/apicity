import { describe, expect, it } from "vitest";
import { type FalFlux3KleinTrainerRequest } from "@apicity/fal";

import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { FAL_DYNAMIC_PRICING_ENDPOINTS } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

const endpoint = "blackforestlabs/flux-3/klein/base/trainer";
const recorded = {
  images_data_url:
    "https://v3b.fal.media/files/b/0ab0295f/cWH8_IX00IlRACO7t0eIL_klein-trainer-images.zip",
  trigger_phrase: "apct cat",
  steps: 100,
  resolution: 512,
} satisfies FalFlux3KleinTrainerRequest;

describe("FLUX 3 Klein base trainer", () => {
  it("prices billed training steps and the documented default", () => {
    const estimate = computeEstimate({
      provider: "fal",
      endpoint,
      payload: recorded,
    });
    expect(estimate.usd).toBeCloseTo(0.43, 10);
    expect(estimate.breakdown).toMatchObject({
      units: 100,
      unit: "generations",
    });
    expect(estimate.warnings).toEqual([]);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { images_data_url: recorded.images_data_url },
      }).usd
    ).toBeCloseTo(4.3, 10);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { ...recorded, steps: 200 },
      }).usd
    ).toBeCloseTo(0.86, 10);
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(MODEL_SLUGS.fal[endpoint]).toBe("flux3kbt");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("FLUX 3 Klein Base Trainer");
  });
});
