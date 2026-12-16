import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "alibaba/happy-wan/prime/extend-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.alibaba.happyWan.prime.extendVideo.schema;
const baseInput = {
  prompt: "Continue the shot.",
  video_url: "https://example.com/a.mp4",
};

describe("HappyWan Prime extend-video", () => {
  it("widens HappyWan extend-video with 4k resolution and optional hdr", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema).not.toBe(fal.run.alibaba.happyWan.extendVideo.schema);
    expect(schema.parse(baseInput)).toMatchObject({
      resolution: "1080p",
      hdr: false,
    });
    expect(
      schema.parse({ ...baseInput, resolution: "4k", hdr: true })
    ).toMatchObject({ resolution: "4k", hdr: true });
    for (const fields of [
      { hdr: true },
      { resolution: "480p", hdr: true },
      { resolution: "720p", hdr: true },
      { resolution: "1080p", hdr: true },
    ]) {
      const parsed = schema.safeParse({ ...baseInput, ...fields });
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(parsed.error.issues[0]).toMatchObject({
          path: ["hdr"],
          message: "hdr requires resolution 4k",
        });
      }
    }
  });

  it.each([
    ["480p", undefined, 0.2584],
    ["720p", undefined, 0.532],
    ["1080p", undefined, 1.064],
    ["4k", undefined, 1.95],
    ["4k", false, 1.95],
    ["4k", true, 2.11],
  ] as const)(
    "prices a 2 s extension of a three-second source at %s (hdr=%s) at the card's list rates",
    (resolution, hdr, usd) => {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: {
            resolution,
            duration: 2,
            ...(hdr === undefined ? {} : { hdr }),
          },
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

    // The card's examples: extending a 10 s source by 5 s costs $3.08 at
    // 1080p, $5.65 at 4K, or $6.05 at 4K HDR ($0.31/s input at both).
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {},
        costHints: { inputDurationSeconds: 10 },
      }).usd
    ).toBeCloseTo(3.08);
    const extend4k = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { resolution: "4k" },
      costHints: { inputDurationSeconds: 10 },
    });
    expect(extend4k.usd).toBeCloseTo(5.65);
    expect(extend4k.breakdown).toMatchObject({
      units: 5,
      unit: "seconds",
      perUnitUsd: 0.51,
    });
    expect(extend4k.breakdown?.extraUsd).toBeCloseTo(3.1);
    const extend4kHdr = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { resolution: "4k", hdr: true },
      costHints: { inputDurationSeconds: 10 },
    });
    expect(extend4kHdr.usd).toBeCloseTo(6.05);
    expect(extend4kHdr.breakdown).toMatchObject({
      units: 5,
      unit: "seconds",
      perUnitUsd: 0.59,
    });
    expect(extend4kHdr.breakdown?.extraUsd).toBeCloseTo(3.1);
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

  it("fails closed without the lengths the request does not carry or invalid hdr/resolution", () => {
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

    for (const payload of [
      { resolution: "8k", duration: 2 },
      { resolution: "constructor", duration: 2 },
      { hdr: true, duration: 2 },
      { resolution: "1080p", hdr: true, duration: 2 },
      { resolution: "4k", hdr: "yes", duration: 2 },
    ]) {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload,
          costHints: { inputDurationSeconds: 3 },
        }).usd
      ).toBe(0);
    }
  });
});
