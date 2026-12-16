import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalFlux3p1FastReferenceToVideoRequestSchema,
} from "@apicity/fal/zod";

const endpoint = "blackforestlabs/flux-3.1/fast/reference-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.blackforestlabs.flux3p1.fast.referenceToVideo.schema;
const prompt = "The cat from image 1 slowly blinks.";
const image = "https://example.com/cat.jpg";
const video = "https://example.com/clip.mp4";
const audio = "https://example.com/clip.wav";
const image_urls = [image];
const many = (count: number, url: string) =>
  Array.from({ length: count }, () => url);

describe("FLUX 3.1 Video Fast reference-to-video", () => {
  it("uses the registered schema, the Quality reference-to-video input", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema).toBe(
      FAL_ENDPOINT_REQUEST_SCHEMAS[
        "blackforestlabs/flux-3.1/reference-to-video"
      ]
    );
    expect(schema.parse({ prompt, image_urls })).toEqual({
      prompt,
      image_urls,
      aspect_ratio: "auto",
      resolution: "720p",
      duration: "auto",
      safety_tolerance: 2,
    });
    expect(
      schema.safeParse({
        prompt,
        image_urls: many(8, image),
        video_urls: many(8, video),
        audio_urls: many(8, audio),
        aspect_ratio: "9:21",
        resolution: "2160p",
        duration: 20,
        safety_tolerance: 4,
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        prompt: "Edit video 1 so it rains.",
        video_urls: [video],
        duration: 5,
        safety_tolerance: 0,
      }).success
    ).toBe(true);
  });

  it("lists the fields in the OpenAPI's order", () => {
    expect(
      Object.keys(FalFlux3p1FastReferenceToVideoRequestSchema.shape)
    ).toEqual([
      "prompt",
      "image_urls",
      "video_urls",
      "audio_urls",
      "aspect_ratio",
      "resolution",
      "duration",
      "safety_tolerance",
    ]);
  });

  it.each([
    { prompt: "" },
    { prompt: "   " },
    { prompt: null },
    { image_urls: many(9, image) },
    { image_urls: image },
    { image_urls: null },
    { image_urls: [null] },
    { video_urls: many(9, video) },
    { audio_urls: many(9, audio) },
    { duration: 4 },
    { duration: 21 },
    { duration: 5.5 },
    { resolution: "480p" },
    { resolution: "4K" },
    { aspect_ratio: "7:3" },
    { safety_tolerance: -1 },
    { safety_tolerance: 5 },
    { safety_tolerance: 2.5 },
  ])("rejects values fal's validator rejects", (fields) => {
    expect(schema.safeParse({ prompt, image_urls, ...fields }).success).toBe(
      false
    );
  });

  // fal's validator does not count references across the three lists, so
  // the card's 1-to-8 rule stays prose.
  it("requires a prompt and leaves the reference total to fal", () => {
    expect(schema.safeParse({ image_urls }).success).toBe(false);
    expect(schema.safeParse({ prompt }).success).toBe(true);
    expect(
      schema.safeParse({
        prompt,
        image_urls: many(5, image),
        video_urls: many(4, video),
      }).success
    ).toBe(true);
  });

  it.each([
    ["720p", 0.55],
    ["1080p", 1.05],
    ["1440p", 1.4],
    ["2160p", 2.1],
  ] as const)(
    "prices five seconds at %s at the card's list rate",
    (resolution, usd) => {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: { prompt, image_urls, resolution, duration: 5 },
        }).usd
      ).toBeCloseTo(usd, 6);
    }
  );

  it("prices below the Quality reference-to-video endpoint", () => {
    const payload = { prompt, image_urls, resolution: "1080p", duration: 10 };
    const fast = computeEstimate({ provider: "fal", endpoint, payload }).usd;
    const quality = computeEstimate({
      provider: "fal",
      endpoint: "blackforestlabs/flux-3.1/reference-to-video",
      payload,
    }).usd;
    expect(fast).toBeCloseTo(2.1, 6);
    expect(quality).toBeCloseTo(2.3, 6);
  });

  it("prices an omitted resolution at 720p", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, image_urls, duration: 20 },
      }).usd
    ).toBeCloseTo(2.2, 6);
  });

  it("does not bill the references", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          prompt,
          image_urls: many(4, image),
          video_urls: many(2, video),
          audio_urls: many(2, audio),
          resolution: "1080p",
          duration: 10,
        },
        costHints: { inputDurationSeconds: 40 },
      }).usd
    ).toBeCloseTo(2.1, 6);
  });

  it("needs a duration hint for the auto default", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, image_urls },
      }).warnings.length
    ).toBeGreaterThan(0);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, image_urls, duration: "auto" },
      }).warnings.length
    ).toBeGreaterThan(0);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, image_urls, duration: "auto", resolution: "1440p" },
        costHints: { durationSeconds: 8 },
      }).usd
    ).toBeCloseTo(2.24, 6);
  });

  it("fails closed on an unknown resolution", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, image_urls, resolution: "480p", duration: 5 },
      }).warnings.length
    ).toBeGreaterThan(0);
  });
});
