import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import evidence from "../fixtures/kie-pricing-evidence/happywan-2026-12-08.json";

// KIE bills HappyWan Video and Video Prime per second by resolution (feed and
// models API read 2026-12-08, ac-6l0ej0). Video bills the reference_video_urls
// seconds at the output rate; Prime bills them at a separate input rate.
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

const rowsOf = (prefix: string) =>
  evidence.feed.rows.filter((row) => row.modelDescription.startsWith(prefix));

const resolutionOf = (description: string) =>
  description.match(/\b(480P|720P|1080P)\b/)![1];

const clip = ["https://example.com/a.mp4"];

describe("kie HappyWan pricing", () => {
  it("holds the nine feed rows and both models API entries", () => {
    expect(evidence.feed.rows).toHaveLength(9);
    expect(evidence.models_api.entries.map((entry) => entry.model)).toEqual([
      VIDEO,
      PRIME,
    ]);
  });

  it.each(rowsOf("HappyWan, "))(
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
    rowsOf("HappyWan Prime, ").filter((row) =>
      row.modelDescription.endsWith("output video")
    )
  )("prices $modelDescription per second", (row) => {
    const resolution = resolutionOf(row.modelDescription);
    const result = estimate(PRIME, { prompt: "x", resolution, duration: 8 });
    expect(result.usd).toBeCloseTo(8 * Number(row.creditPrice) * CREDIT, 12);
    expect(result.usd).toBeCloseTo(8 * Number(row.usdPrice), 12);
    expect(result.breakdown).toEqual({
      units: 8,
      unit: "seconds",
      perUnitUsd: Number(row.usdPrice),
    });
    expect(result.warnings).toEqual([]);
  });

  it.each(
    rowsOf("HappyWan Prime, ").filter((row) =>
      row.modelDescription.endsWith("input video")
    )
  )("adds $modelDescription per input second", (row) => {
    const resolution = resolutionOf(row.modelDescription);
    const output = evidence.feed.rows.find(
      (candidate) =>
        candidate.modelDescription ===
        `HappyWan Prime, video generation, ${resolution} output video`
    )!;
    const result = estimate(
      PRIME,
      { prompt: "x", resolution, duration: 5, reference_video_urls: clip },
      { inputDurationSeconds: 12 }
    );
    expect(result.usd).toBeCloseTo(
      (5 * Number(output.creditPrice) + 12 * Number(row.creditPrice)) * CREDIT,
      12
    );
    expect(result.breakdown).toMatchObject({
      units: 5,
      perUnitUsd: Number(output.usdPrice),
      extraUsd: expect.closeTo(12 * Number(row.usdPrice), 12),
    });
    expect(result.warnings).toEqual([]);
  });

  it("bills Video's input seconds at the output rate", () => {
    const result = estimate(
      VIDEO,
      {
        prompt: "x",
        resolution: "720P",
        duration: 10,
        reference_video_urls: clip,
        reference_task_type: "extend",
      },
      { inputDurationSeconds: 6 }
    );
    expect(result.usd).toBeCloseTo(16 * 0.1, 12);
    expect(result.breakdown).toMatchObject({ units: 16, perUnitUsd: 0.1 });
  });

  it("defaults to 1080P", () => {
    expect(estimate(VIDEO, { prompt: "x", duration: 4 }).usd).toBeCloseTo(
      4 * 0.2,
      12
    );
    expect(estimate(PRIME, { prompt: "x", duration: 4 }).usd).toBeCloseTo(
      4 * 0.28,
      12
    );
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

  it("ignores reference images and audio, which carry no duration charge", () => {
    const result = estimate(PRIME, {
      prompt: "x",
      resolution: "480P",
      duration: 5,
      reference_image_urls: ["https://example.com/a.png"],
      reference_audio_urls: ["https://example.com/a.mp3"],
    });
    expect(result.usd).toBeCloseTo(5 * 0.068, 12);
    expect(result.warnings).toEqual([]);
  });

  it.each(evidence.recordings)(
    "matches the recorded $model bill of $creditsConsumed credits",
    (recording) => {
      expect(estimate(recording.model, recording.request).usd).toBeCloseTo(
        recording.creditsConsumed * CREDIT,
        12
      );
    }
  );

  it("dates both entries to their feed anchors", () => {
    expect(PRICING.kie[VIDEO].source).toEqual({
      url: "https://kie.ai/happywan?model=happywan%2Fvideo",
      asOf: "2026-12-08",
    });
    expect(PRICING.kie[PRIME].source).toEqual({
      url: "https://kie.ai/happywan?model=happywan%2Fvideo-prime",
      asOf: "2026-12-08",
    });
  });
});
