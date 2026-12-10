import { describe, expect, it } from "vitest";
import {
  Ltx25FastImageToVideoInputSchema,
  Ltx25FastImageToVideoRequestSchema,
} from "../../packages/provider/kie/src/zod";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

// LTX 2.5 Fast image-to-video, from
// https://docs.kie.ai/market/ltx/2-5-fast-image-to-video as read on 2026-11-19
// and re-read on 2026-11-20 (ac-ey3b9p).
const model = "ltx/2-5-fast-image-to-video";
const image_url = "https://example.com/cat.jpg";

const parse = (input: Record<string, unknown>) =>
  Ltx25FastImageToVideoRequestSchema.safeParse({ model, input });

describe("LTX 2.5 Fast image-to-video request schema", () => {
  it.each(["480p", "4k"])("rejects resolution %s", (resolution) => {
    expect(parse({ image_url, prompt: "x", resolution }).success).toBe(false);
  });

  it.each([30, "24"])("rejects fps %j", (fps) => {
    expect(parse({ image_url, prompt: "x", fps }).success).toBe(false);
  });

  it.each([5, 7, 22, "10"])("rejects duration %j", (duration) => {
    expect(parse({ image_url, prompt: "x", duration }).success).toBe(false);
  });

  it.each([-1, 2147483648, 1.5])("rejects seed %j", (seed) => {
    expect(parse({ image_url, prompt: "x", seed }).success).toBe(false);
  });
});

describe("LTX 2.5 Fast image-to-video descriptor", () => {
  const fields = modelInputSchemas[model].fields;

  it("describes every schema field, with the documented enums and defaults", () => {
    expect(modelInputSchemas[model].type).toBe("video");
    expect(Object.keys(fields).sort()).toEqual(
      Object.keys(Ltx25FastImageToVideoInputSchema.shape).sort()
    );
    expect(fields.image_url).toMatchObject({ type: "string", required: true });
    expect(fields.prompt).toMatchObject({
      type: "string",
      required: true,
      minLength: 1,
      maxLength: 5000,
    });
    expect(fields.resolution).toMatchObject({
      enum: ["720p", "1080p", "1440p"],
      default: "1080p",
    });
    expect(fields.fps).toMatchObject({ enum: [24, 25, 48, 50], default: 24 });
    expect(fields.duration).toMatchObject({
      enum: [6, 8, 10, 12, 14, 16, 18, 20],
      default: 10,
    });
    expect(fields.seed).toMatchObject({ minimum: 0, maximum: 2147483647 });
  });
});
