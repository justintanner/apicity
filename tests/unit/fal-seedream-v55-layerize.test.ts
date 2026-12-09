import { readFileSync } from "node:fs";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalSeedreamV55LayerizeParsedRequest,
  type FalSeedreamV55LayerizeRequest,
  type FalSeedreamV55LayerizeRequestInput,
} from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalSeedreamV55LayerizeRequestSchema as schema,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";
import type { CostHints } from "../../packages/provider/cost/src/types";

const endpoint = "bytedance/seedream/v5.5/layerize";
const URL_SAMPLE = "https://example.com/source.png";

function estimate(payload: Record<string, unknown>, costHints?: CostHints) {
  return computeEstimate({
    provider: "fal",
    endpoint,
    payload,
    ...(costHints ? { costHints } : {}),
  });
}

describe("fal Seedream 5.5 Layerize", () => {
  it("exposes the layerize leaf on seedream.v5p5 with documented defaults", () => {
    const fal = createFal({ apiKey: "test-key" });
    const leaf = fal.run.bytedance.seedream.v5p5.layerize;
    expect(fal.post.run.bytedance.seedream.v5p5.layerize).toBe(leaf);
    expect(leaf.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expect(MODEL_SLUGS.fal[endpoint]).toBe("sd5p5");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Seedream 5.5 Layerize");
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/bytedance/seedream/v5.5/layerize",
      asOf: "2026-12-05",
    });

    expectTypeOf<FalSeedreamV55LayerizeRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalSeedreamV55LayerizeRequestInput>().toEqualTypeOf<FalSeedreamV55LayerizeRequest>();
    expectTypeOf<FalSeedreamV55LayerizeParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();

    expect(schema.parse({ image_url: URL_SAMPLE })).toEqual({
      image_url: URL_SAMPLE,
      prompt: "",
      image_size: "auto",
      max_images: 30,
      output_format: "png",
      enable_text_recognition: false,
      sync_mode: false,
      watermark: false,
      enable_safety_checker: true,
    });
  });

  it("posts the request body unchanged to fal.run with the key header", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          images: [{ url: "https://example.com/base.png" }],
          layers: [
            { image: { url: "https://example.com/base.png" }, z_index: 0 },
          ],
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }
      )
    );
    const fal = createFal({
      apiKey: "fal-test-key",
      fetch: mockFetch as unknown as typeof fetch,
    });
    const body = {
      image_url: URL_SAMPLE,
      image_size: "auto_1K",
      max_images: 2,
    } satisfies FalSeedreamV55LayerizeRequest;

    await fal.run.bytedance.seedream.v5p5.layerize(body);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://fal.run/bytedance/seedream/v5.5/layerize");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Key fal-test-key"
    );
    expect(JSON.parse(String(init.body))).toEqual(body);
  });

  it("keeps image_size as the closed four-tier enum and max_images in [2, 100]", () => {
    const valid = (fields: Record<string, unknown>) =>
      schema.safeParse({ image_url: URL_SAMPLE, ...fields }).success;

    for (const image_size of ["auto", "auto_1K", "auto_1.5K", "auto_2K"]) {
      expect(valid({ image_size })).toBe(true);
    }
    expect(valid({ image_size: "auto_4K" })).toBe(false);
    expect(valid({ image_size: "square_hd" })).toBe(false);
    expect(valid({ image_size: { width: 1024, height: 1024 } })).toBe(false);

    expect(valid({ max_images: 2 })).toBe(true);
    expect(valid({ max_images: 100 })).toBe(true);
    expect(valid({ max_images: 1 })).toBe(false);
    expect(valid({ max_images: 101 })).toBe(false);
    expect(valid({ max_images: 2.5 })).toBe(false);
    expect(valid({ max_images: "3" })).toBe(false);

    expect(valid({ output_format: "jpeg" })).toBe(true);
    expect(valid({ output_format: "png" })).toBe(true);
    expect(valid({ output_format: "webp" })).toBe(false);
    expect(valid({ enable_text_recognition: true })).toBe(true);

    for (const field of Object.values(schema.shape)) {
      const description = field.description ?? "";
      expect(description.length).toBeGreaterThan(0);
      expect(description).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  it("matches the recorded HAR payload, returned image count, and billable units exactly", () => {
    const har = JSON.parse(
      readFileSync(
        new URL(
          "../recordings/fal_2801268556/seedream-v55-layerize_2824112144/recording.har",
          import.meta.url
        ),
        "utf8"
      )
    ) as {
      log: {
        entries: Array<{
          request: { postData: { text: string } };
          response: {
            status: number;
            headers: Array<{ name: string; value: string }>;
            content: { text: string };
          };
        }>;
      };
    };

    const entry = har.log.entries[0];
    expect(entry.response.status).toBe(200);
    const payload = JSON.parse(entry.request.postData.text) as Record<
      string,
      unknown
    >;
    const body = JSON.parse(entry.response.content.text) as {
      images: unknown[];
      layers: unknown[];
    };
    const billableUnitsHeader = entry.response.headers.find(
      (h) => h.name.toLowerCase() === "x-fal-billable-units"
    )?.value;
    expect(billableUnitsHeader).toBe("2.4");
    expect(body.images).toHaveLength(2);
    expect(body.layers).toHaveLength(2);

    const billedUsd = Number(billableUnitsHeader) * 0.03;
    const result = estimate(payload, { outputImages: body.images.length });
    expect(result.usd).toBeCloseTo(billedUsd, 10);
    expect(result.usd).toBeCloseTo(0.072, 10);
    expect(result.breakdown.units).toBe(2);
    expect(result.breakdown.perUnitUsd).toBe(0.03);
    expect(result.breakdown.extraUsd).toBe(0.012);
    expect(result.warnings).toEqual([]);
  });

  it.each([
    [
      "auto_1K, max_images 2, outputImages 2 (planned recording)",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: 2 },
      { outputImages: 2 },
      0.072,
      2,
      0.03,
      0,
    ],
    [
      "auto_1.5K, outputImages 3 (card example)",
      { image_url: URL_SAMPLE, image_size: "auto_1.5K" },
      { outputImages: 3 },
      0.102,
      3,
      0.03,
      0,
    ],
    [
      "auto_2K, outputImages 3 (card example)",
      { image_url: URL_SAMPLE, image_size: "auto_2K" },
      { outputImages: 3 },
      0.1335,
      3,
      0.0405,
      0,
    ],
    [
      "auto_1K, max_images 2, no hints (count bound)",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: 2 },
      undefined,
      0.072,
      2,
      0.03,
      1,
    ],
    [
      "auto_2K, default cap, no hints (count bound)",
      { image_url: URL_SAMPLE, image_size: "auto_2K" },
      undefined,
      1.227,
      30,
      0.0405,
      1,
    ],
    [
      "image_url only, default request, no hints (count + rate bound)",
      { image_url: URL_SAMPLE },
      undefined,
      1.227,
      30,
      0.0405,
      2,
    ],
    [
      "auto, max_images 6, outputImages 6 (rate bound)",
      { image_url: URL_SAMPLE, image_size: "auto", max_images: 6 },
      { outputImages: 6 },
      0.255,
      6,
      0.0405,
      1,
    ],
    [
      "image_url only, outputImages 3, source 1776x998",
      { image_url: URL_SAMPLE },
      { outputImages: 3, inputWidth: 1776, inputHeight: 998 },
      0.102,
      3,
      0.03,
      0,
    ],
    [
      "auto, max_images 6, outputImages 6, source 2512x1680 (fal page sample)",
      { image_url: URL_SAMPLE, image_size: "auto", max_images: 6 },
      { outputImages: 6, inputWidth: 2512, inputHeight: 1680 },
      0.255,
      6,
      0.0405,
      0,
    ],
    [
      "image_url only, boundary 1740x1500 = 2,610,000",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputWidth: 1740, inputHeight: 1500 },
      0.072,
      2,
      0.03,
      0,
    ],
    [
      "image_url only, boundary 1741x1500 = 2,611,500",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputWidth: 1741, inputHeight: 1500 },
      0.093,
      2,
      0.0405,
      0,
    ],
    [
      "image_url only, small source 843x461",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputWidth: 843, inputHeight: 461 },
      0.072,
      2,
      0.03,
      0,
    ],
    [
      "image_url only, source 768x1024 (cat1.jpg), no count (count bound)",
      { image_url: URL_SAMPLE },
      { inputWidth: 768, inputHeight: 1024 },
      0.912,
      30,
      0.03,
      1,
    ],
    [
      "auto_1K, max_images 2, outputImages 2, large source 4000x3000 (tier wins)",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: 2 },
      { outputImages: 2, inputWidth: 4000, inputHeight: 3000 },
      0.072,
      2,
      0.03,
      0,
    ],
    [
      "auto_1K, outputImages 1 (base image only)",
      { image_url: URL_SAMPLE, image_size: "auto_1K" },
      { outputImages: 1 },
      0.042,
      1,
      0.03,
      0,
    ],
    [
      "auto_2K, max_images 100, no hints (count bound)",
      { image_url: URL_SAMPLE, image_size: "auto_2K", max_images: 100 },
      undefined,
      4.062,
      100,
      0.0405,
      1,
    ],
  ] as [
    string,
    Record<string, unknown>,
    CostHints | undefined,
    number,
    number,
    number,
    number,
  ][])(
    "prices %s",
    (_label, payload, costHints, usd, units, perUnitUsd, warningCount) => {
      const result = estimate(payload, costHints);
      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.breakdown.units).toBe(units);
      expect(result.breakdown.perUnitUsd).toBe(perUnitUsd);
      expect(result.breakdown.extraUsd).toBe(0.012);
      expect(result.warnings).toHaveLength(warningCount);
    }
  );

  it("emits separate upper-bound warnings for count and auto rate and clears each independently", () => {
    const both = estimate({ image_url: URL_SAMPLE });
    expect(both.warnings).toHaveLength(2);
    const [countWarn, rateWarn] = both.warnings;
    expect(countWarn).toContain("upper bound");
    expect(countWarn).toContain("costHints.outputImages");
    expect(rateWarn).toContain("upper bound");
    expect(rateWarn).toContain("costHints.inputWidth");
    expect(rateWarn).toContain("costHints.inputHeight");

    const withCount = estimate({ image_url: URL_SAMPLE }, { outputImages: 6 });
    expect(withCount.warnings).toEqual([rateWarn]);

    const withSource = estimate(
      { image_url: URL_SAMPLE },
      { inputWidth: 768, inputHeight: 1024 }
    );
    expect(withSource.warnings).toEqual([countWarn]);

    const withBoth = estimate(
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputWidth: 768, inputHeight: 1024 }
    );
    expect(withBoth.warnings).toEqual([]);
  });

  it.each([
    [
      "lone inputWidth",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputWidth: 1000 },
      ["costHints.inputWidth", "costHints.inputHeight"],
    ],
    [
      "lone inputHeight",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputHeight: 1000 },
      ["costHints.inputWidth", "costHints.inputHeight"],
    ],
    [
      "non-integer inputHeight",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputWidth: 1000, inputHeight: 10.5 },
      ["costHints.inputWidth", "costHints.inputHeight"],
    ],
    [
      "zero inputWidth",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputWidth: 0, inputHeight: 1000 },
      ["costHints.inputWidth", "costHints.inputHeight"],
    ],
    [
      "outputImages above max_images",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: 2 },
      { outputImages: 3 },
      ["costHints.outputImages"],
    ],
    [
      "outputImages 0",
      { image_url: URL_SAMPLE, image_size: "auto_1K" },
      { outputImages: 0 },
      ["costHints.outputImages"],
    ],
    [
      "fractional outputImages",
      { image_url: URL_SAMPLE, image_size: "auto_1K" },
      { outputImages: 1.5 },
      ["costHints.outputImages"],
    ],
    [
      "max_images 1",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: 1 },
      undefined,
      ["max_images"],
    ],
    [
      "max_images 101",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: 101 },
      undefined,
      ["max_images"],
    ],
    [
      "string max_images",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: "3" },
      undefined,
      ["max_images"],
    ],
    [
      "image_size auto_4K",
      { image_url: URL_SAMPLE, image_size: "auto_4K" },
      { outputImages: 2 },
      ["image_size"],
    ],
    [
      "image_size square_hd",
      { image_url: URL_SAMPLE, image_size: "square_hd" },
      { outputImages: 2 },
      ["image_size"],
    ],
    [
      "image_size custom object",
      { image_url: URL_SAMPLE, image_size: { width: 1024, height: 1024 } },
      { outputImages: 2 },
      ["image_size"],
    ],
    [
      "missing image_url",
      { image_size: "auto_1K" },
      { outputImages: 2 },
      ["image_url"],
    ],
  ] as [string, Record<string, unknown>, CostHints | undefined, string[]][])(
    "fails closed for %s",
    (_label, payload, costHints, expectedSubstrings) => {
      const result = estimate(payload, costHints);
      expect(result.usd).toBe(0);
      expect(result.warnings.length).toBeGreaterThan(0);
      const joined = result.warnings.join("\n");
      for (const expected of expectedSubstrings) {
        expect(joined).toContain(expected);
      }
    }
  );
});
