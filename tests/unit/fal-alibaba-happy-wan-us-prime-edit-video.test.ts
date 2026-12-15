import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "alibaba/happy-wan/us/prime/edit-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.alibaba.happyWan.us.prime.editVideo.schema;

describe("HappyWan Prime US edit-video", () => {
  it("shares the HappyWan Prime edit-video input contract", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema).toBe(fal.run.alibaba.happyWan.prime.editVideo.schema);
  });

  it("prices like Prime edit-video", () => {
    for (const payload of [
      { resolution: "480p" },
      {
        resolution: "1080p",
        reference_video_urls: ["https://example.com/b.mp4"],
      },
      {},
    ]) {
      const hints = { durationSeconds: 3, inputDurationSeconds: 4 };
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload,
          costHints: hints,
        }).usd
      ).toBe(
        computeEstimate({
          provider: "fal",
          endpoint: "alibaba/happy-wan/prime/edit-video",
          payload,
          costHints: hints,
        }).usd
      );
    }
  });

  it.each([
    ["480p", 0.3264],
    ["720p", 0.672],
    ["1080p", 1.344],
  ] as const)(
    "prices a three-second source and its output at %s at the card's list rates",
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

  it("bills the output at the output rate and the input video at the input rate", () => {
    const estimate = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { resolution: "480p" },
      costHints: { durationSeconds: 3 },
    });
    expect(estimate.breakdown).toMatchObject({
      units: 3,
      unit: "seconds",
      perUnitUsd: 0.068,
    });
    expect(estimate.breakdown?.extraUsd).toBeCloseTo(0.1224);

    // The card's example: a 10 s source edited at 1080p costs $4.48.
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {},
        costHints: { durationSeconds: 10 },
      }).usd
    ).toBeCloseTo(4.48);
  });

  it("bills extra reference videos at the input rate and references images and audio at nothing", () => {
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
    ).toBeCloseTo(0.3264);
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
    ).toBeCloseTo(0.4896);
  });

  it("fails closed without the lengths the request does not carry", () => {
    const missingSource = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { resolution: "480p" },
    });
    expect(missingSource.usd).toBe(0);
    expect(missingSource.warnings).toEqual([
      expect.stringContaining("costHints.durationSeconds"),
    ]);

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
    expect(missingReference.warnings).toEqual([
      expect.stringContaining("at the input rate"),
    ]);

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
    expect(overCap.warnings).toEqual([expect.stringContaining("45 s total")]);

    for (const resolution of ["4k", "constructor"]) {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: { resolution },
          costHints: { durationSeconds: 3 },
        }).usd
      ).toBe(0);
    }
  });
});
