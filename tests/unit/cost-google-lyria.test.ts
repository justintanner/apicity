import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";

// Vertex AI pricing (https://cloud.google.com/vertex-ai/generative-ai/pricing),
// Lyria 3 Pro, read 2026-12-24 (ac-2hzgx7): $0.08 per song, whatever its length.
describe("cost: Vertex Lyria 3 Pro", () => {
  it("prices one song per interaction at a flat rate", () => {
    const estimate = computeEstimate({
      provider: "google",
      endpoint: "lyria-3-pro-preview",
      payload: {
        model: "lyria-3-pro-preview",
        store: false,
        input: [
          {
            type: "user_input",
            content: [{ type: "text", text: "Calm solo piano instrumental" }],
          },
        ],
      },
    });
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBe(0.08);
    expect(PRICING.google["lyria-3-pro-preview"]).toMatchObject({
      kind: "perUnit",
      unit: "generations",
      rates: { "": 0.08 },
      source: { asOf: "2026-12-24" },
    });
  });
});
