import { describe, expect, it } from "vitest";
import { FalKlingVideoO3ProImageToVideoRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const endpoint = "fal-ai/kling-video/o3/pro/image-to-video";
const image_url = "https://example.com/cat.jpg";

describe("Kling O3 Pro image-to-video", () => {
  it("requires a start frame and exactly one prompt mode", () => {
    expect(schema.safeParse({ prompt: "cat" }).success).toBe(false);
    expect(schema.safeParse({ image_url }).success).toBe(false);
    expect(
      schema.safeParse({
        image_url,
        prompt: "cat",
        multi_prompt: [{ prompt: "cat" }],
      }).success
    ).toBe(false);
    expect(
      schema.parse({ image_url, multi_prompt: [{ prompt: "cat" }] })
        .multi_prompt
    ).toEqual([{ prompt: "cat", duration: "5" }]);
    expect(schema.parse({ image_url, prompt: "cat" })).toEqual({
      image_url,
      prompt: "cat",
      duration: "5",
      generate_audio: false,
      enable_safety_checker: true,
      shot_type: "customize",
    });
  });
  it("prices requested seconds with the Pro audio rates", () => {
    const estimate = (payload: Record<string, unknown>) =>
      computeEstimate({ provider: "fal", endpoint, payload });
    expect(
      estimate({
        image_url,
        prompt: "cat",
        duration: "3",
        generate_audio: false,
      }).usd
    ).toBeCloseTo(0.336);
    expect(estimate({ image_url, prompt: "cat" }).usd).toBeCloseTo(0.56);
    expect(
      estimate({ image_url, prompt: "cat", generate_audio: true }).usd
    ).toBeCloseTo(0.7);
    expect(
      estimate({ image_url, multi_prompt: [{ prompt: "cat", duration: "3" }] })
        .warnings.length
    ).toBeGreaterThan(0);
  });
});
