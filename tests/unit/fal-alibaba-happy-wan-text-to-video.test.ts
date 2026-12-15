import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "alibaba/happy-wan/text-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.alibaba.happyWan.textToVideo.schema;
const prompt = "A cat slowly blinks.";

describe("HappyWan text-to-video", () => {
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
        duration: null,
        aspect_ratio: "9:16",
        audio: false,
      }).success
    ).toBe(true);
    expect(schema.safeParse({ prompt, duration: 45 }).success).toBe(true);
  });

  it("takes no frame inputs", () => {
    expect(
      schema.parse({ prompt, start_image_url: "https://example.com/a.jpg" })
    ).not.toHaveProperty("start_image_url");
  });

  it.each([
    { prompt: "" },
    { prompt: " " },
    { prompt: "a".repeat(25_001) },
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

  it("prices the five-second 1080p default and fails closed on bad durations", () => {
    expect(
      computeEstimate({ provider: "fal", endpoint, payload: {} }).usd
    ).toBeCloseTo(1);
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
