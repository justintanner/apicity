import { describe, expect, it } from "vitest";
import { z } from "zod";
import { classifyEndpoint, estimateEndpoint, PRICING } from "@apicity/cost";
import {
  createWaveSpeed,
  WaveSpeedAlibabaQwenImage3p5TextToImageRequestSchema,
} from "@apicity/wavespeed";
import evidence from "../fixtures/wavespeed-evidence/alibaba-qwen-image-3-5-text-to-image-2026-12-31.json";

const { schema } = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
  .qwenImage3p5.textToImage;
const dotPath = "api.v3.alibaba.qwenImage3p5.textToImage";

describe("WaveSpeed Qwen Image 3.5 text-to-image", () => {
  it("matches the model schema and leaves defaults to WaveSpeed", () => {
    const catalog = evidence.request_schema;
    expect(schema).toBe(WaveSpeedAlibabaQwenImage3p5TextToImageRequestSchema);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema)).toMatchObject({
      required: catalog.required,
      additionalProperties: catalog.additionalProperties,
      properties: {
        prompt: { minLength: catalog.properties.prompt.minLength },
        aspect_ratio: { enum: catalog.properties.aspect_ratio.enum },
        resolution: { enum: catalog.properties.resolution.enum },
        background: { enum: catalog.properties.background.enum },
        enable_prompt_expansion: { type: "boolean" },
        seed: { type: "integer", minimum: -1, maximum: 2147483647 },
      },
    });
    for (const key of ["aspect_ratio", "resolution", "background"] as const) {
      const field = schema.shape[key];
      expect(field.unwrap().options).toEqual(catalog.properties[key].enum);
      expect(field.description).toContain(catalog.properties[key].default);
    }
    expect(schema.shape.enable_prompt_expansion.description).toContain("false");
    const minimal = { prompt: "A" };
    expect(schema.parse(minimal)).toEqual(minimal);
  });

  it.each([
    {},
    { prompt: "" },
    { prompt: "Apicity", resolution: "1K" },
    { prompt: "Apicity", resolution: "4k" },
    { prompt: "Apicity", aspect_ratio: "4:1" },
    { prompt: "Apicity", background: "white" },
    { prompt: "Apicity", seed: -2 },
    { prompt: "Apicity", seed: 2147483648 },
    { prompt: "Apicity", seed: 1.5 },
    { prompt: "Apicity", images: ["https://example.com/a.jpg"] },
    { prompt: "Apicity", consistent_edit: true },
    { prompt: "Apicity", output_format: "png" },
    evidence.rejected.inputs,
  ])("rejects unsupported input %j", (input) => {
    expect(schema.safeParse(input).success).toBe(false);
  });

  it("submits POST /api/v3/alibaba/qwen-image-3.5/text-to-image without injecting defaults", async () => {
    const requests: { url: string; init?: RequestInit }[] = [];
    const fetch: typeof globalThis.fetch = async (input, init) => {
      requests.push({ url: String(input), init });
      return new Response(
        JSON.stringify({
          code: 200,
          message: "success",
          data: {
            id: "pred_1",
            model: evidence.model,
            status: "created",
            outputs: [],
            urls: {
              get: "https://api.wavespeed.ai/api/v3/predictions/pred_1/result",
            },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    };
    const body = { prompt: "Apicity" };
    const client = createWaveSpeed({ apiKey: "ws-key", fetch });
    await client.api.v3.alibaba.qwenImage3p5.textToImage(body);

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/alibaba/qwen-image-3.5/text-to-image"
    );
    expect(requests[0].init?.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init?.body))).toEqual(body);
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
      const resolution = payload.resolution ?? "1k";
      const result = estimateEndpoint({
        provider: "wavespeed",
        method: "POST",
        dotPath,
        payload,
      });
      expect(result).toMatchObject({
        status: "priced",
        billing: { kind: "metered", unit: "images" },
        currency: evidence.currency,
        usd: unit_price,
        breakdown: {
          units: 1,
          unit: "images",
          perUnitUsd: resolution === "2k" ? 0.024 : 0.012,
        },
        warnings: [],
      });
    }
  );

  it.each([{ prompt: "Apicity", resolution: "4k" }])(
    "fails closed in cost estimation for invalid payload %j",
    (payload) => {
      expect(
        estimateEndpoint({
          provider: "wavespeed",
          method: "POST",
          dotPath,
          payload,
        }).status
      ).toBe("unavailable");
    }
  );
});
