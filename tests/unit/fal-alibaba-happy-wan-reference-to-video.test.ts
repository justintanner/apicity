import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "alibaba/happy-wan/reference-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.alibaba.happyWan.referenceToVideo.schema;
const prompt = "Image 1 slowly blinks.";
const url = (n: number, ext: string) =>
  Array.from({ length: n }, (_, i) => `https://example.com/${i}.${ext}`);

describe("HappyWan reference-to-video", () => {
  it("uses the registered schema and exposes the model defaults", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema.parse({ prompt })).toEqual({
      prompt,
      resolution: "1080p",
      aspect_ratio: "adaptive",
      duration: 5,
      audio: true,
      enable_safety_checker: true,
    });
    expect(
      schema.safeParse({
        prompt,
        reference_image_urls: url(50, "jpg"),
        reference_video_urls: url(10, "mp4"),
        reference_audio_urls: url(10, "mp3"),
        duration: null,
        aspect_ratio: "9:16",
        audio: false,
      }).success
    ).toBe(true);
    expect(schema.safeParse({ prompt, duration: 45 }).success).toBe(true);
  });

  it.each([
    { prompt: "" },
    { prompt: " " },
    { prompt: "a".repeat(25_001) },
    { reference_image_urls: url(51, "jpg") },
    { reference_video_urls: url(11, "mp4") },
    { reference_audio_urls: url(11, "mp3") },
    { duration: 1 },
    { duration: 2.5 },
    { duration: 46 },
    { resolution: "4k" },
    { aspect_ratio: "2:1" },
  ])("rejects values outside the published contract", (fields) => {
    expect(schema.safeParse({ prompt, ...fields }).success).toBe(false);
  });

  it.each([
    ["480p", 0.1],
    ["720p", 0.2],
    ["1080p", 0.4],
  ] as const)(
    "prices two seconds at %s at the card's list rate",
    (resolution, usd) => {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: { resolution, duration: 2 },
        }).usd
      ).toBeCloseTo(usd);
    }
  );

  it("prices the five-second 1080p default, with reference images and audio free", () => {
    expect(
      computeEstimate({ provider: "fal", endpoint, payload: {} }).usd
    ).toBeCloseTo(1);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          reference_image_urls: url(3, "jpg"),
          reference_audio_urls: url(2, "mp3"),
        },
      }).usd
    ).toBeCloseTo(1);
  });

  it("adds every reference video second at the output rate", () => {
    const estimate = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        resolution: "480p",
        duration: 2,
        reference_video_urls: url(2, "mp4"),
      },
      costHints: { inputDurationSeconds: 3 },
    });
    expect(estimate.usd).toBeCloseTo(0.25);
    expect(estimate.warnings).toEqual([]);
  });

  it("fails closed without the lengths the request does not carry", () => {
    const missingReference = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        resolution: "480p",
        duration: 2,
        reference_video_urls: url(1, "mp4"),
      },
    });
    expect(missingReference.usd).toBe(0);
    expect(missingReference.warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining("costHints.inputDurationSeconds"),
      ])
    );

    const overCap = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        resolution: "480p",
        duration: 2,
        reference_video_urls: url(2, "mp4"),
      },
      costHints: { inputDurationSeconds: 46 },
    });
    expect(overCap.usd).toBe(0);
    expect(overCap.warnings).toEqual(
      expect.arrayContaining([expect.stringContaining("45 s total")])
    );

    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { duration: null },
      }).warnings
    ).toEqual([expect.stringContaining("could not derive units")]);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { resolution: "480p", duration: null },
        costHints: { durationSeconds: 3 },
      }).usd
    ).toBeCloseTo(0.15);
    for (const duration of [1, 2.5, 46]) {
      expect(
        computeEstimate({ provider: "fal", endpoint, payload: { duration } })
          .warnings
      ).toEqual([expect.stringContaining("could not derive units")]);
    }
  });
});
