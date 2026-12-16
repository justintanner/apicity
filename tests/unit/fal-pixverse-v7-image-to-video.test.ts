import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalPixverseV7ImageToVideoRequestSchema,
} from "@apicity/fal/zod";

const endpoint = "pixverse/v7/image-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.pixverse.v7.imageToVideo.schema;
const image_url = "https://example.com/cat.jpg";

describe("PixVerse V7 image-to-video", () => {
  it("uses the registered schema and exposes the model defaults", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema.parse({ image_url })).toEqual({
      image_url,
      resolution: "720p",
      duration: 5,
      generate_audio_switch: false,
      enable_safety_checker: true,
    });
    expect(
      schema.safeParse({
        image_url,
        prompt: "The cat slowly blinks.",
        resolution: "2k",
        duration: 60,
        seed: null,
        generate_audio_switch: true,
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({ image_url, prompt: null, duration: 3, seed: 7 })
        .success
    ).toBe(true);
  });

  it("has no aspect ratio: the input image sets it", () => {
    expect(FalPixverseV7ImageToVideoRequestSchema.shape).not.toHaveProperty(
      "aspect_ratio"
    );
  });

  it("leaves the card's 20,000-character prompt limit to fal", () => {
    // fal's validator accepted 20,001 characters in a free probe.
    expect(
      schema.safeParse({ image_url, prompt: "a".repeat(20_001) }).success
    ).toBe(true);
  });

  it.each([
    { duration: 2 },
    { duration: 3.5 },
    { duration: 61 },
    { duration: null },
    { seed: 1.5 },
    { resolution: "2K" },
    { resolution: "540p" },
    { generate_audio_switch: "maybe" },
    { enable_safety_checker: "maybe" },
    { image_url: null },
  ])("rejects values fal's validator rejects", (fields) => {
    expect(schema.safeParse({ image_url, ...fields }).success).toBe(false);
  });

  it("requires an image", () => {
    expect(schema.safeParse({ prompt: "The cat blinks." }).success).toBe(false);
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
          payload: { image_url, resolution, duration: 3 },
        }).usd
      ).toBeCloseTo(usd, 6);
    }
  );

  it("prices the five-second 720p default with audio included", () => {
    expect(
      computeEstimate({ provider: "fal", endpoint, payload: { image_url } }).usd
    ).toBeCloseTo(0.3552, 6);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          image_url,
          resolution: "1080p",
          generate_audio_switch: true,
        },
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
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: { image_url, ...payload },
        }).warnings.length
      ).toBeGreaterThan(0);
    }
  });
});
