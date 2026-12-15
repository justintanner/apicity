import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "pixverse/v7/text-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.pixverse.v7.textToVideo.schema;
const prompt = "A cat slowly blinks.";

describe("PixVerse V7 text-to-video", () => {
  it("uses the registered schema and exposes the model defaults", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema.parse({ prompt })).toEqual({
      prompt,
      resolution: "720p",
      aspect_ratio: "16:9",
      duration: 5,
      generate_audio_switch: false,
      enable_safety_checker: true,
    });
    expect(
      schema.safeParse({
        prompt,
        resolution: "2k",
        aspect_ratio: "2:3",
        duration: 60,
        seed: null,
        generate_audio_switch: true,
      }).success
    ).toBe(true);
    expect(schema.safeParse({ prompt, duration: 3, seed: 7 }).success).toBe(
      true
    );
  });

  it("leaves the card's 20,000-character prompt limit to fal", () => {
    // fal's validator accepted 20,001 characters in a free probe.
    expect(schema.safeParse({ prompt: "a".repeat(20_001) }).success).toBe(true);
  });

  it.each([
    { duration: 2 },
    { duration: 3.5 },
    { duration: 61 },
    { duration: null },
    { seed: 1.5 },
    { resolution: "2K" },
    { resolution: "540p" },
    { aspect_ratio: "auto" },
    { generate_audio_switch: "maybe" },
  ])("rejects values fal's validator rejects", (fields) => {
    expect(schema.safeParse({ prompt, ...fields }).success).toBe(false);
  });

  it("requires a prompt", () => {
    expect(schema.safeParse({ resolution: "480p" }).success).toBe(false);
  });

  it.each([
    ["480p", 0.10656],
    ["720p", 0.21312],
    ["1080p", 0.42624],
    ["2k", 0.7992],
  ] as const)(
    "prices three seconds at %s at the card's rate",
    (resolution, usd) => {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: { resolution, duration: 3 },
        }).usd
      ).toBeCloseTo(usd, 6);
    }
  );

  it("prices the five-second 720p default with audio included", () => {
    expect(
      computeEstimate({ provider: "fal", endpoint, payload: {} }).usd
    ).toBeCloseTo(0.3552, 6);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { resolution: "1080p", generate_audio_switch: true },
      }).usd
    ).toBeCloseTo(0.7104, 6);
  });

  it("fails closed on durations outside 3-60 s and unknown resolutions", () => {
    for (const payload of [
      { duration: 2 },
      { duration: 3.5 },
      { duration: 61 },
      { duration: null },
      { resolution: "4k" },
    ]) {
      expect(
        computeEstimate({ provider: "fal", endpoint, payload }).warnings.length
      ).toBeGreaterThan(0);
    }
  });
});
