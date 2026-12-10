import { describe, expect, it } from "vitest";
import { FalKlingVideoO3ProTextToVideoRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const endpoint = "fal-ai/kling-video/o3/pro/text-to-video";

describe("Kling O3 Pro text-to-video", () => {
  it("defaults to five seconds without audio and requires a prompt or shots", () => {
    expect(schema.parse({ prompt: "cat" })).toEqual({
      enable_safety_checker: true,
      prompt: "cat",
      duration: "5",
      aspect_ratio: "16:9",
      generate_audio: false,
      shot_type: "customize",
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(
      schema.parse({ multi_prompt: [{ prompt: "cat" }] }).multi_prompt
    ).toEqual([{ prompt: "cat", duration: "5" }]);
    expect(schema.safeParse({ prompt: "x".repeat(2501) }).success).toBe(false);
    expect(schema.safeParse({ prompt: "x".repeat(2500) }).success).toBe(true);
  });

  it("prices single-shot durations by audio and warns for unknown multi-shot billing", () => {
    const estimate = (payload: Record<string, unknown>) =>
      computeEstimate({ provider: "fal", endpoint, payload });
    expect(
      estimate({ prompt: "cat", duration: "3", generate_audio: false }).usd
    ).toBeCloseTo(0.336);
    expect(estimate({ prompt: "cat" }).usd).toBeCloseTo(0.56);
    expect(
      estimate({ prompt: "cat", duration: "5", generate_audio: true }).usd
    ).toBeCloseTo(0.7);
    expect(
      estimate({ multi_prompt: [{ prompt: "cat", duration: "3" }] }).warnings
        .length
    ).toBeGreaterThan(0);
  });
});
