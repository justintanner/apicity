import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "meta/muse-video-2/image-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.meta.museVideo2.imageToVideo.schema;
const prompt = "The cat slowly blinks.";
const image_url =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";

describe("Meta Muse Video 2 image-to-video", () => {
  it("uses the registered schema and exposes the model defaults", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema.parse({ prompt, image_url })).toEqual({
      prompt,
      image_url,
      duration: 5,
      resolution: "720p",
    });
    expect(
      schema.safeParse({
        prompt,
        image_url,
        duration: 4,
        resolution: "720p",
        aspect_ratio: "21:9",
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        prompt,
        image_url,
        duration: 30,
        resolution: "720p",
        aspect_ratio: null,
      }).success
    ).toBe(true);
  });

  it.each(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"] as const)(
    "accepts documented aspect ratio %s",
    (aspect_ratio) => {
      expect(
        schema.safeParse({ prompt, image_url, aspect_ratio }).success
      ).toBe(true);
    }
  );

  it.each([
    { prompt: "" },
    { prompt: "a".repeat(31965) },
    { prompt: null },
    { image_url: null },
    { duration: 3 },
    { duration: 31 },
    { duration: 4.5 },
    { resolution: "480p" },
    { resolution: "1080p" },
    { aspect_ratio: "2:1" },
    { aspect_ratio: "auto" },
  ])("rejects values fal's validator rejects", (fields) => {
    expect(schema.safeParse({ prompt, image_url, ...fields }).success).toBe(
      false
    );
  });

  it("accepts the maximum prompt length (31964 chars)", () => {
    expect(
      schema.safeParse({ prompt: "a".repeat(31964), image_url }).success
    ).toBe(true);
  });

  it("requires prompt and image_url", () => {
    expect(
      schema.safeParse({ image_url, duration: 4, resolution: "720p" }).success
    ).toBe(false);
    expect(
      schema.safeParse({ prompt, duration: 4, resolution: "720p" }).success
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
          payload: { prompt, image_url, duration, resolution: "720p" },
        }).usd
      ).toBeCloseTo(usd, 6);
    }
  );

  it("prices omitted duration and resolution at the schema defaults (5 s, 720p)", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, image_url },
      }).usd
    ).toBeCloseTo(0.4, 6);
  });

  it("fails closed on an unknown resolution", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, image_url, duration: 4, resolution: "1080p" },
      }).warnings.length
    ).toBeGreaterThan(0);
  });
});
