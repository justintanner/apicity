import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import type { CostHints } from "@apicity/cost";
import evidence from "../fixtures/kie-pricing-evidence/video-upscale-2026-11-12.json";

// KIE bills Kie Video Upscale per second of INPUT video by the `resolution`
// output box (feed and models API read 2026-11-12): 1.5 credits at 1080P, 3 at
// 2K (the documented default) and 6 at 4K. The request carries no duration,
// so the caller declares the source clip's length as costHints.durationSeconds.
const MODEL = "video/upscale";
const CREDIT = 0.005;
const VIDEO = "https://example.com/cat.mp4";

const estimate = (input: Record<string, unknown>, costHints?: CostHints) =>
  computeEstimate({
    provider: "kie",
    payload: { model: MODEL, input },
    ...(costHints ? { costHints } : {}),
  });

// "KIE Video Upscale, Video to Video, 1080P output, per second" names a box.
const boxOf = (description: string) =>
  description.split(", ")[2]!.split(" ")[0];

describe("kie Kie Video Upscale pricing", () => {
  it("has a feed row for every box", () => {
    expect(
      evidence.feed.rows.map((row) => boxOf(row.modelDescription))
    ).toEqual(["1080P", "2K", "4K"]);
  });

  it("prices the documented default box, 2K, when the request omits it", () => {
    expect(
      estimate({ video_url: VIDEO }, { durationSeconds: 3 }).usd
    ).toBeCloseTo(3 * 3 * CREDIT, 12);
  });

  it("cites the feed anchor, read on 2026-11-12", () => {
    expect(PRICING.kie[MODEL]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "1080P": 0.0075, "2K": 0.015, "4K": 0.03 },
      source: { url: "https://kie.ai/video-upscaler", asOf: "2026-11-12" },
    });
    for (const row of evidence.feed.rows) {
      expect(row.anchor).toBe("https://kie.ai/video-upscaler");
    }
  });

  it("has no docs billing example to reproduce", () => {
    expect(
      evidence.docs[0].callbackExamples.map(
        (example) => example.creditsConsumed
      )
    ).toEqual([null]);
  });
});
