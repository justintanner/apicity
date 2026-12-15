import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "alibaba/happy-wan/us/prime/image-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.alibaba.happyWan.us.prime.imageToVideo.schema;

describe("HappyWan Prime US image-to-video", () => {
  it("shares the HappyWan image-to-video input contract", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema).toBe(fal.run.alibaba.happyWan.imageToVideo.schema);
  });

  it.each([
    ["480p", 0.136],
    ["720p", 0.28],
    ["1080p", 0.56],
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
    ).toBeCloseTo(1.4);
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
    ).toBeCloseTo(0.204);
    for (const duration of [1, 2.5, 46]) {
      expect(
        computeEstimate({ provider: "fal", endpoint, payload: { duration } })
          .warnings
      ).toEqual([expect.stringContaining("could not derive units")]);
    }
  });
});
