import { describe, expect, it } from "vitest";
import { PRICING } from "@apicity/cost";

// KIE bills Gemini Omni Flash 1.2 per second of output by resolution (feed
// and models API read 2026-11-12). Video edit sends no duration and bills the
// input video's length, which callers declare as costHints.durationSeconds.
const MODEL = "google/gemini-omni-flash-1-2";

describe("kie Gemini Omni Flash 1.2 per-second pricing", () => {
  it("cites the feed anchor as its price page", () => {
    expect(PRICING.kie[MODEL].source).toEqual({
      url: "https://kie.ai/gemini-omni-1-2-flash",
      asOf: "2026-11-12",
    });
  });
});
