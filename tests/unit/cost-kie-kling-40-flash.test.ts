import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";

// KIE bills Kling 4.0 Flash keyframe-to-video per output second at its only
// resolution, 720p: 17 credits (feed and models API read 2026-11-12).
const MODEL = "kling-4.0/flash-keyframe-to-video";
const CREDIT = 0.005;

describe("kie Kling 4.0 Flash keyframe-to-video pricing", () => {
  it("cites the feed anchor", () => {
    expect(PRICING.kie[MODEL].source).toEqual({
      url: "https://kie.ai/kling-4-0-flash?model=kling-4.0%2Fflash-keyframe-to-video",
      asOf: "2026-11-12",
    });
  });
});

// Flash reference-to-video bills 17 credits per output second without video
// input and 11.3 credits per billed second with it, on output + max(output,
// input) seconds (feed and models API read 2026-11-12).
const REFERENCE_MODEL = "kling-4.0/flash-reference-to-video";
const VIDEO = "https://example.com/clip.mp4";

const referenceEstimate = (
  input: Record<string, unknown>,
  inputDurationSeconds?: number
) =>
  computeEstimate({
    provider: "kie",
    payload: { model: REFERENCE_MODEL, input },
    ...(inputDurationSeconds === undefined
      ? {}
      : { costHints: { inputDurationSeconds } }),
  });

describe("kie Kling 4.0 Flash reference-to-video pricing", () => {
  it("counts a video element as video input", () => {
    const result = referenceEstimate(
      {
        prompt: "x",
        duration: 5,
        elements: [{ name: "Dancer", type: "video", video_url: VIDEO }],
      },
      4
    );
    expect(result.usd).toBeCloseTo(10 * 11.3 * CREDIT, 12);
  });

  it("cites the feed anchor", () => {
    expect(PRICING.kie[REFERENCE_MODEL].source).toEqual({
      url: "https://kie.ai/kling-4-0-flash?model=kling-4.0%2Fflash-reference-to-video",
      asOf: "2026-11-12",
    });
  });
});
