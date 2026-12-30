import { describe, expect, it } from "vitest";
import { z } from "zod";
import { classifyEndpoint, estimateEndpoint, PRICING } from "@apicity/cost";
import {
  createWaveSpeed,
  WaveSpeedAlibabaQwenImage3p5EditRequestSchema,
} from "@apicity/wavespeed";
import evidence from "../fixtures/wavespeed-evidence/alibaba-qwen-image-3-5-edit-2026-12-30.json";

const { schema } = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
  .qwenImage3p5.edit;
const dotPath = "api.v3.alibaba.qwenImage3p5.edit";
const IMG = "https://example.com/a.jpg";

describe("WaveSpeed Qwen Image 3.5 edit", () => {
  it("matches the model schema and leaves defaults to WaveSpeed", () => {
    const catalog = evidence.request_schema;
    expect(schema).toBe(WaveSpeedAlibabaQwenImage3p5EditRequestSchema);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema)).toMatchObject({
      required: catalog.required,
      additionalProperties: catalog.additionalProperties,
      properties: {
        prompt: { minLength: catalog.properties.prompt.minLength },
        images: {
          type: "array",
          minItems: 1,
          maxItems: catalog.properties.images.maxItems,
        },
        aspect_ratio: { enum: catalog.properties.aspect_ratio.enum },
        resolution: { enum: catalog.properties.resolution.enum },
        background: { enum: catalog.properties.background.enum },
        consistent_edit: { type: "boolean" },
        enable_prompt_expansion: { type: "boolean" },
        seed: { type: "integer", minimum: -1, maximum: 2147483647 },
      },
    });
    expect(schema.shape.resolution.description).toContain(
      catalog.properties.resolution.default
    );
    expect(schema.shape.background.description).toContain(
      catalog.properties.background.default
    );
    const minimal = { prompt: "A", images: [IMG] };
    expect(schema.parse(minimal)).toEqual(minimal);
    expect(
      schema.parse({
        prompt: "A",
        images: [IMG],
        consistent_edit: false,
        background: "transparent",
      })
    ).toEqual({
      prompt: "A",
      images: [IMG],
      consistent_edit: false,
      background: "transparent",
    });
    expect(
      schema.parse({
        prompt: "A",
        images: [IMG],
        consistent_edit: true,
        background: "auto",
      })
    ).toEqual({
      prompt: "A",
      images: [IMG],
      consistent_edit: true,
      background: "auto",
    });
  });

  it("refuses consistent_edit together with a transparent background", () => {
    const parsed = schema.safeParse({
      prompt: "Apicity",
      images: [IMG],
      consistent_edit: true,
      background: "transparent",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues).toMatchObject([
      {
        path: ["consistent_edit"],
        message:
          "consistent_edit cannot be combined with a transparent background.",
      },
    ]);
  });

  it.each([
    {},
    { prompt: "" },
    { prompt: "Apicity" },
    { prompt: "", images: [IMG] },
    { prompt: "Apicity", images: [""] },
    { prompt: "Apicity", images: [IMG], resolution: "1K" },
    { prompt: "Apicity", images: [IMG], resolution: "4k" },
    { prompt: "Apicity", images: [IMG], aspect_ratio: "4:1" },
    { prompt: "Apicity", images: [IMG], background: "white" },
    { prompt: "Apicity", images: [IMG], seed: -2 },
    { prompt: "Apicity", images: [IMG], seed: 2147483648 },
    { prompt: "Apicity", images: [IMG], seed: 1.5 },
    { prompt: "Apicity", images: [IMG], output_format: "png" },
    evidence.rejected.inputs,
    ...evidence.rejectedQuotes.map((row) => row.inputs),
  ])("rejects unsupported input %j", (input) => {
    expect(schema.safeParse(input).success).toBe(false);
  });

  it("submits POST /api/v3/alibaba/qwen-image-3.5/edit without injecting defaults", async () => {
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
    const body = { prompt: "Edit", images: [IMG] };
    const client = createWaveSpeed({ apiKey: "ws-key", fetch });
    await client.api.v3.alibaba.qwenImage3p5.edit(body);

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/alibaba/qwen-image-3.5/edit"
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
        breakdown: {
          units: 1,
          unit: "images",
          perUnitUsd: resolution === "2k" ? 0.024 : 0.012,
        },
        warnings: [],
      });
      expect(result.status === "priced" ? result.usd : NaN).toBeCloseTo(
        unit_price,
        9
      );
    }
  );

  it.each([
    { prompt: "Apicity" },
    { prompt: "Apicity", images: [] },
    { prompt: "Apicity", images: Array(11).fill(IMG) },
    { prompt: "Apicity", images: [IMG], resolution: "4k" },
  ])("fails closed in cost estimation for invalid payload %j", (payload) => {
    expect(
      estimateEndpoint({
        provider: "wavespeed",
        method: "POST",
        dotPath,
        payload,
      }).status
    ).toBe("unavailable");
  });
});
