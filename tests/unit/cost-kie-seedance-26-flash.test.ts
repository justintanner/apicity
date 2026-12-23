import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import evidence from "../fixtures/kie-pricing-evidence/seedance-2-6-flash-2026-12-23.json";

// KIE bills Seedance 2.6 Flash per second by resolution and video input (feed and
// models API read 2026-12-23): with video input, rate x (input + output)
// seconds; without it, rate x output seconds.
const MODEL = "bytedance/seedance-2-6-flash";
const CREDIT = 0.005;
const VIDEO = { reference_video_urls: ["https://example.com/a.mp4"] };

const estimate = (
  input: Record<string, unknown>,
  costHints?: { durationSeconds?: number; inputDurationSeconds?: number }
) =>
  computeEstimate({
    provider: "kie",
    payload: { model: MODEL, input },
    ...(costHints ? { costHints } : {}),
  });

describe("kie Seedance 2.6 Flash pricing", () => {
  it("prices each of the four feed rows", () => {
    expect(evidence.feed.rows).toHaveLength(4);
    for (const row of evidence.feed.rows) {
      const [, resolution, input] = row.modelDescription.match(
        /, (\w+) (with|no) video$/
      )!;
      const withVideo = input === "with";
      const result = estimate(
        {
          prompt: "x",
          duration: 4,
          resolution: resolution.toLowerCase(),
          ...(withVideo ? VIDEO : {}),
        },
        withVideo ? { inputDurationSeconds: 6 } : undefined
      );
      expect(result.usd).toBeCloseTo(
        (withVideo ? 10 : 4) * Number(row.creditPrice) * CREDIT,
        12
      );
      expect(result.warnings).toEqual([]);
    }
  });

  it("defaults to 720p and 5 s", () => {
    expect(estimate({ prompt: "x" }).usd).toBeCloseTo(5 * 27.5 * CREDIT, 12);
  });

  it("needs a duration hint for -1, billed at the generated length", () => {
    const blind = estimate({ prompt: "x", duration: -1 });
    expect(blind.usd).toBe(0);
    expect(blind.warnings.join(" ")).toContain("durationSeconds");
    const hinted = estimate(
      { prompt: "x", duration: -1 },
      { durationSeconds: 7 }
    );
    expect(hinted.usd).toBeCloseTo(7 * 27.5 * CREDIT, 12);
  });

  it("warns when the reference video length is not declared", () => {
    const result = estimate({ prompt: "x", duration: 4, ...VIDEO });
    expect(result.warnings.join(" ")).toContain("inputDurationSeconds");
  });

  it("cites the feed anchor", () => {
    expect(PRICING.kie[MODEL].source).toEqual({
      url: "https://kie.ai/seedance-2-6-flash",
      asOf: "2026-12-23",
    });
  });
});
