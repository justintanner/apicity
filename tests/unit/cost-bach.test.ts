import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  computeEstimate,
  estimateEndpoint,
  MODEL_DISPLAY,
  MODEL_SLUGS,
  modelDisplay,
  modelSlug,
  PRICING,
} from "@apicity/cost";
import type { HarEntry } from "../har-data";

const I2V_RECORDING =
  "tests/recordings/bach_1521754127/video-v2-i2v_2226112793/recording.har";

function recordedI2vPayload(): Record<string, unknown> {
  const har = JSON.parse(readFileSync(I2V_RECORDING, "utf8")) as {
    log: { entries: HarEntry[] };
  };
  return JSON.parse(har.log.entries[0]!.request.postData!.text!) as Record<
    string,
    unknown
  >;
}

const quote = (payload: Record<string, unknown>, endpoint?: string) =>
  computeEstimate({
    provider: "bach",
    payload,
    ...(endpoint ? { endpoint } : {}),
  });

const CAT_URL =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";

describe("Bach 1.0 Pro pricing", () => {
  it("prices the recorded 5 s 480p i2v create at 0.15 USD matching usage.video_output", () => {
    const payload = recordedI2vPayload();
    expect(payload).toMatchObject({
      model_name: "Bach-1.0-Pro",
      input: {
        task: "i2v",
        duration: 5,
        resolution: "480p",
      },
    });
    const estimate = quote(payload);
    expect(estimate.warnings).toEqual([]);
    expect(estimate.breakdown.units).toBe(5);
    expect(estimate.usd).toBeCloseTo(0.15, 9);
  });

  it("prices all three models at 0.03 / 0.12 / 0.24 USD/s by resolution", () => {
    for (const model of [
      "Bach-1.0-Pro",
      "Bach-1.0-Pro-Ads",
      "Bach-1.0-Pro-Film",
    ]) {
      const base = {
        model_name: model,
        input: { task: "t2v", prompt: "A quiet coastal road at dusk." },
      };
      // Defaults: duration 5 s, resolution 1080p -> 5 * 0.12 = 0.60
      const def = quote(base);
      expect(def.warnings, model).toEqual([]);
      expect(def.usd, model).toBeCloseTo(0.6, 9);
      expect(def.rateAsOf, model).toBe("2026-12-27");

      expect(
        quote({
          ...base,
          input: { ...base.input, duration: 5, resolution: "480p" },
        }).usd
      ).toBeCloseTo(0.15, 9);
      expect(
        quote({
          ...base,
          input: { ...base.input, duration: 10, resolution: "1080p" },
        }).usd
      ).toBeCloseTo(1.2, 9);
      expect(
        quote({
          ...base,
          input: { ...base.input, duration: 10, resolution: "4k" },
        }).usd
      ).toBeCloseTo(2.4, 9);
    }
  });

  it("defaults omitted model_name to Bach-1.0-Pro and matches model_name case-insensitively", () => {
    const omitted = quote({
      input: {
        task: "i2v",
        prompt: "The cat slowly blinks.",
        duration: 5,
        resolution: "480p",
        image_url: CAT_URL,
      },
    });
    expect(omitted.warnings).toEqual([]);
    expect(omitted.usd).toBeCloseTo(0.15, 9);

    const lower = quote({
      model_name: "bach-1.0-pro-film",
      input: {
        task: "t2v",
        prompt: "A quiet road.",
        duration: 5,
        resolution: "480p",
      },
    });
    expect(lower.warnings).toEqual([]);
    expect(lower.usd).toBeCloseTo(0.15, 9);
  });

  it("rounds decimal output duration up to whole seconds", () => {
    const t2v = quote({
      model_name: "Bach-1.0-Pro",
      input: {
        task: "t2v",
        prompt: "A cat",
        duration: 5.1,
        resolution: "480p",
      },
    });
    expect(t2v.warnings).toEqual([]);
    expect(t2v.breakdown.units).toBe(6);
    expect(t2v.usd).toBeCloseTo(0.18, 9);

    const i2v = quote({
      model_name: "Bach-1.0-Pro",
      input: {
        task: "i2v",
        prompt: "The cat slowly blinks.",
        duration: 6.01,
        resolution: "1080p",
        image_url: CAT_URL,
      },
    });
    expect(i2v.warnings).toEqual([]);
    expect(i2v.breakdown.units).toBe(7);
    expect(i2v.usd).toBeCloseTo(0.84, 9);

    const r2vImageOnly = quote({
      model_name: "Bach-1.0-Pro",
      input: {
        task: "r2v",
        prompt: "Animate @Image1 with @Audio1.",
        duration: 4.2,
        resolution: "480p",
        reference_inputs: [
          { type: "image", url: CAT_URL },
          { type: "audio", url: "https://example.com/ref.mp3", start_time: 0 },
        ],
      },
    });
    expect(r2vImageOnly.warnings).toEqual([]);
    expect(r2vImageOnly.breakdown.units).toBe(5);
    expect(r2vImageOnly.usd).toBeCloseTo(0.15, 9);
  });

  it("fails closed on reference videos, edit mode, unknown resolutions, unknown models, or out-of-range durations", () => {
    const cases: Array<[string, Record<string, unknown>]> = [
      ["missing input", { model_name: "Bach-1.0-Pro" }],
      [
        "unknown model",
        {
          model_name: "Bach-2.0-Pro",
          input: { task: "t2v", prompt: "A cat", duration: 5 },
        },
      ],
      [
        "non-string model_name",
        {
          model_name: 123,
          input: { task: "t2v", prompt: "A cat", duration: 5 },
        },
      ],
      [
        "unknown resolution (720p)",
        {
          model_name: "Bach-1.0-Pro",
          input: {
            task: "t2v",
            prompt: "A cat",
            duration: 5,
            resolution: "720p",
          },
        },
      ],
      [
        "unknown resolution (bogus)",
        {
          model_name: "Bach-1.0-Pro",
          input: {
            task: "t2v",
            prompt: "A cat",
            duration: 5,
            resolution: "bogus",
          },
        },
      ],
      [
        "r2v with reference video",
        {
          model_name: "Bach-1.0-Pro",
          input: {
            task: "r2v",
            prompt: "Follow @Video1.",
            duration: 10,
            resolution: "1080p",
            reference_inputs: [
              { type: "video", url: "https://example.com/ref.mp4" },
            ],
          },
        },
      ],
      [
        "task_mode edit",
        {
          model_name: "Bach-1.0-Pro",
          input: {
            task: "r2v",
            task_mode: "edit",
            prompt: "Replace sky in @Video1.",
            resolution: "480p",
            reference_inputs: [
              { type: "video", url: "https://example.com/ref.mp4" },
            ],
          },
        },
      ],
      [
        "r2v audio-only",
        {
          model_name: "Bach-1.0-Pro",
          input: {
            task: "r2v",
            prompt: "Follow @Audio1.",
            duration: 5,
            reference_inputs: [
              { type: "audio", url: "https://example.com/ref.mp3" },
            ],
          },
        },
      ],
      [
        "t2v duration below 5",
        {
          model_name: "Bach-1.0-Pro",
          input: { task: "t2v", prompt: "A cat", duration: 4 },
        },
      ],
      [
        "i2v duration above 16",
        {
          model_name: "Bach-1.0-Pro",
          input: {
            task: "i2v",
            prompt: "A cat",
            duration: 17,
            image_url: CAT_URL,
          },
        },
      ],
      [
        "r2v duration below 4",
        {
          model_name: "Bach-1.0-Pro",
          input: {
            task: "r2v",
            prompt: "A cat",
            duration: 3.5,
            reference_inputs: [{ type: "image", url: CAT_URL }],
          },
        },
      ],
      [
        "r2v duration above 30",
        {
          model_name: "Bach-1.0-Pro",
          input: {
            task: "r2v",
            prompt: "A cat",
            duration: 31,
            reference_inputs: [{ type: "image", url: CAT_URL }],
          },
        },
      ],
    ];

    for (const [label, payload] of cases) {
      const estimate = quote(payload);
      expect(estimate.usd, label).toBe(0);
      expect(estimate.warnings.length, label).toBeGreaterThan(0);
    }
  });

  it("classifies endpoints: create metered, query free", () => {
    const create = estimateEndpoint({
      provider: "bach",
      method: "POST",
      dotPath: "api.vdr.video.v2",
      payload: {
        model_name: "Bach-1.0-Pro",
        input: {
          task: "i2v",
          prompt: "The cat slowly blinks.",
          duration: 5,
          resolution: "480p",
          image_url: CAT_URL,
        },
      },
    });
    expect(create).toMatchObject({
      status: "priced",
      billing: { kind: "metered", unit: "seconds" },
    });
    expect(create.usd).toBeCloseTo(0.15, 9);

    const query = estimateEndpoint({
      provider: "bach",
      method: "GET",
      dotPath: "api.vdr.video.v2.retrieve",
      payload: {},
    });
    expect(query).toMatchObject({
      status: "zero",
      usd: 0,
      billing: { kind: "free" },
    });
  });

  it("registers slugs and display names for every Bach pricing entry", () => {
    expect(Object.keys(MODEL_SLUGS.bach).sort()).toEqual(
      Object.keys(PRICING.bach).sort()
    );
    expect(Object.keys(MODEL_DISPLAY.bach).sort()).toEqual(
      Object.keys(PRICING.bach).sort()
    );
    expect(modelSlug("bach", "Bach-1.0-Pro")).toBe("bach1p0pro");
    expect(modelDisplay("bach", "Bach-1.0-Pro")).toBe("Bach 1.0 Pro");
    expect(modelSlug("bach", "Bach-1.0-Pro-Ads")).toBe("bach1p0proads");
    expect(modelDisplay("bach", "Bach-1.0-Pro-Ads")).toBe("Bach 1.0 Pro Ads");
    expect(modelSlug("bach", "Bach-1.0-Pro-Film")).toBe("bach1p0profilm");
    expect(modelDisplay("bach", "Bach-1.0-Pro-Film")).toBe("Bach 1.0 Pro Film");
  });
});
