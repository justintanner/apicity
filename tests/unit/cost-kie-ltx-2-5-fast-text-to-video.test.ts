import { describe, expect, it } from "vitest";
import { PRICING } from "@apicity/cost";
import evidence from "../fixtures/kie-pricing-evidence/ltx-2-5-fast-text-to-video-2026-11-20.json";

// KIE bills LTX 2.5 Fast text-to-video per second of video by resolution;
// frame rate does not change the price (feed and models API read 2026-11-20,
// ac-ujmlmh).
const MODEL = "ltx/2-5-fast-text-to-video";

describe("kie LTX 2.5 Fast text-to-video pricing", () => {
  it("holds the three feed rows", () => {
    expect(evidence.feed.rows.map((row) => row.modelDescription)).toEqual([
      "LTX 2.5 Fast, text to video, 720p",
      "LTX 2.5 Fast, text to video, 1080p",
      "LTX 2.5 Fast, text to video, 1440p",
    ]);
  });

  it("dates the entry to the feed anchor", () => {
    expect(PRICING.kie[MODEL].source).toEqual({
      url: "https://kie.ai/ltx-2-5?model=ltx%2F2-5-fast-text-to-video",
      asOf: "2026-11-20",
    });
  });
});
