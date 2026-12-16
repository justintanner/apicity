import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "alibaba/happy-wan/us/prime/extend-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.alibaba.happyWan.us.prime.extendVideo.schema;

describe("HappyWan Prime US extend-video", () => {
  it("shares the HappyWan Prime extend-video input contract", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema).toBe(fal.run.alibaba.happyWan.prime.extendVideo.schema);
  });

  it("prices like Prime extend-video", () => {
    for (const [payload, hints] of [
      [{ resolution: "480p", duration: 2 }, { inputDurationSeconds: 3 }],
      [
        {
          resolution: "1080p",
          duration: 4,
          reference_video_urls: ["https://example.com/b.mp4"],
        },
        { inputDurationSeconds: 9 },
      ],
      [{ duration: null }, { durationSeconds: 6, inputDurationSeconds: 5 }],
      [{}, { inputDurationSeconds: 10 }],
    ] as const) {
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
          endpoint: "alibaba/happy-wan/prime/extend-video",
          payload,
          costHints: hints,
        }).usd
      );
    }
  });

  it.each([
    ["480p", 0.2584],
    ["720p", 0.532],
    ["1080p", 1.064],
  ] as const)(
    "prices a 2 s extension of a three-second source at %s at the card's list rates",
    (resolution, usd) => {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: { resolution, duration: 2 },
          costHints: { inputDurationSeconds: 3 },
        }).usd
      ).toBeCloseTo(usd);
    }
  );

  it("bills the new segment at the output rate and the input video at the input rate", () => {
    const estimate = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { resolution: "480p", duration: 2 },
      costHints: { inputDurationSeconds: 3 },
    });
    expect(estimate.breakdown).toMatchObject({
      units: 2,
      unit: "seconds",
      perUnitUsd: 0.068,
    });
    expect(estimate.breakdown?.extraUsd).toBeCloseTo(0.1224);

    // The card's example: extending a 10 s source by 5 s at 1080p costs
    // $3.08. 1080p and 5 s are the defaults.
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {},
        costHints: { inputDurationSeconds: 10 },
      }).usd
    ).toBeCloseTo(3.08);
  });

  it("bills extra reference videos at the input rate, and a model-chosen length from the hint", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          resolution: "480p",
          duration: 2,
          reference_video_urls: ["https://example.com/b.mp4"],
        },
        costHints: { inputDurationSeconds: 7 },
      }).usd
    ).toBeCloseTo(0.4216);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { resolution: "480p", duration: null },
        costHints: { durationSeconds: 4, inputDurationSeconds: 3 },
      }).usd
    ).toBeCloseTo(0.3944);
  });

  it("fails closed without the lengths the request does not carry", () => {
    const missingSource = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { resolution: "480p", duration: 2 },
    });
    expect(missingSource.usd).toBe(0);
    expect(missingSource.warnings).toEqual([
      expect.stringContaining("at the input rate"),
    ]);
    expect(missingSource.warnings[0]).toContain(
      "costHints.inputDurationSeconds"
    );

    const chosenLength = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { resolution: "480p", duration: null },
      costHints: { inputDurationSeconds: 3 },
    });
    expect(chosenLength.usd).toBe(0);

    const overCap = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        resolution: "480p",
        duration: 2,
        reference_video_urls: ["https://example.com/b.mp4"],
      },
      costHints: { inputDurationSeconds: 46 },
    });
    expect(overCap.usd).toBe(0);
    expect(overCap.warnings).toEqual([expect.stringContaining("45 s total")]);

    for (const resolution of ["4k", "constructor"]) {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: { resolution, duration: 2 },
          costHints: { inputDurationSeconds: 3 },
        }).usd
      ).toBe(0);
    }
  });
});
