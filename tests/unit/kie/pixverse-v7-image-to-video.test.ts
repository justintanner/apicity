import { describe, expect, it } from "vitest";
import {
  CreateTaskRequestSchema,
  PixverseV7ImageToVideoRequestSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";

// Contract: https://docs.kie.ai/market/pixverse/v7-image-to-video
// (read 2026-12-16; the free GET /api/v1/models/pixverse-v7/image-to-video/schema
// matches).
const model = "pixverse-v7/image-to-video" as const;
const schema = PixverseV7ImageToVideoRequestSchema;
const image_urls = ["https://example.com/input-image.png"];

const estimate = (input: Record<string, unknown>) =>
  computeEstimate({ provider: "kie", payload: { model, input } });

describe("PixVerse V7 image-to-video", () => {
  it("is the createTask guard for its model id", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(schema);
  });

  it("requires only the image", () => {
    expect(schema.safeParse({ model, input: {} }).success).toBe(false);
    expect(
      schema.safeParse({ model, input: { prompt: "A cat blinks." } }).success
    ).toBe(false);
    expect(schema.safeParse({ model, input: { image_urls } }).success).toBe(
      true
    );
  });

  it("applies the documented defaults", () => {
    expect(
      CreateTaskRequestSchema.parse({ model, input: { image_urls } }).input
    ).toEqual({
      image_urls,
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
          image_urls,
          prompt:
            "The camera slowly pushes in as the person turns to look out of the window.",
          duration: 10,
          quality: "1080p",
          generate_audio_switch: true,
        },
      }).success
    ).toBe(true);
  });

  it("takes exactly one image URL", () => {
    expect(schema.safeParse({ model, input: { image_urls: [] } }).success).toBe(
      false
    );
    expect(
      schema.safeParse({
        model,
        input: { image_urls: [...image_urls, ...image_urls] },
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({ model, input: { image_urls: ["not a url"] } }).success
    ).toBe(false);
  });

  it("bounds the optional prompt at 20,000 characters", () => {
    expect(
      schema.safeParse({
        model,
        input: { image_urls, prompt: "x".repeat(20000) },
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        model,
        input: { image_urls, prompt: "x".repeat(20001) },
      }).success
    ).toBe(false);
  });

  it("refuses aspect_ratio, which follows the image", () => {
    const result = schema.safeParse({
      model,
      input: { image_urls, aspect_ratio: "16:9" },
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(
      /takes its aspect ratio from the source image/
    );
  });

  it.each(["480p", "720p", "1080p", "2k"])("accepts quality %s", (quality) => {
    expect(
      schema.safeParse({ model, input: { image_urls, quality } }).success
    ).toBe(true);
  });

  it.each(["360p", "540p", "2K", "4k"])("rejects quality %s", (quality) => {
    expect(
      schema.safeParse({ model, input: { image_urls, quality } }).success
    ).toBe(false);
  });

  it.each([3, 60])("accepts a %d s duration", (duration) => {
    expect(
      schema.safeParse({ model, input: { image_urls, duration } }).success
    ).toBe(true);
  });

  it.each([2, 61, 5.5, "10"])("rejects duration %j", (duration) => {
    expect(
      schema.safeParse({ model, input: { image_urls, duration } }).success
    ).toBe(false);
  });

  it("describes the same fields in modelInputSchemas", () => {
    const fields = modelInputSchemas[model].fields;
    expect(Object.keys(fields)).toEqual([
      "image_urls",
      "prompt",
      "duration",
      "quality",
      "generate_audio_switch",
    ]);
    expect(fields.image_urls).toMatchObject({
      required: true,
      minItems: 1,
      maxItems: 1,
    });
    expect(fields.prompt).toMatchObject({ maxLength: 20000 });
    expect(fields.prompt.required).toBeUndefined();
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
    const result = estimate({ image_urls, quality: "480p", duration: 3 });
    expect(result.usd).toBeCloseTo(0.108, 12);
    expect(result.breakdown?.units).toBe(3);
    expect(result.warnings).toEqual([]);
    expect(result.rateAsOf).toBe("2026-12-16");
  });

  it("prices an omitted quality and duration at the documented 1080p and 10 s", () => {
    const result = estimate({ image_urls });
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
    const result = estimate({ image_urls, quality, duration: 60 });
    expect(result.usd).toBeCloseTo(perSecond * 60, 12);
    expect(result.warnings).toEqual([]);
  });

  it("charges nothing extra for generated audio or a prompt", () => {
    const withAudio = estimate({
      image_urls,
      prompt: "The cat slowly blinks.",
      quality: "720p",
      duration: 5,
      generate_audio_switch: true,
    });
    const bare = estimate({
      image_urls,
      quality: "720p",
      duration: 5,
      generate_audio_switch: false,
    });
    expect(withAudio.usd).toBeCloseTo(0.355, 12);
    expect(bare.usd).toBe(withAudio.usd);
  });

  it("fails closed on a null duration", () => {
    const result = estimate({ image_urls, quality: "480p", duration: null });
    expect(result.usd).toBe(0);
    expect(result.warnings).not.toEqual([]);
  });
});
