import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "alibaba/happy-wan/extend-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.alibaba.happyWan.extendVideo.schema;
const prompt = "Continue the shot as the cat looks up at the camera.";
const video_url = "https://example.com/source.mp4";

describe("HappyWan extend-video", () => {
  it("uses the registered schema and exposes the model defaults", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema.parse({ prompt, video_url })).toEqual({
      prompt,
      video_url,
      resolution: "1080p",
      duration: 5,
      audio: true,
      enable_safety_checker: true,
    });
    expect(
      schema.safeParse({
        prompt,
        video_url,
        reference_video_urls: Array(9).fill("https://example.com/b.mp4"),
        resolution: "480p",
        duration: 45,
        audio: false,
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({ prompt, video_url, duration: null }).success
    ).toBe(true);
  });

  it.each([
    { prompt: " " },
    { prompt: "a".repeat(25_001) },
    { video_url: undefined },
    { reference_video_urls: Array(10).fill("https://example.com/b.mp4") },
    { resolution: "4k" },
    { duration: 1 },
    { duration: 46 },
    { duration: 2.5 },
  ])("rejects values outside the published contract", (fields) => {
    expect(schema.safeParse({ prompt, video_url, ...fields }).success).toBe(
      false
    );
  });

  it.each([
    ["480p", 0.25],
    ["720p", 0.5],
    ["1080p", 1],
  ] as const)(
    "prices a 2 s extension of a three-second source at %s at the card's list rate",
    (resolution, usd) => {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: { resolution, duration: 2 },
          costHints: { inputDurationSeconds: 3 },
        }).usd
      ).toBeCloseTo(usd);
    }
  );

  it("defaults to 1080p and 5 s, and bills extra reference videos at the output rate", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {},
        costHints: { inputDurationSeconds: 3 },
      }).usd
    ).toBeCloseTo(1.6);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          resolution: "480p",
          duration: 2,
          reference_video_urls: ["https://example.com/b.mp4"],
        },
        costHints: { inputDurationSeconds: 7 },
      }).usd
    ).toBeCloseTo(0.45);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { resolution: "480p", duration: null },
        costHints: { durationSeconds: 4, inputDurationSeconds: 3 },
      }).usd
    ).toBeCloseTo(0.35);
  });

  it("fails closed without the lengths the request does not carry", () => {
    const missingSource = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { resolution: "480p", duration: 2 },
    });
    expect(missingSource.usd).toBe(0);
    expect(missingSource.warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining("costHints.inputDurationSeconds"),
      ])
    );

    const chosenLength = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { resolution: "480p", duration: null },
      costHints: { inputDurationSeconds: 3 },
    });
    expect(chosenLength.usd).toBe(0);

    const overCap = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        resolution: "480p",
        duration: 2,
        reference_video_urls: ["https://example.com/b.mp4"],
      },
      costHints: { inputDurationSeconds: 46 },
    });
    expect(overCap.usd).toBe(0);
    expect(overCap.warnings).toEqual(
      expect.arrayContaining([expect.stringContaining("45 s total")])
    );
  });
});
