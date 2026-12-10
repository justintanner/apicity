import { describe, expect, it } from "vitest";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
const endpoint = "fal-ai/kling-video/o3/pro/video-to-video/reference";
const video_url = "https://example.com/cat.mp4";
describe("Kling O3 Pro video reference", () => {
  it("prices explicit output duration or a hint without an audio discount", () => {
    for (const keep_audio of [false, true])
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: { video_url, prompt: "cat", keep_audio, duration: "3" },
        }).usd
      ).toBeCloseTo(0.504);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { video_url, prompt: "cat" },
        costHints: { durationSeconds: 3 },
      }).usd
    ).toBeCloseTo(0.504);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { video_url, prompt: "cat", duration: null },
        costHints: { durationSeconds: 5 },
      }).usd
    ).toBeCloseTo(0.84);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { video_url, prompt: "cat" },
      }).warnings.length
    ).toBeGreaterThan(0);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { video_url, prompt: "cat", duration: "16" },
      }).warnings.length
    ).toBeGreaterThan(0);
  });
});
