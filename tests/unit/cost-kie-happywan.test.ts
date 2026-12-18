import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import evidence from "../fixtures/kie-pricing-evidence/happywan-2026-12-08.json";
import evidence4k from "../fixtures/kie-pricing-evidence/happywan-prime-4k-2026-12-17.json";

// KIE bills HappyWan Video and Video Prime per second by resolution (and
// dynamic_range on Prime's 4K tier; feed and models API read 2026-12-08 for
// Video, 2026-12-17 / re-read 2026-12-18 for Prime 4K, ac-09hrg1). Video bills
// reference_video_urls seconds at the output rate; Prime bills them at a
// separate lower input rate.
const VIDEO = "happywan/video";
const PRIME = "happywan/video-prime";
const CREDIT = 0.005;

const estimate = (
  model: string,
  input: Record<string, unknown>,
  costHints?: Record<string, number>
) =>
  computeEstimate({
    provider: "kie",
    payload: { model, input },
    ...(costHints ? { costHints } : {}),
  });

const rowsOf = <T extends { modelDescription: string }>(
  rows: readonly T[],
  prefix: string
) => rows.filter((row) => row.modelDescription.startsWith(prefix));

const resolutionOf = (description: string) =>
  description.match(/\b(480P|720P|1080P|4K)\b/)![1];

const clip = ["https://example.com/a.mp4"];

describe("kie HappyWan pricing", () => {
  it("holds the dated feed rows and both models API entries", () => {
    expect(evidence.feed.rows).toHaveLength(9);
    expect(evidence4k.feed.rows).toHaveLength(13);
    expect(evidence.models_api.entries.map((entry) => entry.model)).toEqual([
      VIDEO,
      PRIME,
    ]);
    expect(evidence4k.models_api.entries.map((entry) => entry.model)).toEqual([
      VIDEO,
      PRIME,
    ]);
  });

  it.each(rowsOf(evidence.feed.rows, "HappyWan, "))(
    "prices $modelDescription per second",
    (row) => {
      const resolution = resolutionOf(row.modelDescription);
      const result = estimate(VIDEO, { prompt: "x", resolution, duration: 8 });
      expect(result.usd).toBeCloseTo(8 * Number(row.creditPrice) * CREDIT, 12);
      expect(result.usd).toBeCloseTo(8 * Number(row.usdPrice), 12);
      expect(result.breakdown).toEqual({
        units: 8,
        unit: "seconds",
        perUnitUsd: Number(row.usdPrice),
      });
      expect(result.warnings).toEqual([]);
      expect(result.rateAsOf).toBe("2026-12-08");
    }
  );

  it.each(
    rowsOf(evidence4k.feed.rows, "HappyWan Prime, ").filter((row) =>
      row.modelDescription.endsWith("output video")
    )
  )("prices $modelDescription per second", (row) => {
    const resolution = resolutionOf(row.modelDescription);
    const dynamic_range = /\bHDR\b/.test(row.modelDescription) ? "hdr" : "sdr";
    const result = estimate(PRIME, {
      prompt: "x",
      resolution,
      ...(dynamic_range === "hdr" ? { dynamic_range } : {}),
      duration: 8,
    });
    expect(result.usd).toBeCloseTo(8 * Number(row.creditPrice) * CREDIT, 12);
    expect(result.usd).toBeCloseTo(8 * Number(row.usdPrice), 12);
    expect(result.breakdown).toEqual({
      units: 8,
      unit: "seconds",
      perUnitUsd: Number(row.usdPrice),
    });
    expect(result.warnings).toEqual([]);
    expect(result.rateAsOf).toBe("2026-12-18");
  });

  it.each(
    rowsOf(evidence4k.feed.rows, "HappyWan Prime, ").filter((row) =>
      row.modelDescription.endsWith("input video")
    )
  )("prices $modelDescription as reference-video extra per second", (row) => {
    const resolution = resolutionOf(row.modelDescription);
    const dynamic_range = /\bHDR\b/.test(row.modelDescription) ? "hdr" : "sdr";
    const inputPayload = {
      prompt: "x",
      resolution,
      ...(dynamic_range === "hdr" ? { dynamic_range } : {}),
      duration: 2,
      reference_video_urls: clip,
    };
    const withoutRef = estimate(PRIME, {
      prompt: "x",
      resolution,
      ...(dynamic_range === "hdr" ? { dynamic_range } : {}),
      duration: 2,
    });
    const withRef = estimate(PRIME, inputPayload, { inputDurationSeconds: 5 });
    const expectedExtra = 5 * Number(row.creditPrice) * CREDIT;
    expect(expectedExtra).toBeCloseTo(5 * Number(row.usdPrice), 12);
    expect(withRef.breakdown?.extraUsd).toBeCloseTo(expectedExtra, 12);
    expect(withRef.usd).toBeCloseTo(withoutRef.usd + expectedExtra, 12);
    expect(withRef.warnings).toEqual([]);
  });

  it("estimates Prime 4K SDR, 4K HDR, and 4K with reference video seconds", () => {
    // 2 s 4K SDR (omitted dynamic_range and explicit sdr) = 2 * 0.51 = 1.02 USD
    for (const extra of [{}, { dynamic_range: "sdr" }]) {
      const sdr = estimate(PRIME, {
        prompt: "x",
        resolution: "4K",
        duration: 2,
        ...extra,
      });
      expect(sdr.usd).toBeCloseTo(1.02, 12);
      expect(sdr.breakdown).toEqual({
        units: 2,
        unit: "seconds",
        perUnitUsd: 0.51,
      });
      expect(sdr.warnings).toEqual([]);
    }

    // 2 s 4K HDR = 2 * 0.59 = 1.18 USD
    const hdr = estimate(PRIME, {
      prompt: "x",
      resolution: "4K",
      dynamic_range: "hdr",
      duration: 2,
    });
    expect(hdr.usd).toBeCloseTo(1.18, 12);
    expect(hdr.breakdown).toEqual({
      units: 2,
      unit: "seconds",
      perUnitUsd: 0.59,
    });
    expect(hdr.warnings).toEqual([]);

    // 2 s 4K SDR + 5 s reference video = 1.02 + 5 * 0.31 = 2.57 USD
    const sdrWithRef = estimate(
      PRIME,
      {
        prompt: "x",
        resolution: "4K",
        duration: 2,
        reference_video_urls: clip,
      },
      { inputDurationSeconds: 5 }
    );
    expect(sdrWithRef.usd).toBeCloseTo(2.57, 12);
    expect(sdrWithRef.breakdown).toEqual({
      units: 2,
      unit: "seconds",
      perUnitUsd: 0.51,
      extraUsd: 1.55,
    });
    expect(sdrWithRef.warnings).toEqual([]);

    // 2 s 4K HDR + 5 s reference video = 1.18 + 5 * 0.31 = 2.73 USD
    const hdrWithRef = estimate(
      PRIME,
      {
        prompt: "x",
        resolution: "4K",
        dynamic_range: "hdr",
        duration: 2,
        reference_video_urls: clip,
      },
      { inputDurationSeconds: 5 }
    );
    expect(hdrWithRef.usd).toBeCloseTo(2.73, 12);
    expect(hdrWithRef.breakdown).toEqual({
      units: 2,
      unit: "seconds",
      perUnitUsd: 0.59,
      extraUsd: 1.55,
    });
    expect(hdrWithRef.warnings).toEqual([]);

    // Default request stays 1080P SDR (0.28 USD/s)
    const defaultPrime = estimate(PRIME, { prompt: "x", duration: 2 });
    expect(defaultPrime.usd).toBeCloseTo(0.56, 12);
    expect(defaultPrime.warnings).toEqual([]);
  });

  it("fails closed for HDR below 4K, invalid dynamic_range, and 4K on happywan/video", () => {
    for (const resolution of [undefined, "480P", "720P", "1080P"] as const) {
      const below4k = estimate(PRIME, {
        prompt: "x",
        ...(resolution ? { resolution } : {}),
        dynamic_range: "hdr",
        duration: 2,
      });
      expect(below4k.usd).toBe(0);
      expect(below4k.warnings).not.toEqual([]);
    }

    for (const dynamic_range of ["HDR", "dolby", "", true, null]) {
      const badRange = estimate(PRIME, {
        prompt: "x",
        resolution: "4K",
        dynamic_range,
        duration: 2,
      });
      expect(badRange.usd).toBe(0);
      expect(badRange.warnings).not.toEqual([]);
    }

    const plain4k = estimate(VIDEO, {
      prompt: "x",
      resolution: "4K",
      duration: 2,
    });
    expect(plain4k.usd).toBe(0);
    expect(plain4k.warnings).not.toEqual([]);
  });

  it.each([VIDEO, PRIME])(
    "fails %s closed on the model-picked length unless it is declared",
    (model) => {
      for (const input of [{ prompt: "x" }, { prompt: "x", duration: -1 }]) {
        const result = estimate(model, input);
        expect(result.usd).toBe(0);
        expect(result.warnings).not.toEqual([]);
        const declared = estimate(model, input, { durationSeconds: 7 });
        expect(declared.breakdown).toMatchObject({ units: 7 });
        expect(declared.warnings).toEqual([]);
      }
    }
  );

  it.each([VIDEO, PRIME])(
    "fails %s closed on reference clips without their length",
    (model) => {
      const result = estimate(model, {
        prompt: "x",
        duration: 5,
        reference_video_urls: clip,
      });
      expect(result.usd).toBe(0);
      expect(result.warnings).toEqual([
        expect.stringContaining("costHints.inputDurationSeconds"),
      ]);
      const malformed = estimate(model, {
        prompt: "x",
        duration: 5,
        reference_video_urls: "https://example.com/a.mp4",
      });
      expect(malformed.usd).toBe(0);
      expect(malformed.warnings).toEqual([
        expect.stringContaining("is not an array"),
      ]);
    }
  );

  it("dates both entries to their feed anchors", () => {
    expect(PRICING.kie[VIDEO].source).toEqual({
      url: "https://kie.ai/happywan?model=happywan%2Fvideo",
      asOf: "2026-12-08",
    });
    expect(PRICING.kie[PRIME].source).toEqual({
      url: "https://kie.ai/happywan?model=happywan%2Fvideo-prime",
      asOf: "2026-12-18",
    });
  });
});
