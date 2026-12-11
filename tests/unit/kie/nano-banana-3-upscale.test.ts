import { describe, expect, it } from "vitest";
import {
  CreateTaskRequestSchema,
  NanoBanana3UpscaleOutputFormatSchema,
  NanoBanana3UpscaleRequestSchema,
  NanoBanana3UpscaleResolutionSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";

// Contract: https://docs.kie.ai/market/google/nano-banana-3-upscale
// (read 2026-12-11).
const model = "nano-banana-3-upscale" as const;
const schema = NanoBanana3UpscaleRequestSchema;
const image_url = "https://example.com/images/photo.jpg";

const estimate = (input: Record<string, unknown>) =>
  computeEstimate({ provider: "kie", payload: { model, input } });

describe("Nano Banana 3 upscale", () => {
  it("is the createTask guard for its model id", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(schema);
  });

  it("requires image_url and takes no prompt", () => {
    expect(schema.safeParse({ model, input: {} }).success).toBe(false);
    expect(schema.safeParse({ model, input: { image_url } }).success).toBe(
      true
    );
    expect(
      CreateTaskRequestSchema.parse({
        model,
        input: { image_url, prompt: "sharper" },
      }).input
    ).not.toHaveProperty("prompt");
  });

  it.each([["not a url"], [[image_url]]])("rejects image_url %j", (value) => {
    expect(
      schema.safeParse({ model, input: { image_url: value } }).success
    ).toBe(false);
  });

  it("accepts the documented example request", () => {
    expect(
      schema.safeParse({
        model,
        callBackUrl: "https://your-domain.com/api/callback",
        input: { image_url, resolution: "4K", output_format: "png" },
      }).success
    ).toBe(true);
  });

  it("applies the documented 2K and auto defaults", () => {
    expect(
      CreateTaskRequestSchema.parse({ model, input: { image_url } }).input
    ).toEqual({ image_url, resolution: "2K", output_format: "auto" });
  });

  it("has the 2K, 4K and 8K tiers only", () => {
    expect(NanoBanana3UpscaleResolutionSchema.options).toEqual([
      "2K",
      "4K",
      "8K",
    ]);
  });

  it.each(["1K", "16K", "4k", "auto"])("rejects resolution %s", (value) => {
    expect(
      schema.safeParse({ model, input: { image_url, resolution: value } })
        .success
    ).toBe(false);
  });

  it("takes auto, jpeg, png and webp but not jpg", () => {
    expect(NanoBanana3UpscaleOutputFormatSchema.options).toEqual([
      "auto",
      "jpeg",
      "png",
      "webp",
    ]);
    expect(
      schema.safeParse({ model, input: { image_url, output_format: "jpg" } })
        .success
    ).toBe(false);
  });

  it("describes the same fields in modelInputSchemas", () => {
    const fields = modelInputSchemas[model].fields;
    expect(Object.keys(fields)).toEqual([
      "image_url",
      "resolution",
      "output_format",
    ]);
    expect(fields.image_url).toMatchObject({ required: true });
    expect(fields.resolution).toMatchObject({
      enum: ["2K", "4K", "8K"],
      default: "2K",
    });
    expect(fields.output_format).toMatchObject({
      enum: ["auto", "jpeg", "png", "webp"],
      default: "auto",
    });
  });

  it("prices an omitted resolution at the documented 2K default", () => {
    const result = estimate({ image_url });
    expect(result.usd).toBeCloseTo(0.03, 12);
    expect(result.breakdown?.units).toBe(1);
    expect(result.warnings).toEqual([]);
    expect(result.rateAsOf).toBe("2026-12-11");
  });

  it.each([
    ["2K", 0.03],
    ["4K", 0.045],
    ["8K", 0.09],
  ])("prices one %s image at %d USD", (resolution, usd) => {
    const result = estimate({ image_url, resolution, output_format: "png" });
    expect(result.usd).toBeCloseTo(usd, 12);
    expect(result.warnings).toEqual([]);
  });

  it("has no 1K rate", () => {
    const result = estimate({ image_url, resolution: "1K" });
    expect(result.usd).toBe(0);
    expect(result.warnings).toEqual([
      "kie 'nano-banana-3-upscale': no rate for variant '1K' (selectors: resolution)",
    ]);
  });
});
