import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalAlibabaQwenImage3p5TextToImageParsedRequest,
  type FalAlibabaQwenImage3p5TextToImageRequest,
  type FalAlibabaQwenImage3p5TextToImageRequestInput,
  type FalAlibabaQwenImage3p5TextToImageResponse,
} from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalAlibabaQwenImage3p5TextToImageRequestSchema as schema,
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
// (sha256 d9c0e3f49143e10ec4ed26fa802cb2c9ffd17bc3730962f5892667312e9a9e4a, ac-hcqqdz).
const endpoint = "alibaba/qwen-image-3.5/text-to-image";
const dotPath = "alibaba.qwenImage3p5.textToImage";
const base = {
  prompt: "A technical sales poster on a dark matte background.",
} satisfies FalAlibabaQwenImage3p5TextToImageRequest;

const accepts = (body: Record<string, unknown>) =>
  schema.safeParse({ ...base, ...body }).success;

describe("Alibaba Qwen Image 3.5 text-to-image contract", () => {
  it("mounts the leaf in the existing qwenImage3p5 namespace beside edit", () => {
    const { run, post } = createFal({ apiKey: "test-key" });
    const { textToImage, edit } = run.alibaba.qwenImage3p5;
    expect(textToImage).toBe(post.run.alibaba.qwenImage3p5.textToImage);
    expect(textToImage).not.toBe(edit);
    expect(textToImage).not.toBe(run.alibaba.qwenImage3.textToImage);
    expect(textToImage.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalAlibabaQwenImage3p5TextToImageRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalAlibabaQwenImage3p5TextToImageRequestInput>().toEqualTypeOf<FalAlibabaQwenImage3p5TextToImageRequest>();
    expectTypeOf<FalAlibabaQwenImage3p5TextToImageParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
    expectTypeOf<
      FalAlibabaQwenImage3p5TextToImageResponse["seed"]
    >().toEqualTypeOf<number | null | undefined>();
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
    ]);
    expect(schema.parse(base)).toEqual({
      ...base,
      image_size: "square_hd",
      prompt_expansion_mode: "agent",
      background: "auto",
      enable_safety_checker: true,
      sync_mode: false,
      num_images: 1,
      output_format: "png",
    });
  });

  it("accepts documented field values and custom sizes", () => {
    for (const body of [
      { prompt: "a" },
      { prompt: "a".repeat(5000) },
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

  it("submits POST /alibaba/qwen-image-3.5/text-to-image without injecting defaults", async () => {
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
    const response = await client.run.alibaba.qwenImage3p5.textToImage(base);

    expect(response.images[0].url).toBe("https://v3b.fal.media/files/out.png");
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://fal.run/alibaba/qwen-image-3.5/text-to-image"
    );
    expect(requests[0].init?.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init?.body))).toEqual(base);
  });
});

describe("Alibaba Qwen Image 3.5 text-to-image pricing", () => {
  const estimate = (payload: Record<string, unknown>) =>
    computeEstimate({ provider: "fal", endpoint, payload });

  it("prices omitted image_size (default square_hd), 1K presets and 2,250,000 px boundary at $0.012 per output", () => {
    const omitted = estimate(base);
    expect(omitted).toMatchObject({
      warnings: [],
      breakdown: {
        units: 1,
        unit: "images",
        perUnitUsd: 0.012,
      },
    });
    expect(omitted.usd).toBeCloseTo(0.012, 9);

    for (const image_size of [
      "square_hd",
      "square",
      "portrait_4_3",
      "portrait_16_9",
      "landscape_4_3",
      "landscape_16_9",
      {},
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
        },
      });
      expect(result.usd).toBeCloseTo(0.012, 9);
    }
  });

  it("prices outputs above 2,250,000 px at $0.024 per output", () => {
    const oneTwoK = estimate({
      ...base,
      image_size: { width: 1501, height: 1500 },
    });
    expect(oneTwoK).toMatchObject({
      warnings: [],
      breakdown: {
        units: 1,
        unit: "images",
        perUnitUsd: 0.024,
      },
    });
    expect(oneTwoK.usd).toBeCloseTo(0.024, 9);

    const maxCall = estimate({
      ...base,
      image_size: { width: 2048, height: 2048 },
      num_images: 6,
    });
    expect(maxCall).toMatchObject({
      warnings: [],
      breakdown: {
        units: 6,
        unit: "images",
        perUnitUsd: 0.024,
      },
    });
    expect(maxCall.usd).toBeCloseTo(0.144, 9);
  });

  it("fails closed when image_size is null or invalid, or num_images is out of range", () => {
    for (const payload of [
      { ...base, image_size: null },
      { ...base, image_size: "auto_2K" },
      { ...base, image_size: { width: 511, height: 512 } },
      { ...base, image_size: { width: 2049, height: 2048 } },
      { ...base, image_size: { width: 2049, height: 256 } },
      { ...base, image_size: "portrait_16_9", num_images: 0 },
      { ...base, image_size: "portrait_16_9", num_images: 7 },
      { ...base, image_size: "portrait_16_9", num_images: 1.5 },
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
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Qwen Image 3.5");
    expect(endpointBilling("fal", "POST", dotPath)).toMatchObject({
      kind: "metered",
      unit: "images",
    });
    expect(classifyEndpoint("fal", "POST", dotPath)).toBe("expensive");
    const call = estimateEndpoint({
      provider: "fal",
      method: "POST",
      dotPath,
      payload: { ...base, image_size: "portrait_16_9" },
    });
    expect(call.status).toBe("priced");
    expect(call.status === "priced" ? call.usd : NaN).toBeCloseTo(0.012, 9);
    expect(classifyEstimate(call)).toBe("expensive");
  });
});
