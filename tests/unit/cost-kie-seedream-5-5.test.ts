import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import currentEvidence from "../fixtures/kie-pricing-evidence/seedream-5-5-3k-2026-11-27.json";

// KIE bills Seedream 5.5 image-to-image per output image by size, plus every
// input image, the first included (feed and models API read 2026-11-12).
const MODEL = "seedream/5-5-image-to-image";
const CREDIT = 0.005;
const IMAGE = "https://example.com/cat.jpg";

const estimate = (input: Record<string, unknown>) =>
  computeEstimate({ provider: "kie", payload: { model: MODEL, input } });

describe("kie Seedream 5.5 image-to-image pricing", () => {
  it("cites the feed anchor and fails closed without input images", () => {
    expect(PRICING.kie[MODEL].source).toEqual({
      url: "https://kie.ai/seedream-5-5?model=seedream%2F5-5-image-to-image",
      asOf: currentEvidence.capturedAt,
    });
    const result = estimate({ prompt: "x", size: "1K" });
    expect(result.warnings.join(" ")).toContain(MODEL);
  });
});

// Layer decomposition bills each returned image by size, the base included,
// plus the one input image; auto bills at the 2K rate (feed and models API
// read 2026-11-12). max_images caps the count.
const LAYER_MODEL = "seedream/5-5-layer-decomposition";

const layerEstimate = (
  input: Record<string, unknown>,
  costHints?: { outputImages?: number }
) =>
  computeEstimate({
    provider: "kie",
    payload: { model: LAYER_MODEL, input },
    ...(costHints ? { costHints } : {}),
  });

describe("kie Seedream 5.5 layer decomposition pricing", () => {
  it("quotes the max_images cap as an upper bound without an image count", () => {
    const capped = layerEstimate({
      image_url: IMAGE,
      size: "1K",
      max_images: 2,
    });
    expect(capped.usd).toBeCloseTo(8.64 * CREDIT, 12);
    expect(capped.warnings.join(" ")).toContain("upper bound");
    // The schema default caps the job at 30 images.
    const defaulted = layerEstimate({ image_url: IMAGE });
    expect(defaulted.usd).toBeCloseTo((1.44 + 30 * 6.3) * CREDIT, 12);
    expect(defaulted.warnings.join(" ")).toContain("max_images (30)");
  });

  it("fails closed on a count above the cap, a cap out of range, or no image", () => {
    for (const [input, hints] of [
      [{ image_url: IMAGE, max_images: 2 }, { outputImages: 3 }],
      [{ image_url: IMAGE, max_images: 101 }, undefined],
      [{ image_url: IMAGE }, { outputImages: 0 }],
      [{ size: "1K" }, { outputImages: 2 }],
    ] as const) {
      const result = layerEstimate(input, hints);
      expect(result.warnings.join(" "), JSON.stringify(input)).toContain(
        LAYER_MODEL
      );
    }
  });

  it("cites the layer-decomposition feed anchor", () => {
    expect(PRICING.kie[LAYER_MODEL].source).toEqual({
      url: "https://kie.ai/seedream-5-5?model=seedream%2F5-5-layer-decomposition",
      asOf: "2026-11-12",
    });
  });
});
