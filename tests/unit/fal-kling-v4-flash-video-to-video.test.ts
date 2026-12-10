import { describe, expect, it } from "vitest";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import type { CostHints } from "../../packages/provider/cost/src/types";

const endpoint = "kling/v4/flash/video-to-video";
const source = "https://example.com/cat.mp4";
const edit = { prompt: "Add falling snow in @Video1.", video_url: source };
const quote = (fields: Record<string, unknown>, costHints: CostHints) =>
  computeEstimate({
    provider: "fal",
    endpoint,
    payload: { ...edit, ...fields },
    costHints,
  });

describe("Kling 4.0 Flash video editing", () => {
  it("uses the source length as the default output, and bills at least twice the output", () => {
    const minimal = quote({}, { inputDurationSeconds: 3 });
    expect(minimal.usd).toBeCloseTo(0.378, 10);
    expect(minimal.breakdown).toMatchObject({ units: 6, unit: "seconds" });
    expect(minimal.warnings).toEqual([]);
    expect(quote({ duration: 3 }, { inputDurationSeconds: 8 }).usd).toBeCloseTo(
      0.693,
      10
    );
    expect(
      quote({ duration: 10 }, { inputDurationSeconds: 3 }).usd
    ).toBeCloseTo(1.26, 10);
    expect(quote({ duration: 3 }, {}).warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
    expect(quote({ duration: 3 }, { inputDurationSeconds: 21 }).usd).toBe(0);
  });

  it("distinguishes combined input length from the source length when companion clips are present", () => {
    for (const refs of [
      { video_urls: [source] },
      { elements: [{ video_url: source }] },
    ]) {
      const hints = { inputDurationSeconds: 10 };
      const missing = quote({ ...refs, duration: null }, hints);
      expect(missing.usd).toBe(0);
      expect(missing.warnings.join(" ")).toContain("costHints.durationSeconds");
      expect(quote(refs, { ...hints, durationSeconds: 3 }).usd).toBeCloseTo(
        0.819,
        10
      );
      expect(quote({ ...refs, duration: 4 }, hints).usd).toBeCloseTo(0.882, 10);
    }
  });
});
