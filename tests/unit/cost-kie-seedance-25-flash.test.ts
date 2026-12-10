import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import evidence from "../fixtures/kie-pricing-evidence/seedance-2-5-flash-2026-11-19.json";

// KIE bills Seedance 2.5 Flash per second by resolution and video input (feed
// and models API read 2026-11-19): with video input, rate x (input + output)
// seconds; without it, rate x output seconds.
const MODEL = "bytedance/seedance-2-5-flash";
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

describe("kie Seedance 2.5 Flash pricing", () => {
  it("holds the four feed rows", () => {
    expect(evidence.feed.rows.map((row) => row.modelDescription)).toEqual([
      "bytedance/seedance-2-5-flash, 720p with video",
      "bytedance/seedance-2-5-flash, 720p no video",
      "bytedance/seedance-2-5-flash, 480p with video",
      "bytedance/seedance-2-5-flash, 480p no video",
    ]);
  });

  it("defaults the resolution to 720p", () => {
    const result = estimate({ prompt: "x", duration: 4 });
    expect(result.usd).toBeCloseTo(4 * 41 * CREDIT, 12);
  });

  it("needs a duration: omitted or -1, KIE bills the generated length", () => {
    for (const input of [
      { prompt: "x", resolution: "480p" },
      { prompt: "x", resolution: "480p", duration: -1 },
    ]) {
      const blind = estimate(input);
      expect(blind.usd).toBe(0);
      expect(blind.warnings.join(" ")).toContain("durationSeconds");

      const hinted = estimate(input, { durationSeconds: 7 });
      expect(hinted.usd).toBeCloseTo(7 * 18.5 * CREDIT, 12);
      expect(hinted.warnings).toEqual([]);
    }
  });

  it("cites the feed anchor", () => {
    expect(PRICING.kie[MODEL].source).toEqual({
      url: "https://kie.ai/seedance-2-5-flash",
      asOf: "2026-11-19",
    });
  });
});
