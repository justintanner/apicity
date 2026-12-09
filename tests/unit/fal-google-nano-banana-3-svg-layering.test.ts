import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalNanoBanana3SvgLayeringParsedRequest,
  type FalNanoBanana3SvgLayeringRequest,
  type FalNanoBanana3SvgLayeringRequestInput,
  type FalNanoBanana3SvgLayeringResponse,
  type FalRunNamespace,
  type FalRunNanoBanana3Namespace,
} from "@apicity/fal";
import {
  FalNanoBanana3SvgLayeringRequestSchema as schema,
  FAL_ENDPOINT_REQUEST_SCHEMAS,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  fal as falPricing,
  FAL_DYNAMIC_BILLED_UNITS,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-12-09
// (sha256 3d651646555bda5405dbb9be79d7654ca16e0b515e779bd0488668523918a1d5).
const endpoint = "google/nano-banana-3/svg-layering";
// The recorded call: a short prompt at 1K with minimal thinking, no images.
const recorded = {
  prompt: "A flat icon of a yellow sun above a blue wave",
  resolution: "1K",
  thinking_level: "minimal",
} satisfies FalNanoBanana3SvgLayeringRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

function urls(count: number): string[] {
  return Array.from(
    { length: count },
    (_, index) => `https://example.com/${index}.png`
  );
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Nano Banana 3 SVG layering contract", () => {
  it("exposes the leaf on both run aliases and the queue registry", () => {
    const provider = createFal({ apiKey: "test-key" });
    const leaf = provider.run.nanoBanana3.svgLayering;
    expect(leaf).toBe(provider.post.run.nanoBanana3.svgLayering);
    expect(leaf).not.toBe(provider.run.nanoBanana3.layerDecomposition);
    expect(leaf).not.toBe(provider.run.nanoBanana3.textToImage);
    expect(leaf.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<
      FalRunNamespace["nanoBanana3"]
    >().toEqualTypeOf<FalRunNanoBanana3Namespace>();
    expectTypeOf(leaf).toEqualTypeOf<
      FalRunNanoBanana3Namespace["svgLayering"]
    >();
    expectTypeOf(leaf)
      .parameter(0)
      .toEqualTypeOf<FalNanoBanana3SvgLayeringRequest>();
    expectTypeOf(
      leaf
    ).returns.resolves.toEqualTypeOf<FalNanoBanana3SvgLayeringResponse>();
    expectTypeOf<FalNanoBanana3SvgLayeringRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalNanoBanana3SvgLayeringRequestInput>().toEqualTypeOf<FalNanoBanana3SvgLayeringRequest>();
    expectTypeOf<FalNanoBanana3SvgLayeringParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
    // The live Output requires svg; preview_image is an optional nullable
    // ImageFile and description is optional (default "").
    expectTypeOf<FalNanoBanana3SvgLayeringResponse>().toEqualTypeOf<{
      svg: {
        url: string;
        content_type?: string | null;
        file_name?: string | null;
        file_size?: number | null;
      };
      preview_image?: {
        url: string;
        content_type?: string | null;
        file_name?: string | null;
        file_size?: number | null;
        width?: number | null;
        height?: number | null;
      } | null;
      description?: string;
    }>();
  });

  it("posts the body unchanged to fal.run with the key header", async () => {
    // The recorded response, with the CDN URLs replaced.
    const mockFetch = vi.fn().mockResolvedValue(
      jsonResponse({
        svg: {
          url: "https://example.com/layered.svg",
          content_type: "image/svg+xml",
          file_name: "layered.svg",
          file_size: 1231,
        },
        preview_image: {
          url: "https://example.com/preview.png",
          content_type: "image/png",
          file_name: "preview.png",
          file_size: null,
          width: 800,
          height: 800,
        },
        description: "",
      })
    );
    const provider = createFal({
      apiKey: "fal-test-key",
      fetch: mockFetch as unknown as typeof fetch,
    });
    const result = await provider.run.nanoBanana3.svgLayering(recorded);
    expect(result.svg.url).toBe("https://example.com/layered.svg");
    expect(result.svg.content_type).toBe("image/svg+xml");
    expect(result.preview_image?.width).toBe(800);
    expect(result.description).toBe("");
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [
      RequestInfo | URL,
      RequestInit,
    ];
    expect(String(url)).toBe(
      "https://fal.run/google/nano-banana-3/svg-layering"
    );
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Key fal-test-key",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init.body))).toEqual(recorded);
  });

  it("follows the live field order, requires prompt and fills the documented defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "system_prompt",
      "image_urls",
      "aspect_ratio",
      "resolution",
      "thinking_level",
      "seed",
      "sync_mode",
      "safety_tolerance",
    ]);
    // The default resolution is 1K and the default thinking level is medium,
    // unlike layer decomposition (2K, high).
    expect(schema.parse({ prompt: "abc" })).toEqual({
      prompt: "abc",
      system_prompt: "",
      aspect_ratio: "auto",
      resolution: "1K",
      thinking_level: "medium",
      sync_mode: false,
      safety_tolerance: "4",
    });
    // A missing prompt is what fal's validator refused with a 422 on
    // 2026-12-09.
    const missing = schema.safeParse({ resolution: "1K" });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([
      ["prompt"],
    ]);
    // fal ignored unknown output_format and background fields in the same
    // probes.
    expect(accepts({ output_format: "gif" })).toBe(true);
    expect(accepts({ background: "sideways" })).toBe(true);
  });

  it("bounds prompt to 3 to 50000 characters and never takes null", () => {
    // 3 and 50000 passed, and 2, 50001 and null were refused, by fal's
    // validator on 2026-12-09.
    expect(accepts({ prompt: "abc" })).toBe(true);
    expect(accepts({ prompt: "x".repeat(50000) })).toBe(true);
    for (const prompt of ["ab", "x".repeat(50001), null])
      expect(accepts({ prompt })).toBe(false);
  });

  it("caps system_prompt at 50000 characters and never takes null", () => {
    // 50000 passed, and 50001 and null were refused, on 2026-12-09.
    expect(accepts({ system_prompt: "" })).toBe(true);
    expect(accepts({ system_prompt: "x".repeat(50000) })).toBe(true);
    for (const system_prompt of ["x".repeat(50001), null])
      expect(accepts({ system_prompt })).toBe(false);
  });

  it("takes up to fourteen reference image URLs, never null", () => {
    // 0 and 14 passed, and 15, null, a bare string and a number item were
    // refused, by fal's validator on 2026-12-09.
    for (const image_urls of [[], urls(1), urls(14)])
      expect(accepts({ image_urls })).toBe(true);
    for (const image_urls of [urls(15), null, "https://example.com/0.png", [1]])
      expect(accepts({ image_urls })).toBe(false);
  });

  it("accepts the fifteen aspect ratios or null", () => {
    for (const aspect_ratio of [
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
      null,
    ])
      expect(accepts({ aspect_ratio })).toBe(true);
    // "2:1" is the value fal's validator refused with a 422 on 2026-12-09.
    expect(accepts({ aspect_ratio: "2:1" })).toBe(false);
  });

  it("accepts the 1K to 8K tiers, never null", () => {
    // 8K passed, and 16K and null were refused, on 2026-12-09.
    for (const resolution of ["1K", "2K", "4K", "8K"])
      expect(accepts({ resolution })).toBe(true);
    for (const resolution of ["16K", "2k", null])
      expect(accepts({ resolution })).toBe(false);
  });

  it("accepts the three thinking levels or null", () => {
    for (const thinking_level of ["minimal", "medium", "high", null])
      expect(accepts({ thinking_level })).toBe(true);
    // "max" is the value fal's validator refused with a 422 on 2026-12-09.
    expect(accepts({ thinking_level: "max" })).toBe(false);
  });

  it("accepts safety_tolerance as the strings 1 to 6", () => {
    for (const level of ["1", "2", "3", "4", "5", "6"])
      expect(accepts({ safety_tolerance: level })).toBe(true);
    // "7" and the number 4 were refused by fal's validator on 2026-12-09.
    for (const level of ["0", "7", 4, null])
      expect(accepts({ safety_tolerance: level })).toBe(false);
  });

  it("takes an integer or null seed and a boolean sync_mode", () => {
    // seed 1.5 was refused and seed null passed on 2026-12-09.
    for (const seed of [0, 42, null]) expect(accepts({ seed })).toBe(true);
    for (const seed of [1.5, "42"]) expect(accepts({ seed })).toBe(false);
    for (const value of [true, false])
      expect(accepts({ sync_mode: value })).toBe(true);
    // "maybe" was refused on 2026-12-09.
    for (const value of ["maybe", 1, null])
      expect(accepts({ sync_mode: value })).toBe(false);
  });

  it("keeps token billing dynamic, below one 1K output image as recorded", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).toContain(endpoint);
    expect(falPricing[endpoint]).toBeUndefined();
    expect(MODEL_SLUGS.fal).not.toHaveProperty(endpoint);
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Nano Banana 3 SVG Layering"
    );
    expect(FAL_DYNAMIC_BILLED_UNITS[endpoint].unit).toContain(
      "including the SVG markup"
    );
    // The recorded bill of 0.015609645 units is less than one 1K output image
    // (1120 tokens at $35.294/1M), so the 800x800 PNG preview was not billed
    // as a 1K image; one whole-token split without image tokens is 2952
    // input and 1179 text+thinking tokens.
    expect((1120 * 35.294) / 1e6).toBeGreaterThan(0.015609645);
    expect((2952 * 1.764 + 1179 * 8.823) / 1e6).toBeCloseTo(0.015609645, 9);
    const estimate = computeEstimate({
      provider: "fal",
      endpoint,
      payload: recorded,
    });
    expect(estimate.usd).toBe(0);
    expect(estimate.warnings.join(" ")).toContain("pricing/estimate");
    expect(estimate.warnings.join(" ")).toContain("$8.823/1M");
  });
});
