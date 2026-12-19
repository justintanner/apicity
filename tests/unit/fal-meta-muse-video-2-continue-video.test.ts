import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "meta/muse-video-2/continue-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.meta.museVideo2.continueVideo.schema;
const prompt = "The camera slowly pulls back as the light fades to dusk.";
const video_url = "https://example.com/source.mp4";

describe("Muse Video 2 continue-video", () => {
  it("uses the registered schema and exposes the model defaults", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema.parse({ prompt, video_url })).toEqual({
      prompt,
      video_url,
      duration: 5,
      resolution: "720p",
    });
    expect(
      schema.safeParse({
        prompt: "a".repeat(32_000),
        video_url,
        reference_image_urls: Array(20).fill("https://example.com/a.jpg"),
        reference_audio_urls: Array(5).fill("https://example.com/c.mp3"),
        duration: 30,
        resolution: "720p",
        aspect_ratio: "21:9",
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({ prompt, video_url, duration: 4, aspect_ratio: null })
        .success
    ).toBe(true);
  });

  it.each([
    { prompt: "" },
    { prompt: "a".repeat(32_001) },
    { video_url: undefined },
    { video_url: ["https://example.com/v.mp4"] },
    { duration: 3 },
    { duration: 31 },
    { duration: 4.5 },
    { resolution: "1080p" },
    { aspect_ratio: "2:1" },
    { reference_image_urls: Array(21).fill("https://example.com/a.jpg") },
    { reference_audio_urls: Array(6).fill("https://example.com/c.mp3") },
  ])("rejects values outside the published contract", (fields) => {
    expect(schema.safeParse({ prompt, video_url, ...fields }).success).toBe(
      false
    );
  });

  it("prices the input seconds plus the new seconds at the card's list rate", () => {
    // The card's own example: a 5 s input and a 5 s new clip cost $0.80.
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, video_url, duration: 5 },
        costHints: { inputDurationSeconds: 5 },
      }).usd
    ).toBeCloseTo(0.8);
    // The recording: a 5 s input and the 4 s minimum new clip, 9 billed
    // seconds ($0.36 under the card's 50% offer).
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, video_url, duration: 4 },
        costHints: { inputDurationSeconds: 5 },
      }).usd
    ).toBeCloseTo(0.72);
    // The default 5 s new clip from a 12 s input; references are free.
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          prompt,
          video_url,
          reference_image_urls: ["https://example.com/a.jpg"],
          reference_audio_urls: ["https://example.com/c.mp3"],
        },
        costHints: { inputDurationSeconds: 12 },
      }).usd
    ).toBeCloseTo(1.36);
  });

  it("bills only the last 30 input seconds of a longer clip", () => {
    const long = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { prompt, video_url, duration: 10 },
      costHints: { inputDurationSeconds: 45 },
    });
    expect(long.usd).toBeCloseTo(3.2);
    expect(long.warnings).toEqual(
      expect.arrayContaining([expect.stringContaining("last 30 s")])
    );
  });

  it("fails closed without the input length", () => {
    const missing = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { prompt, video_url, duration: 4 },
    });
    expect(missing.usd).toBe(0);
    expect(missing.warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining("costHints.inputDurationSeconds"),
      ])
    );
  });
});
