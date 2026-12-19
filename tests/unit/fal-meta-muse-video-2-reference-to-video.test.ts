import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "meta/muse-video-2/reference-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.meta.museVideo2.referenceToVideo.schema;
const prompt = "The cat from @Image1 slowly blinks.";
const cat1Url =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";

describe("Meta Muse Video 2 reference-to-video", () => {
  it("uses the registered schema and exposes the model defaults", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema.parse({ prompt })).toEqual({
      prompt,
      duration: 5,
      resolution: "720p",
      aspect_ratio: "16:9",
    });
    expect(
      schema.safeParse({
        prompt,
        duration: 4,
        resolution: "720p",
        reference_image_urls: [cat1Url],
        aspect_ratio: "21:9",
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        prompt,
        duration: 30,
        resolution: "720p",
        reference_image_urls: Array(20).fill(cat1Url),
        reference_audio_urls: Array(5).fill("https://example.com/voice.wav"),
        aspect_ratio: "9:16",
      }).success
    ).toBe(true);
  });

  it.each(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"] as const)(
    "accepts documented aspect ratio %s",
    (aspect_ratio) => {
      expect(schema.safeParse({ prompt, aspect_ratio }).success).toBe(true);
    }
  );

  it.each([
    { prompt: "" },
    { prompt: "a".repeat(32001) },
    { prompt: null },
    { duration: 3 },
    { duration: 31 },
    { duration: 4.5 },
    { resolution: "480p" },
    { resolution: "1080p" },
    { reference_image_urls: null },
    { reference_image_urls: Array(21).fill(cat1Url) },
    { reference_audio_urls: null },
    { reference_audio_urls: Array(6).fill("https://example.com/voice.wav") },
    { aspect_ratio: null },
    { aspect_ratio: "2:1" },
    { aspect_ratio: "auto" },
  ])("rejects values fal's validator rejects", (fields) => {
    expect(schema.safeParse({ prompt, ...fields }).success).toBe(false);
  });

  it("accepts the maximum prompt length (32000 chars)", () => {
    expect(schema.safeParse({ prompt: "a".repeat(32000) }).success).toBe(true);
  });

  it("requires prompt", () => {
    expect(
      schema.safeParse({
        reference_image_urls: [cat1Url],
        duration: 4,
        resolution: "720p",
      }).success
    ).toBe(false);
  });

  it.each([
    [4, 0.32],
    [5, 0.4],
    [10, 0.8],
    [30, 2.4],
  ] as const)(
    "prices %i seconds at 720p at the card's list rate",
    (duration, usd) => {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: {
            prompt,
            reference_image_urls: [cat1Url],
            duration,
            resolution: "720p",
          },
        }).usd
      ).toBeCloseTo(usd, 6);
    }
  );

  it("prices omitted duration and resolution at the schema defaults (5 s, 720p)", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, reference_image_urls: [cat1Url] },
      }).usd
    ).toBeCloseTo(0.4, 6);
  });

  it("fails closed on an unknown resolution", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          prompt,
          reference_image_urls: [cat1Url],
          duration: 4,
          resolution: "1080p",
        },
      }).warnings.length
    ).toBeGreaterThan(0);
  });
});
