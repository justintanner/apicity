import { describe, expect, it } from "vitest";
import {
  KieMediaModelSchema,
  Ltx25FastTextToVideoInputSchema,
  Ltx25FastTextToVideoRequestSchema,
} from "../../packages/provider/kie/src/zod";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

// LTX 2.5 Fast text-to-video, from
// https://docs.kie.ai/market/ltx/2-5-fast-text-to-video as read on 2026-11-19
// and re-read on 2026-11-20 (ac-ujmlmh).
const model = "ltx/2-5-fast-text-to-video";

const parse = (input: Record<string, unknown>) =>
  Ltx25FastTextToVideoRequestSchema.safeParse({ model, input });

describe("LTX 2.5 Fast text-to-video request schema", () => {
  it("does not admit other ltx/ ids: the family is enum-only", () => {
    for (const id of [
      "ltx/2-5-fast-text-to-vide",
      "ltx/3-0-fast-text-to-video",
    ])
      expect(KieMediaModelSchema.safeParse(id).success).toBe(false);
  });

  it.each(["480p", "4k", "1440P"])("rejects resolution %s", (resolution) => {
    expect(parse({ prompt: "x", resolution }).success).toBe(false);
  });

  it.each([30, 60, 0, "24", 24.5])("rejects fps %j", (fps) => {
    expect(parse({ prompt: "x", fps }).success).toBe(false);
  });

  it.each([4, 5, 7, 22, 9.5, "10"])("rejects duration %j", (duration) => {
    expect(parse({ prompt: "x", duration }).success).toBe(false);
  });

  it.each(["4:3", "21:9", "auto"])(
    "rejects aspect_ratio %s",
    (aspect_ratio) => {
      expect(parse({ prompt: "x", aspect_ratio }).success).toBe(false);
    }
  );

  it.each([-1, 2147483648, 1.5, "7"])("rejects seed %j", (seed) => {
    expect(parse({ prompt: "x", seed }).success).toBe(false);
  });

  it("keeps the input a plain object with the documented fields", () => {
    expect(Object.keys(Ltx25FastTextToVideoInputSchema.shape).sort()).toEqual([
      "aspect_ratio",
      "duration",
      "fps",
      "prompt",
      "resolution",
      "seed",
    ]);
  });
});

describe("LTX 2.5 Fast text-to-video descriptor", () => {
  const fields = modelInputSchemas[model].fields;

  it("describes every schema field, with the documented enums and defaults", () => {
    expect(modelInputSchemas[model].type).toBe("video");
    expect(Object.keys(fields).sort()).toEqual(
      Object.keys(Ltx25FastTextToVideoInputSchema.shape).sort()
    );
    expect(fields.prompt).toMatchObject({
      type: "string",
      required: true,
      minLength: 1,
      maxLength: 5000,
    });
    expect(fields.resolution).toMatchObject({
      type: "string",
      enum: ["720p", "1080p", "1440p"],
      default: "1080p",
    });
    expect(fields.fps).toMatchObject({
      type: "integer",
      enum: [24, 25, 48, 50],
      default: 24,
    });
    expect(fields.duration).toMatchObject({
      type: "integer",
      enum: [6, 8, 10, 12, 14, 16, 18, 20],
      default: 10,
    });
    expect(fields.aspect_ratio).toMatchObject({
      type: "string",
      enum: ["16:9", "9:16", "1:1", "3:2", "2:3"],
      default: "16:9",
    });
    expect(fields.seed).toMatchObject({
      type: "integer",
      minimum: 0,
      maximum: 2147483647,
    });
  });
});
