import { describe, expect, it } from "vitest";
import { PRICING } from "@apicity/cost";
import evidence from "../fixtures/kie-pricing-evidence/ltx-2-5-pro-image-to-video-2026-11-20.json";

// KIE bills LTX 2.5 Pro image-to-video per second of video by resolution, at
// the Pro rates; the first-frame image and the frame rate do not change the
// price (feed and models API read 2026-11-20, ac-kevvtj).
const MODEL = "ltx/2-5-pro-image-to-video";

describe("kie LTX 2.5 Pro image-to-video pricing", () => {
  it("holds the two feed rows", () => {
    expect(evidence.feed.rows.map((row) => row.modelDescription)).toEqual([
      "LTX 2.5 Pro, image to video, 720p",
      "LTX 2.5 Pro, image to video, 1080p",
    ]);
  });

  it("dates the entry to the feed anchor", () => {
    expect(PRICING.kie[MODEL].source).toEqual({
      url: "https://kie.ai/ltx-2-5?model=ltx%2F2-5-pro-image-to-video",
      asOf: "2026-11-20",
    });
  });
});
