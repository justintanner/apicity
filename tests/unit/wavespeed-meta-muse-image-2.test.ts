import { describe, expect, it } from "vitest";
import { z } from "zod";
import { classifyEndpoint, estimateEndpoint, PRICING } from "@apicity/cost";
import {
  createWaveSpeed,
  WaveSpeedMetaMuseImage2TextToImageRequestSchema,
} from "@apicity/wavespeed";
import evidence from "../fixtures/wavespeed-evidence/meta-muse-image-2-text-to-image-2026-12-25.json";

const { schema } = createWaveSpeed({ apiKey: "test" }).api.v3.meta.museImage2
  .textToImage;
const dotPath = "api.v3.meta.museImage2.textToImage";

describe("WaveSpeed Muse Image 2 text-to-image", () => {
  it("matches the model schema and leaves defaults to WaveSpeed", () => {
    const catalog = evidence.request_schema;
    expect(schema).toBe(WaveSpeedMetaMuseImage2TextToImageRequestSchema);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema)).toMatchObject({
      required: catalog.required,
      additionalProperties: catalog.additionalProperties,
      properties: {
        prompt: { minLength: catalog.properties.prompt.minLength },
      },
    });
    for (const key of [
      "aspect_ratio",
      "resolution",
      "output_format",
    ] as const) {
      const field = schema.shape[key];
      expect(field.unwrap().options).toEqual(catalog.properties[key].enum);
      expect(field.description).toContain(catalog.properties[key].default);
    }
    const minimal = { prompt: "A" };
    expect(schema.parse(minimal)).toEqual(minimal);
  });

  it.each([
    {},
    { prompt: "" },
    { prompt: "Apicity", resolution: "1K" },
    { prompt: "Apicity", resolution: "4k" },
    { prompt: "Apicity", aspect_ratio: "5:4" },
    { prompt: "Apicity", images: [] },
    evidence.rejected.inputs,
  ])("rejects unsupported input %j", (input) => {
    expect(schema.safeParse(input).success).toBe(false);
  });

  it("treats the submit as paid and cites the model page", () => {
    expect(classifyEndpoint("wavespeed", "POST", dotPath)).toBe("expensive");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: evidence.pageUrl,
      asOf: evidence.asOf,
    });
  });

  it.each(evidence.quotes)(
    "prices one image at the quoted rate for $inputs",
    ({ inputs, unit_price }) => {
      const payload = schema.parse(inputs);
      expect(
        estimateEndpoint({
          provider: "wavespeed",
          method: "POST",
          dotPath,
          payload,
        })
      ).toMatchObject({
        status: "priced",
        billing: { kind: "metered", unit: "images" },
        currency: evidence.currency,
        usd: unit_price,
        breakdown: { units: 1, unit: "images", perUnitUsd: 0.01 },
        warnings: [],
      });
    }
  );
});
