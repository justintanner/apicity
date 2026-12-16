import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalFlux3p1FastImageToVideoRequestSchema,
} from "@apicity/fal/zod";

const endpoint = "blackforestlabs/flux-3.1/fast/image-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.blackforestlabs.flux3p1.fast.imageToVideo.schema;
const prompt = "The cat slowly blinks.";
const image_url = "https://example.com/cat.jpg";

describe("FLUX 3.1 Video Fast image-to-video", () => {
  it("uses the registered schema, the Quality image-to-video input", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema).toBe(
      FAL_ENDPOINT_REQUEST_SCHEMAS["blackforestlabs/flux-3.1/image-to-video"]
    );
    expect(schema.parse({ prompt, image_url })).toEqual({
      prompt,
      image_url,
      aspect_ratio: "auto",
      resolution: "720p",
      duration: "auto",
      safety_tolerance: 2,
    });
    expect(
      schema.safeParse({
        prompt,
        image_url,
        aspect_ratio: "9:21",
        resolution: "2160p",
        duration: 20,
        safety_tolerance: 4,
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        prompt,
        image_url: "data:image/png;base64,iVBORw0KGgo=",
        duration: 5,
        safety_tolerance: 0,
      }).success
    ).toBe(true);
  });

  it("lists the fields in the OpenAPI's order", () => {
    expect(Object.keys(FalFlux3p1FastImageToVideoRequestSchema.shape)).toEqual([
      "prompt",
      "image_url",
      "aspect_ratio",
      "resolution",
      "duration",
      "safety_tolerance",
    ]);
  });

  it.each([
    { prompt: "" },
    { prompt: " \n\t" },
    { prompt: null },
    { image_url: null },
    { image_url: [image_url] },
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
    expect(schema.safeParse({ prompt, image_url, ...fields }).success).toBe(
      false
    );
  });

  it("requires a prompt and an opening image", () => {
    expect(schema.safeParse({ image_url }).success).toBe(false);
    expect(schema.safeParse({ prompt }).success).toBe(false);
  });

  it.each([
    ["720p", 0.5],
    ["1080p", 1.0],
    ["1440p", 1.3],
    ["2160p", 1.95],
  ] as const)(
    "prices five seconds at %s at the card's list rate",
    (resolution, usd) => {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: { prompt, image_url, resolution, duration: 5 },
        }).usd
      ).toBeCloseTo(usd, 6);
    }
  );

  it("prices below the Quality image-to-video endpoint", () => {
    const payload = { prompt, image_url, resolution: "1080p", duration: 10 };
    const fast = computeEstimate({ provider: "fal", endpoint, payload }).usd;
    const quality = computeEstimate({
      provider: "fal",
      endpoint: "blackforestlabs/flux-3.1/image-to-video",
      payload,
    }).usd;
    expect(fast).toBeCloseTo(2.0, 6);
    expect(quality).toBeCloseTo(2.2, 6);
  });

  it("prices an omitted resolution at 720p", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, image_url, duration: 20 },
      }).usd
    ).toBeCloseTo(2.0, 6);
  });

  it("needs a duration hint for the auto default", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, image_url },
      }).warnings.length
    ).toBeGreaterThan(0);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, image_url, duration: "auto" },
      }).warnings.length
    ).toBeGreaterThan(0);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, image_url, duration: "auto", resolution: "1440p" },
        costHints: { durationSeconds: 8 },
      }).usd
    ).toBeCloseTo(2.08, 6);
  });

  it("fails closed on an unknown resolution", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, image_url, resolution: "480p", duration: 5 },
      }).warnings.length
    ).toBeGreaterThan(0);
  });
});
