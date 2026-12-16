import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "alibaba/happy-wan/prime/reference-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.alibaba.happyWan.prime.referenceToVideo.schema;
const prompt = "Image 1 waves at the camera.";
const url = (n: number, ext: string) =>
  Array.from({ length: n }, (_, i) => `https://example.com/${i}.${ext}`);

describe("HappyWan Prime reference-to-video", () => {
  it("widens HappyWan reference-to-video with 4k resolution and optional hdr", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema).not.toBe(fal.run.alibaba.happyWan.referenceToVideo.schema);
    expect(schema.parse({ prompt })).toMatchObject({
      resolution: "1080p",
      hdr: false,
    });
    expect(schema.parse({ prompt, resolution: "4k", hdr: true })).toMatchObject(
      { resolution: "4k", hdr: true }
    );
    for (const fields of [
      { hdr: true },
      { resolution: "480p", hdr: true },
      { resolution: "720p", hdr: true },
      { resolution: "1080p", hdr: true },
    ]) {
      const parsed = schema.safeParse({ prompt, ...fields });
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
    ["480p", undefined, 0.136],
    ["720p", undefined, 0.28],
    ["1080p", undefined, 0.56],
    ["4k", undefined, 1.02],
    ["4k", false, 1.02],
    ["4k", true, 1.18],
  ] as const)(
    "prices two seconds at %s (hdr=%s) at the card's list rate",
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

    // The card's worked examples: 5 s output with 5 s reference video costs
    // $1.12 at 720p, $4.10 at 4K, and $4.50 at 4K HDR ($0.31/s input at both).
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
    const ref4k = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        resolution: "4k",
        reference_video_urls: url(1, "mp4"),
      },
      costHints: { inputDurationSeconds: 5 },
    });
    expect(ref4k.usd).toBeCloseTo(4.1);
    expect(ref4k.breakdown).toMatchObject({
      units: 5,
      unit: "seconds",
      perUnitUsd: 0.51,
    });
    expect(ref4k.breakdown?.extraUsd).toBeCloseTo(1.55);
    const ref4kHdr = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        resolution: "4k",
        hdr: true,
        reference_video_urls: url(1, "mp4"),
      },
      costHints: { inputDurationSeconds: 5 },
    });
    expect(ref4kHdr.usd).toBeCloseTo(4.5);
    expect(ref4kHdr.breakdown).toMatchObject({
      units: 5,
      unit: "seconds",
      perUnitUsd: 0.59,
    });
    expect(ref4kHdr.breakdown?.extraUsd).toBeCloseTo(1.55);
  });

  it("fails closed without the lengths the request does not carry or invalid hdr/resolution", () => {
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
    for (const payload of [
      { hdr: true },
      { resolution: "1080p", hdr: true },
      { resolution: "4k", hdr: "yes" },
      { resolution: "8k" },
    ]) {
      expect(computeEstimate({ provider: "fal", endpoint, payload }).usd).toBe(
        0
      );
    }
  });
});
