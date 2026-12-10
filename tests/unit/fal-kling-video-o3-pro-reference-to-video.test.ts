import { describe, expect, it } from "vitest";
import { FalKlingVideoO3ProReferenceToVideoRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
const endpoint = "fal-ai/kling-video/o3/pro/reference-to-video";
const url = "https://example.com/cat.jpg";
describe("Kling O3 Pro reference-to-video", () => {
  it("checks documented element reference and video limits", () => {
    const element = {
      frontal_image_url: url,
      reference_image_urls: [url],
      voice_id: null,
    };
    expect(
      schema.safeParse({ prompt: "cat", elements: [element] }).success
    ).toBe(true);
    for (const references of [[], [url, url, url, url]])
      expect(
        schema.safeParse({
          prompt: "cat",
          elements: [{ ...element, reference_image_urls: references }],
        }).success
      ).toBe(false);
    const video = { video_url: "https://example.com/cat.mp4" };
    expect(
      schema.safeParse({
        prompt: "cat",
        elements: [video],
        image_urls: [url, url, url],
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({ prompt: "cat", elements: [video, video] }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        prompt: "cat",
        elements: [video],
        image_urls: [url, url, url, url],
      }).success
    ).toBe(false);
  });
  it("uses audio-dependent Pro rates", () => {
    const estimate = (payload: Record<string, unknown>) =>
      computeEstimate({ provider: "fal", endpoint, payload });
    expect(
      estimate({ prompt: "cat", duration: "3", generate_audio: false }).usd
    ).toBeCloseTo(0.336);
    expect(estimate({ prompt: "cat" }).usd).toBeCloseTo(0.56);
    expect(estimate({ prompt: "cat", generate_audio: true }).usd).toBeCloseTo(
      0.7
    );
    expect(
      estimate({ multi_prompt: [{ prompt: "cat", duration: "3" }] }).warnings
        .length
    ).toBeGreaterThan(0);
  });
});
