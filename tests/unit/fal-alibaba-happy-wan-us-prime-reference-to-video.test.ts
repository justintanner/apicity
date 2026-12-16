import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "alibaba/happy-wan/us/prime/reference-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.alibaba.happyWan.us.prime.referenceToVideo.schema;
const url = (n: number, ext: string) =>
  Array.from({ length: n }, (_, i) => `https://example.com/${i}.${ext}`);

describe("HappyWan Prime US reference-to-video", () => {
  it("shares the HappyWan reference-to-video input contract", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema).toBe(fal.run.alibaba.happyWan.referenceToVideo.schema);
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

  it("prices the five-second 1080p default, with reference images and audio free", () => {
    expect(
      computeEstimate({ provider: "fal", endpoint, payload: {} }).usd
    ).toBeCloseTo(1.4);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          reference_image_urls: url(3, "jpg"),
          reference_audio_urls: url(2, "mp3"),
        },
      }).usd
    ).toBeCloseTo(1.4);
  });

  it("adds every reference video second at the input rate", () => {
    const estimate = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        resolution: "480p",
        duration: 2,
        reference_video_urls: url(2, "mp4"),
      },
      costHints: { inputDurationSeconds: 3 },
    });
    expect(estimate.usd).toBeCloseTo(0.2584);
    expect(estimate.breakdown).toMatchObject({
      units: 2,
      unit: "seconds",
      perUnitUsd: 0.068,
    });
    expect(estimate.breakdown?.extraUsd).toBeCloseTo(0.1224);
    expect(estimate.warnings).toEqual([]);

    // The card's worked example: five output seconds with five seconds of
    // reference video cost $1.12 at 720p.
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          resolution: "720p",
          reference_video_urls: url(1, "mp4"),
        },
        costHints: { inputDurationSeconds: 5 },
      }).usd
    ).toBeCloseTo(1.12);
  });

  it("fails closed without the lengths the request does not carry", () => {
    const missingReference = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        resolution: "480p",
        duration: 2,
        reference_video_urls: url(1, "mp4"),
      },
    });
    expect(missingReference.usd).toBe(0);
    expect(missingReference.warnings).toEqual([
      expect.stringContaining(
        "at the input rate; pass their total in costHints.inputDurationSeconds"
      ),
    ]);

    const overCap = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        resolution: "480p",
        duration: 2,
        reference_video_urls: url(2, "mp4"),
      },
      costHints: { inputDurationSeconds: 46 },
    });
    expect(overCap.usd).toBe(0);
    expect(overCap.warnings).toEqual([expect.stringContaining("45 s total")]);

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
