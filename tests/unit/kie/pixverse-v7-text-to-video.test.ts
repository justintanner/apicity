import { describe, expect, it } from "vitest";
import {
  CreateTaskRequestSchema,
  PixverseV7QualitySchema,
  PixverseV7TextToVideoRequestSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";

// Contract: https://docs.kie.ai/market/pixverse/v7-text-to-video
// (read 2026-12-15; the free GET /api/v1/models/pixverse-v7/text-to-video/schema
// matches).
const model = "pixverse-v7/text-to-video" as const;
const schema = PixverseV7TextToVideoRequestSchema;
const prompt = "Sunset over a rocky coastline, the camera slowly pushes in.";

const estimate = (input: Record<string, unknown>) =>
  computeEstimate({ provider: "kie", payload: { model, input } });

describe("PixVerse V7 text-to-video", () => {
  it("is the createTask guard for its model id", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(schema);
  });

  it("requires only the prompt", () => {
    expect(schema.safeParse({ model, input: {} }).success).toBe(false);
    expect(schema.safeParse({ model, input: { prompt } }).success).toBe(true);
  });

  it("applies the documented defaults", () => {
    expect(
      CreateTaskRequestSchema.parse({ model, input: { prompt } }).input
    ).toEqual({
      prompt,
      aspect_ratio: "16:9",
      duration: 10,
      quality: "1080p",
      generate_audio_switch: true,
    });
  });

  it("accepts the documented example request", () => {
    expect(
      schema.safeParse({
        model,
        callBackUrl: "https://your-domain.com/api/callback",
        input: {
          prompt,
          aspect_ratio: "16:9",
          duration: 10,
          quality: "1080p",
          generate_audio_switch: true,
        },
      }).success
    ).toBe(true);
  });

  it("bounds the prompt at 1-20,000 characters", () => {
    expect(schema.safeParse({ model, input: { prompt: "" } }).success).toBe(
      false
    );
    expect(
      schema.safeParse({ model, input: { prompt: "x".repeat(20000) } }).success
    ).toBe(true);
    expect(
      schema.safeParse({ model, input: { prompt: "x".repeat(20001) } }).success
    ).toBe(false);
  });

  it("takes 480p, 720p, 1080p and 2k", () => {
    expect(PixverseV7QualitySchema.options).toEqual([
      "480p",
      "720p",
      "1080p",
      "2k",
    ]);
  });

  it.each(["360p", "540p", "2K", "4k"])("rejects quality %s", (quality) => {
    expect(
      schema.safeParse({ model, input: { prompt, quality } }).success
    ).toBe(false);
  });

  it.each([3, 60])("accepts a %d s duration", (duration) => {
    expect(
      schema.safeParse({ model, input: { prompt, duration } }).success
    ).toBe(true);
  });

  it.each([2, 61, 5.5, "10"])("rejects duration %j", (duration) => {
    expect(
      schema.safeParse({ model, input: { prompt, duration } }).success
    ).toBe(false);
  });

  it.each(["16:9", "4:3", "3:2", "21:9", "1:1", "9:16", "3:4", "2:3"])(
    "accepts aspect_ratio %s",
    (aspect_ratio) => {
      expect(
        schema.safeParse({ model, input: { prompt, aspect_ratio } }).success
      ).toBe(true);
    }
  );

  it("rejects an aspect ratio outside the eight", () => {
    expect(
      schema.safeParse({ model, input: { prompt, aspect_ratio: "5:4" } })
        .success
    ).toBe(false);
  });

  it("describes the same fields in modelInputSchemas", () => {
    const fields = modelInputSchemas[model].fields;
    expect(Object.keys(fields)).toEqual([
      "prompt",
      "aspect_ratio",
      "duration",
      "quality",
      "generate_audio_switch",
    ]);
    expect(fields.prompt).toMatchObject({
      required: true,
      minLength: 1,
      maxLength: 20000,
    });
    expect(fields.duration).toMatchObject({
      minimum: 3,
      maximum: 60,
      default: 10,
    });
    expect(fields.quality).toMatchObject({
      enum: ["480p", "720p", "1080p", "2k"],
      default: "1080p",
    });
    expect(fields.generate_audio_switch).toMatchObject({ default: true });
  });

  it("prices the recorded 3 s 480p clip at 21.6 credits ($0.108)", () => {
    const result = estimate({ prompt, quality: "480p", duration: 3 });
    expect(result.usd).toBeCloseTo(0.108, 12);
    expect(result.breakdown?.units).toBe(3);
    expect(result.warnings).toEqual([]);
    expect(result.rateAsOf).toBe("2026-12-15");
  });

  it("prices an omitted quality and duration at the documented 1080p and 10 s", () => {
    const result = estimate({ prompt });
    expect(result.usd).toBeCloseTo(1.42, 12);
    expect(result.breakdown?.units).toBe(10);
    expect(result.warnings).toEqual([]);
  });

  it.each([
    ["480p", 0.036],
    ["720p", 0.071],
    ["1080p", 0.142],
    ["2k", 0.267],
  ])("prices one second at %s at %d USD", (quality, perSecond) => {
    const result = estimate({ prompt, quality, duration: 60 });
    expect(result.usd).toBeCloseTo(perSecond * 60, 12);
    expect(result.warnings).toEqual([]);
  });

  it("charges nothing extra for generated audio", () => {
    const withAudio = estimate({
      prompt,
      quality: "720p",
      duration: 5,
      generate_audio_switch: true,
    });
    const without = estimate({
      prompt,
      quality: "720p",
      duration: 5,
      generate_audio_switch: false,
    });
    expect(withAudio.usd).toBeCloseTo(0.355, 12);
    expect(without.usd).toBe(withAudio.usd);
  });

  it("fails closed on a null duration", () => {
    const result = estimate({ prompt, quality: "480p", duration: null });
    expect(result.usd).toBe(0);
    expect(result.warnings).not.toEqual([]);
  });
});
