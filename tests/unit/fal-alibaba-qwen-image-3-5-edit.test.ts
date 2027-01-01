import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalAlibabaQwenImage3p5EditParsedRequest,
  type FalAlibabaQwenImage3p5EditRequest,
  type FalAlibabaQwenImage3p5EditRequestInput,
  type FalAlibabaQwenImage3p5EditResponse,
} from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalAlibabaQwenImage3p5EditRequestSchema as schema,
} from "@apicity/fal/zod";
import {
  classifyEndpoint,
  classifyEstimate,
  endpointBilling,
  estimateEndpoint,
} from "@apicity/cost";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  FAL_DYNAMIC_PRICING_ENDPOINTS,
  fal as falPricing,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-12-31
// (sha256 3b3bc39e8211be7696ab6ab5aba5f79d12cfe8ea6316edd49aa8d1ba2bb97829, ac-rz6fea).
const endpoint = "alibaba/qwen-image-3.5/edit";
const dotPath = "alibaba.qwenImage3p5.edit";
const IMG = "https://example.com/ref.jpg";
const base = {
  prompt: "Put the man from image 1 into the street in image 2.",
  image_urls: [IMG, "https://example.com/street.jpg"],
} satisfies FalAlibabaQwenImage3p5EditRequest;

const accepts = (body: Record<string, unknown>) =>
  schema.safeParse({ ...base, ...body }).success;

describe("Alibaba Qwen Image 3.5 edit contract", () => {
  it("mounts the leaf in the new qwenImage3p5 namespace beside qwenImage3", () => {
    const { run, post } = createFal({ apiKey: "test-key" });
    const { edit } = run.alibaba.qwenImage3p5;
    expect(edit).toBe(post.run.alibaba.qwenImage3p5.edit);
    expect(edit).not.toBe(run.alibaba.qwenImage3.edit);
    expect(edit.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalAlibabaQwenImage3p5EditRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalAlibabaQwenImage3p5EditRequestInput>().toEqualTypeOf<FalAlibabaQwenImage3p5EditRequest>();
    expectTypeOf<FalAlibabaQwenImage3p5EditParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
    expectTypeOf<FalAlibabaQwenImage3p5EditResponse["seed"]>().toEqualTypeOf<
      number | null | undefined
    >();
  });

  it("describes the documented fields in x-fal-order-properties order with defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "image_size",
      "enable_prompt_expansion",
      "prompt_expansion_mode",
      "enable_thinking",
      "background",
      "seed",
      "enable_safety_checker",
      "sync_mode",
      "num_images",
      "output_format",
      "image_urls",
      "consistent_edit",
    ]);
    expect(schema.parse(base)).toEqual({
      ...base,
      prompt_expansion_mode: "agent",
      background: "auto",
      enable_safety_checker: true,
      sync_mode: false,
      num_images: 1,
      output_format: "png",
      consistent_edit: false,
    });
  });

  it("accepts documented field values and custom sizes", () => {
    for (const body of [
      { prompt: "a" },
      { prompt: "a".repeat(5000) },
      { image_urls: [IMG] },
      { image_urls: Array(10).fill(IMG) },
      { image_size: null },
      { image_size: "square_hd" },
      { image_size: "square" },
      { image_size: "portrait_4_3" },
      { image_size: "portrait_16_9" },
      { image_size: "landscape_4_3" },
      { image_size: "landscape_16_9" },
      { image_size: {} },
      { image_size: { width: 512, height: 512 } },
      { image_size: { width: 2048, height: 2048 } },
      { image_size: { width: 2048, height: 256 } },
      { image_size: { width: 256, height: 2048 } },
      { enable_prompt_expansion: true },
      { enable_prompt_expansion: false },
      { enable_prompt_expansion: null },
      { prompt_expansion_mode: "direct" },
      { prompt_expansion_mode: "agent" },
      { enable_thinking: true },
      { enable_thinking: false },
      { enable_thinking: null },
      { background: "auto", output_format: "jpeg" },
      { background: "transparent" },
      { background: "transparent", output_format: "png" },
      { background: "transparent", output_format: "webp" },
      { consistent_edit: true, background: "auto" },
      { consistent_edit: false, background: "transparent" },
      { seed: 0 },
      { seed: 2147483647 },
      { seed: null },
      { enable_safety_checker: false },
      { sync_mode: true },
      { num_images: 1 },
      { num_images: 6 },
      { output_format: "jpeg" },
      { output_format: "png" },
      { output_format: "webp" },
    ]) {
      expect(accepts(body), JSON.stringify(body).slice(0, 80)).toBe(true);
    }
  });

  it("enforces field bounds and cross-field rules", () => {
    for (const body of [
      { prompt: undefined },
      { prompt: "" },
      { prompt: "a".repeat(5001) },
      { image_urls: undefined },
      { image_urls: [] },
      { image_urls: [""] },
      { image_urls: Array(11).fill(IMG) },
      { image_size: "auto_2K" },
      { image_size: { width: 0, height: 1024 } },
      { image_size: { width: 511, height: 512 } },
      { image_size: { width: 2049, height: 2048 } },
      { image_size: { width: 2049, height: 256 } },
      { image_size: { width: 256, height: 2049 } },
      { image_size: { width: 14143, height: 256 } },
      { prompt_expansion_mode: "fast" },
      { background: "white" },
      { seed: -1 },
      { seed: 2147483648 },
      { seed: 1.5 },
      { num_images: 0 },
      { num_images: 7 },
      { num_images: 1.5 },
      { output_format: "bmp" },
    ]) {
      expect(accepts(body), JSON.stringify(body).slice(0, 80)).toBe(false);
    }

    const transparentConsistent = schema.safeParse({
      ...base,
      consistent_edit: true,
      background: "transparent",
    });
    expect(transparentConsistent.success).toBe(false);
    expect(transparentConsistent.error?.issues).toMatchObject([
      {
        path: ["consistent_edit"],
        message:
          "consistent_edit cannot be combined with a transparent background.",
      },
    ]);

    const transparentJpeg = schema.safeParse({
      ...base,
      background: "transparent",
      output_format: "jpeg",
    });
    expect(transparentJpeg.success).toBe(false);
    expect(transparentJpeg.error?.issues).toMatchObject([
      {
        path: ["output_format"],
        message: "Transparent backgrounds require png or webp output.",
      },
    ]);
  });

  it("submits POST /alibaba/qwen-image-3.5/edit without injecting defaults", async () => {
    const requests: { url: string; init?: RequestInit }[] = [];
    const fetch: typeof globalThis.fetch = async (input, init) => {
      requests.push({ url: String(input), init });
      return new Response(
        JSON.stringify({
          images: [{ url: "https://v3b.fal.media/files/out.png" }],
          seed: 42,
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    };
    const client = createFal({ apiKey: "test-key", fetch });
    const response = await client.run.alibaba.qwenImage3p5.edit(base);

    expect(response.images[0].url).toBe("https://v3b.fal.media/files/out.png");
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe("https://fal.run/alibaba/qwen-image-3.5/edit");
    expect(requests[0].init?.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init?.body))).toEqual(base);
  });
});

describe("Alibaba Qwen Image 3.5 edit pricing", () => {
  const estimate = (payload: Record<string, unknown>) =>
    computeEstimate({ provider: "fal", endpoint, payload });

  it("prices 1K presets and exact 2,250,000 px boundary at $0.012 per output + $0.008 per input", () => {
    for (const image_size of [
      "square_hd",
      "square",
      "portrait_4_3",
      "portrait_16_9",
      "landscape_4_3",
      "landscape_16_9",
      { width: 512, height: 512 },
      { width: 1500, height: 1500 },
    ]) {
      const result = estimate({ ...base, image_size });
      expect(result).toMatchObject({
        warnings: [],
        breakdown: {
          units: 1,
          unit: "images",
          perUnitUsd: 0.012,
          extraUsd: 0.016,
        },
      });
      expect(result.usd).toBeCloseTo(0.028, 9);
    }
  });

  it("prices outputs above 2,250,000 px at $0.024 per output + $0.008 per input", () => {
    const oneTwoK = estimate({
      ...base,
      image_urls: [IMG],
      image_size: { width: 1501, height: 1500 },
    });
    expect(oneTwoK).toMatchObject({
      warnings: [],
      breakdown: {
        units: 1,
        unit: "images",
        perUnitUsd: 0.024,
        extraUsd: 0.008,
      },
    });
    expect(oneTwoK.usd).toBeCloseTo(0.032, 9);

    const maxCall = estimate({
      ...base,
      image_urls: Array(10).fill(IMG),
      image_size: { width: 2048, height: 2048 },
      num_images: 6,
    });
    expect(maxCall).toMatchObject({
      warnings: [],
      breakdown: {
        units: 6,
        unit: "images",
        perUnitUsd: 0.024,
        extraUsd: 0.08,
      },
    });
    expect(maxCall.usd).toBeCloseTo(0.224, 9);
  });

  it("fails closed when image_size is omitted, null, or invalid, or counts are out of range", () => {
    for (const payload of [
      base,
      { ...base, image_size: null },
      { ...base, image_size: "auto_2K" },
      { ...base, image_size: { width: 511, height: 512 } },
      { ...base, image_size: { width: 2049, height: 2048 } },
      { ...base, image_size: { width: 2049, height: 256 } },
      { prompt: base.prompt, image_size: "portrait_4_3" },
      { prompt: base.prompt, image_urls: [], image_size: "portrait_4_3" },
      {
        prompt: base.prompt,
        image_urls: Array(11).fill(IMG),
        image_size: "portrait_4_3",
      },
      { ...base, image_size: "portrait_4_3", num_images: 0 },
      { ...base, image_size: "portrait_4_3", num_images: 7 },
      { ...base, image_size: "portrait_4_3", num_images: 1.5 },
    ]) {
      const result = estimateEndpoint({
        provider: "fal",
        method: "POST",
        dotPath,
        payload,
      });
      expect(result.status, JSON.stringify(payload)).toBe("unavailable");
    }
  });

  it("is statically priced with the card source, billing, tier and names", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS as readonly string[]).not.toContain(
      endpoint
    );
    expect(falPricing[endpoint].source).toEqual({
      url: `https://fal.ai/models/${endpoint}`,
      asOf: "2026-12-31",
    });
    expect(MODEL_SLUGS.fal[endpoint]).toBe(MODEL_SLUGS.wavespeed[endpoint]);
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Qwen Image 3.5 Edit");
    expect(endpointBilling("fal", "POST", dotPath)).toMatchObject({
      kind: "metered",
      unit: "images",
    });
    expect(classifyEndpoint("fal", "POST", dotPath)).toBe("expensive");
    const call = estimateEndpoint({
      provider: "fal",
      method: "POST",
      dotPath,
      payload: { ...base, image_size: "portrait_4_3" },
    });
    expect(call.status).toBe("priced");
    expect(call.status === "priced" ? call.usd : NaN).toBeCloseTo(0.028, 9);
    expect(classifyEstimate(call)).toBe("expensive");
  });
});
