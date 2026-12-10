import { describe, expect, it } from "vitest";
import {
  CreateTaskRequestSchema,
  NanoBanana3LayerDecompositionRequestSchema,
} from "@apicity/kie/zod";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";

// Contract: https://docs.kie.ai/market/google/nano-banana-3-layer-decomposition
// (read 2026-12-09).
const model = "nano-banana-3-layer-decomposition" as const;
const schema = NanoBanana3LayerDecompositionRequestSchema;
const image_url = "https://example.com/bakery-window.jpg";

const estimate = (
  input: Record<string, unknown>,
  costHints?: { outputImages?: number }
) =>
  computeEstimate({
    provider: "kie",
    payload: { model, input },
    ...(costHints ? { costHints } : {}),
  });

describe("Nano Banana 3 layer decomposition", () => {
  it("requires image_url", () => {
    expect(schema.safeParse({ model, input: {} }).success).toBe(false);
    expect(
      schema.safeParse({ model, input: { prompt: "Split the baker" } }).success
    ).toBe(false);
    expect(schema.safeParse({ model, input: { image_url } }).success).toBe(
      true
    );
  });

  it.each([["not a url"], [[image_url]]])("rejects image_url %j", (value) => {
    expect(
      schema.safeParse({ model, input: { image_url: value } }).success
    ).toBe(false);
  });

  it.each([0, 2000])("accepts a %i-character prompt", (length) => {
    expect(
      schema.safeParse({
        model,
        input: { image_url, prompt: "p".repeat(length) },
      }).success
    ).toBe(true);
  });

  it("rejects a 2001-character prompt", () => {
    expect(
      schema.safeParse({
        model,
        input: { image_url, prompt: "p".repeat(2001) },
      }).success
    ).toBe(false);
  });

  it("applies the documented 1K default and drops fields it does not take", () => {
    const parsed = CreateTaskRequestSchema.parse({
      model,
      input: { image_url, aspect_ratio: "16:9", output_format: "png" },
    });
    expect(parsed.input).toEqual({ image_url, resolution: "1K" });
  });

  it.each(["1K", "2K", "4K", "8K"])("accepts resolution %s", (resolution) => {
    expect(
      schema.safeParse({ model, input: { image_url, resolution } }).success
    ).toBe(true);
  });

  it.each(["16K", "8k", "auto"])("rejects resolution %s", (resolution) => {
    expect(
      schema.safeParse({ model, input: { image_url, resolution } }).success
    ).toBe(false);
  });

  it("prices an omitted resolution at the documented 1K default", () => {
    expect(estimate({ image_url }, { outputImages: 3 }).usd).toBeCloseTo(
      0.06,
      12
    );
  });

  it.each([0, -1, 2.5])(
    "fails closed on costHints.outputImages %s",
    (outputImages) => {
      const result = estimate({ image_url }, { outputImages });
      expect(result.usd).toBe(0);
      expect(result.warnings).not.toEqual([]);
    }
  );
});
