import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import evidence from "../fixtures/kie-pricing-evidence/seedance-2-5-4k-2026-11-19.json";

// KIE bills Seedance 2.5 per second by resolution and video input. The 4K
// tier arrived on 2026-11-19 (feed and models API read that day, ac-vggwxn):
// with video input, rate x (input + output) seconds; without it, rate x
// output seconds.
const MODEL = "bytedance/seedance-2-5";
const CREDIT = 0.005;

const estimate = (
  input: Record<string, unknown>,
  costHints?: { durationSeconds?: number; inputDurationSeconds?: number }
) =>
  computeEstimate({
    provider: "kie",
    payload: { model: MODEL, input },
    ...(costHints ? { costHints } : {}),
  });

describe("kie Seedance 2.5 pricing, 4K tier", () => {
  it("holds all eight feed rows, the two 4K rows first", () => {
    expect(evidence.feed.rows.map((row) => row.modelDescription)).toEqual([
      "bytedance/seedance-2-5, 4K with video",
      "bytedance/seedance-2-5, 4K no video",
      "bytedance/seedance-2-5, 1080p with video",
      "bytedance/seedance-2-5, 1080p no video",
      "bytedance/seedance-2-5, 720p with video",
      "bytedance/seedance-2-5, 720p no video",
      "bytedance/seedance-2-5, 480p with video",
      "bytedance/seedance-2-5, 480p no video",
    ]);
  });

  it("matches the models API pricingDesc 4K line", () => {
    expect(evidence.models_api.entry.pricingDesc).toContain(
      "4K: 155 credits/s ($0.775/s, with video) | 251 credits/s ($1.255/s, no video)"
    );
  });

  it("prices a 4 s 4K text-to-video at 1004 credits", () => {
    const result = estimate({ prompt: "x", duration: 4, resolution: "4k" });
    expect(result.usd).toBeCloseTo(1004 * CREDIT, 12);
  });

  it("keeps the 4K tier off the draft render", () => {
    const draft = PRICING.kie["bytedance/seedance-2-5-draft"];
    expect(draft.kind).toBe("perUnit");
    if (draft.kind !== "perUnit") return;
    expect(Object.keys(draft.rates).sort()).toEqual([
      "1080p|no-video",
      "1080p|video",
    ]);
  });
});
