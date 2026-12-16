import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "blackforestlabs/flux-3.1/fast/text-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.blackforestlabs.flux3p1.fast.textToVideo.schema;
const prompt = "A cat slowly blinks.";

describe("FLUX 3.1 Video Fast text-to-video", () => {
  it("uses the registered schema, the Quality text-to-video input", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema).toBe(
      FAL_ENDPOINT_REQUEST_SCHEMAS["blackforestlabs/flux-3.1/text-to-video"]
    );
    expect(schema.parse({ prompt })).toEqual({
      prompt,
      aspect_ratio: "auto",
      resolution: "720p",
      duration: "auto",
      safety_tolerance: 2,
    });
    expect(
      schema.safeParse({
        prompt,
        aspect_ratio: "9:21",
        resolution: "2160p",
        duration: 20,
        safety_tolerance: 4,
      }).success
    ).toBe(true);
  });

  it.each([
    { prompt: "" },
    { prompt: " \n\t" },
    { prompt: null },
    { duration: 4 },
    { duration: 21 },
    { duration: 5.5 },
    { resolution: "16K" },
    { aspect_ratio: "7:3" },
    { safety_tolerance: -1 },
    { safety_tolerance: 2.5 },
  ])("rejects values fal's validator rejects", (fields) => {
    expect(schema.safeParse({ prompt, ...fields }).success).toBe(false);
  });

  it("requires a prompt", () => {
    expect(schema.safeParse({ resolution: "720p" }).success).toBe(false);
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
          payload: { prompt, resolution, duration: 5 },
        }).usd
      ).toBeCloseTo(usd, 6);
    }
  );

  it("prices below the Quality text-to-video endpoint", () => {
    const payload = { prompt, resolution: "1080p", duration: 10 };
    const fast = computeEstimate({ provider: "fal", endpoint, payload }).usd;
    const quality = computeEstimate({
      provider: "fal",
      endpoint: "blackforestlabs/flux-3.1/text-to-video",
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
        payload: { prompt, duration: 20 },
      }).usd
    ).toBeCloseTo(2.0, 6);
  });

  it("needs a duration hint for the auto default", () => {
    expect(
      computeEstimate({ provider: "fal", endpoint, payload: { prompt } })
        .warnings.length
    ).toBeGreaterThan(0);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, duration: "auto", resolution: "1440p" },
        costHints: { durationSeconds: 8 },
      }).usd
    ).toBeCloseTo(2.08, 6);
  });

  it("fails closed on an unknown resolution", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { prompt, resolution: "480p", duration: 5 },
      }).warnings.length
    ).toBeGreaterThan(0);
  });
});
