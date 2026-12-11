import { describe, expect, it } from "vitest";
import {
  CreateTaskRequestSchema,
  NanoBanana3LayerDecompositionNumLayersSchema,
  NanoBanana3LayerDecompositionRequestSchema,
} from "@apicity/kie/zod";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";

// Contract: https://docs.kie.ai/market/google/nano-banana-3-layer-decomposition
// (re-read 2026-12-11).
const model = "nano-banana-3-layer-decomposition" as const;
const schema = NanoBanana3LayerDecompositionRequestSchema;
const image_url = "https://example.com/bakery-window.jpg";

const layerPrompts = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    index === 0 ? "Bakery background" : `Element layer ${index}`
  );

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

  it("applies the documented defaults and drops fields it does not take", () => {
    const minimal = CreateTaskRequestSchema.parse({
      model,
      input: { image_url },
    });
    expect(minimal.input).toEqual({
      image_url,
      resolution: "1K",
      aspect_ratio: "auto",
      num_layers: "auto",
    });

    const withExtras = CreateTaskRequestSchema.parse({
      model,
      input: { image_url, aspect_ratio: "16:9", output_format: "png" },
    });
    expect(withExtras.input).toEqual({
      image_url,
      resolution: "1K",
      aspect_ratio: "16:9",
      num_layers: "auto",
    });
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

  it.each([
    "auto",
    "1:1",
    "2:3",
    "3:2",
    "3:4",
    "4:3",
    "4:5",
    "5:4",
    "9:16",
    "16:9",
    "21:9",
    "1:4",
    "4:1",
    "1:8",
    "8:1",
  ])("accepts aspect_ratio %s", (aspect_ratio) => {
    expect(
      schema.safeParse({ model, input: { image_url, aspect_ratio } }).success
    ).toBe(true);
  });

  it.each(["2:1", "square"])("rejects aspect_ratio %s", (aspect_ratio) => {
    expect(
      schema.safeParse({ model, input: { image_url, aspect_ratio } }).success
    ).toBe(false);
  });

  it.each(["auto", 3, 4, 5, 6] as const)(
    "accepts num_layers %j",
    (num_layers) => {
      expect(
        NanoBanana3LayerDecompositionNumLayersSchema.safeParse(num_layers)
          .success
      ).toBe(true);
      expect(
        schema.safeParse({ model, input: { image_url, num_layers } }).success
      ).toBe(true);
    }
  );

  it.each([0, 2, 7, 3.5, "3", "6", "all", null])(
    "rejects num_layers %j",
    (num_layers) => {
      expect(
        schema.safeParse({ model, input: { image_url, num_layers } }).success
      ).toBe(false);
    }
  );

  it.each([3, 4, 5, 6])(
    "accepts %i layer_prompts with omitted, auto, or matching num_layers",
    (count) => {
      const prompts = layerPrompts(count);
      expect(
        schema.safeParse({
          model,
          input: { image_url, layer_prompts: prompts },
        }).success
      ).toBe(true);
      expect(
        schema.safeParse({
          model,
          input: { image_url, num_layers: "auto", layer_prompts: prompts },
        }).success
      ).toBe(true);
      expect(
        schema.safeParse({
          model,
          input: { image_url, num_layers: count, layer_prompts: prompts },
        }).success
      ).toBe(true);
    }
  );

  it("accepts 1-character and 500-character layer_prompts items", () => {
    expect(
      schema.safeParse({
        model,
        input: {
          image_url,
          layer_prompts: ["a", "b".repeat(500), "c"],
        },
      }).success
    ).toBe(true);
  });

  it.each([
    { label: "too few items (2)", layer_prompts: layerPrompts(2) },
    { label: "too many items (7)", layer_prompts: layerPrompts(7) },
    { label: "empty item", layer_prompts: ["background", "", "element"] },
    {
      label: "whitespace-only item",
      layer_prompts: ["background", "   \t\n ", "element"],
    },
    {
      label: "501-character item",
      layer_prompts: ["background", "x".repeat(501), "element"],
    },
  ])("rejects layer_prompts with $label", ({ layer_prompts }) => {
    expect(
      schema.safeParse({ model, input: { image_url, layer_prompts } }).success
    ).toBe(false);
  });

  it("rejects mismatched integer num_layers and layer_prompts length", () => {
    const parsed = schema.safeParse({
      model,
      input: {
        image_url,
        num_layers: 4,
        layer_prompts: layerPrompts(3),
      },
    });
    expect(parsed.success).toBe(false);
    expect(
      parsed.error?.issues.some((i) => i.path.join(".") === "input.num_layers")
    ).toBe(true);
  });

  it("exposes aspect_ratio, num_layers, and layer_prompts in modelInputSchemas", () => {
    const fields = modelInputSchemas[model].fields;
    expect(fields.aspect_ratio?.default).toBe("auto");
    expect(fields.aspect_ratio?.enum).toHaveLength(15);
    expect(fields.num_layers).toMatchObject({
      type: "integer",
      acceptedTypes: ["integer", "string"],
      minimum: 3,
      maximum: 6,
      default: "auto",
    });
    expect(fields.layer_prompts).toMatchObject({
      type: "array",
      minItems: 3,
      maxItems: 6,
      items: { type: "string", minLength: 1, maxLength: 500 },
    });
  });

  it("prices an omitted resolution at the documented 1K default", () => {
    const result = estimate({ image_url }, { outputImages: 3 });
    expect(result.usd).toBeCloseTo(0.06, 12);
    expect(result.warnings).toEqual([]);
    expect(result.rateAsOf).toBe("2026-12-11");
  });

  it("assumes 6 layers and warns when neither count field nor hint is set", () => {
    for (const input of [{ image_url }, { image_url, num_layers: "auto" }]) {
      const result = estimate(input);
      expect(result.usd).toBeCloseTo(0.12, 12);
      expect(result.breakdown?.units).toBe(6);
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toMatch(/assumes 6/);
    }
  });

  it("uses integer num_layers as the unit count and warns that billing follows returned layers", () => {
    const fourAt2K = estimate({ image_url, num_layers: 4, resolution: "2K" });
    expect(fourAt2K.usd).toBeCloseTo(0.12, 12);
    expect(fourAt2K.breakdown?.units).toBe(4);
    expect(fourAt2K.warnings).toHaveLength(1);
    expect(fourAt2K.warnings[0]).toMatch(/layers actually returned/);

    const threeAt1K = estimate({ image_url, num_layers: 3 });
    expect(threeAt1K.usd).toBeCloseTo(0.06, 12);
    expect(threeAt1K.breakdown?.units).toBe(3);
    expect(threeAt1K.warnings).toHaveLength(1);
  });

  it("uses layer_prompts length as the unit count and warns that billing follows returned layers", () => {
    const fromPrompts = estimate({
      image_url,
      layer_prompts: layerPrompts(3),
      resolution: "4K",
    });
    expect(fromPrompts.usd).toBeCloseTo(0.135, 12);
    expect(fromPrompts.breakdown?.units).toBe(3);
    expect(fromPrompts.warnings).toHaveLength(1);
    expect(fromPrompts.warnings[0]).toMatch(/input\.layer_prompts/);
    expect(fromPrompts.warnings[0]).toMatch(/layers actually returned/);

    const withAuto = estimate({
      image_url,
      num_layers: "auto",
      layer_prompts: layerPrompts(5),
      resolution: "1K",
    });
    expect(withAuto.usd).toBeCloseTo(0.1, 12);
    expect(withAuto.breakdown?.units).toBe(5);
    expect(withAuto.warnings).toHaveLength(1);

    const matching = estimate({
      image_url,
      num_layers: 4,
      layer_prompts: layerPrompts(4),
      resolution: "8K",
    });
    expect(matching.usd).toBeCloseTo(0.36, 12);
    expect(matching.breakdown?.units).toBe(4);
    expect(matching.warnings).toHaveLength(1);
  });

  it("prefers costHints.outputImages over requested layer counts without warning", () => {
    const result = estimate(
      { image_url, num_layers: 4, layer_prompts: layerPrompts(4) },
      { outputImages: 5 }
    );
    expect(result.usd).toBeCloseTo(0.1, 12);
    expect(result.breakdown?.units).toBe(5);
    expect(result.warnings).toEqual([]);
  });

  it.each([0, -1, 2.5])(
    "fails closed on costHints.outputImages %s",
    (outputImages) => {
      const result = estimate({ image_url }, { outputImages });
      expect(result.usd).toBe(0);
      expect(result.warnings).not.toEqual([]);
    }
  );

  it.each([
    { label: "num_layers below 3", input: { image_url, num_layers: 2 } },
    { label: "num_layers above 6", input: { image_url, num_layers: 7 } },
    { label: "fractional num_layers", input: { image_url, num_layers: 3.5 } },
    {
      label: "numeric string num_layers",
      input: { image_url, num_layers: "4" },
    },
    {
      label: "too few layer_prompts",
      input: { image_url, layer_prompts: layerPrompts(2) },
    },
    {
      label: "blank layer_prompts item",
      input: { image_url, layer_prompts: ["bg", "  ", "el"] },
    },
    {
      label: "mismatched num_layers and layer_prompts",
      input: { image_url, num_layers: 5, layer_prompts: layerPrompts(3) },
    },
  ])("fails closed on $label", ({ input }) => {
    const result = estimate(input);
    expect(result.usd).toBe(0);
    expect(result.warnings).not.toEqual([]);
  });
});
