import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalFlux3p1FastTextToImageRequestSchema,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const endpoint = "blackforestlabs/flux-3.1/fast/text-to-image";

describe("FLUX 3.1 Image (Fast) text-to-image", () => {
  it("uses the registered request schema for the run and POST aliases", () => {
    const fal = createFal({ apiKey: "test-key" });
    const leaf = fal.run.blackforestlabs.flux3p1.fast.textToImage;
    expect(fal.post.run.blackforestlabs.flux3p1.fast.textToImage).toBe(leaf);
    expect(leaf.schema).toBe(FalFlux3p1FastTextToImageRequestSchema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(leaf.schema);
  });

  it.each([
    [{}, 0.015],
    [{ resolution: "1k" }, 0.015],
    [{ resolution: "2k", aspect_ratio: "21:9" }, 0.04],
    [{ resolution: "4k", aspect_ratio: "9:16" }, 0.11],
  ] as const)("prices %j at $%s per image", (options, usd) => {
    const estimate = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { prompt: "A blue mug", ...options },
    });
    expect(estimate.usd).toBe(usd);
    expect(estimate.warnings).toEqual([]);
  });
});
