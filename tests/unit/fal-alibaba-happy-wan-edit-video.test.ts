import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "alibaba/happy-wan/edit-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.alibaba.happyWan.editVideo.schema;
const prompt = "Make the cat's fur bright orange.";
const video_url = "https://example.com/source.mp4";

describe("HappyWan edit-video", () => {
  it("uses the registered schema and exposes the model defaults", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema.parse({ prompt, video_url })).toEqual({
      prompt,
      video_url,
      resolution: "1080p",
      audio: true,
      enable_safety_checker: true,
    });
    expect(
      schema.safeParse({
        prompt,
        video_url,
        reference_image_urls: Array(50).fill("https://example.com/a.jpg"),
        reference_video_urls: Array(9).fill("https://example.com/b.mp4"),
        reference_audio_urls: Array(10).fill("https://example.com/c.mp3"),
        resolution: "480p",
        audio: false,
      }).success
    ).toBe(true);
  });

  it.each([
    { prompt: " " },
    { prompt: "a".repeat(25_001) },
    { video_url: undefined },
    { reference_image_urls: Array(51).fill("https://example.com/a.jpg") },
    { reference_video_urls: Array(10).fill("https://example.com/b.mp4") },
    { reference_audio_urls: Array(11).fill("https://example.com/c.mp3") },
    { resolution: "4k" },
  ])("rejects values outside the published contract", (fields) => {
    expect(schema.safeParse({ prompt, video_url, ...fields }).success).toBe(
      false
    );
  });

  it.each([
    ["480p", 0.3],
    ["720p", 0.6],
    ["1080p", 1.2],
  ] as const)(
    "prices a three-second source and its output at %s at the card's list rate",
    (resolution, usd) => {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: { resolution },
          costHints: { durationSeconds: 3 },
        }).usd
      ).toBeCloseTo(usd);
    }
  );

  it("defaults to 1080p and bills extra reference videos at the output rate", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {},
        costHints: { durationSeconds: 3 },
      }).usd
    ).toBeCloseTo(1.2);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          resolution: "480p",
          reference_image_urls: ["https://example.com/a.jpg"],
          reference_audio_urls: ["https://example.com/c.mp3"],
        },
        costHints: { durationSeconds: 3 },
      }).usd
    ).toBeCloseTo(0.3);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          resolution: "480p",
          reference_video_urls: ["https://example.com/b.mp4"],
        },
        costHints: { durationSeconds: 3, inputDurationSeconds: 4 },
      }).usd
    ).toBeCloseTo(0.5);
  });

  it("fails closed without the lengths the request does not carry", () => {
    const missingSource = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { resolution: "480p" },
    });
    expect(missingSource.usd).toBe(0);
    expect(missingSource.warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining("costHints.durationSeconds"),
      ])
    );

    const missingReference = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        resolution: "480p",
        reference_video_urls: ["https://example.com/b.mp4"],
      },
      costHints: { durationSeconds: 3 },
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
        reference_video_urls: ["https://example.com/b.mp4"],
      },
      costHints: { durationSeconds: 40, inputDurationSeconds: 6 },
    });
    expect(overCap.usd).toBe(0);
    expect(overCap.warnings).toEqual(
      expect.arrayContaining([expect.stringContaining("45 s total")])
    );
  });
});
