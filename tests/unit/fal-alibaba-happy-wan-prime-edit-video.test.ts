import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "alibaba/happy-wan/prime/edit-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.alibaba.happyWan.prime.editVideo.schema;
const baseInput = {
  prompt: "Convert to claymation.",
  video_url: "https://example.com/a.mp4",
};

describe("HappyWan Prime edit-video", () => {
  it("widens HappyWan edit-video with 4k resolution and optional hdr", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema).not.toBe(fal.run.alibaba.happyWan.editVideo.schema);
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
    ["480p", undefined, 0.3264],
    ["720p", undefined, 0.672],
    ["1080p", undefined, 1.344],
    ["4k", undefined, 2.46],
    ["4k", false, 2.46],
    ["4k", true, 2.7],
  ] as const)(
    "prices a three-second source and its output at %s (hdr=%s) at the card's list rates",
    (resolution, hdr, usd) => {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: {
            resolution,
            ...(hdr === undefined ? {} : { hdr }),
          },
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

    // The card's examples: editing a 5 s source without extra video costs
    // $4.10 at 4K or $4.50 at 4K HDR (both use $0.31/s input), and 10 s at
    // 1080p costs $4.48.
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {},
        costHints: { durationSeconds: 10 },
      }).usd
    ).toBeCloseTo(4.48);
    const edit4k = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { resolution: "4k" },
      costHints: { durationSeconds: 5 },
    });
    expect(edit4k.usd).toBeCloseTo(4.1);
    expect(edit4k.breakdown).toMatchObject({
      units: 5,
      unit: "seconds",
      perUnitUsd: 0.51,
    });
    expect(edit4k.breakdown?.extraUsd).toBeCloseTo(1.55);
    const edit4kHdr = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { resolution: "4k", hdr: true },
      costHints: { durationSeconds: 5 },
    });
    expect(edit4kHdr.usd).toBeCloseTo(4.5);
    expect(edit4kHdr.breakdown).toMatchObject({
      units: 5,
      unit: "seconds",
      perUnitUsd: 0.59,
    });
    expect(edit4kHdr.breakdown?.extraUsd).toBeCloseTo(1.55);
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
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          resolution: "4k",
          hdr: true,
          reference_video_urls: ["https://example.com/b.mp4"],
        },
        costHints: { durationSeconds: 5, inputDurationSeconds: 4 },
      }).usd
    ).toBeCloseTo(5.74);
  });

  it("fails closed without the lengths the request does not carry or invalid hdr/resolution", () => {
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

    for (const payload of [
      { resolution: "8k" },
      { resolution: "constructor" },
      { hdr: true },
      { resolution: "1080p", hdr: true },
      { resolution: "4k", hdr: "yes" },
    ]) {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload,
          costHints: { durationSeconds: 3 },
        }).usd
      ).toBe(0);
    }
  });
});
