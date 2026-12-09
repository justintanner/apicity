import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalNanoBanana3LayerDecompositionParsedRequest,
  type FalNanoBanana3LayerDecompositionRequest,
  type FalNanoBanana3LayerDecompositionRequestInput,
  type FalNanoBanana3LayerDecompositionResponse,
  type FalRunNamespace,
  type FalRunNanoBanana3Namespace,
} from "@apicity/fal";
import {
  FalNanoBanana3LayerDecompositionRequestSchema as schema,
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
// (sha256 612dc144f81f6099b50b4e60ce87d4cc8ca157954d2d5e69ba42e9afde84b4e6).
const endpoint = "google/nano-banana-3/layer-decomposition";
const cat1 =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
// The recorded call: cat1.jpg split into three layers at 1K, minimal thinking.
const recorded = {
  image_url: cat1,
  num_layers: 3,
  resolution: "1K",
  thinking_level: "minimal",
} satisfies FalNanoBanana3LayerDecompositionRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

function names(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `layer ${index}`);
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Nano Banana 3 layer decomposition contract", () => {
  it("exposes the leaf on both run aliases and the queue registry", () => {
    const provider = createFal({ apiKey: "test-key" });
    const leaf = provider.run.nanoBanana3.layerDecomposition;
    expect(leaf).toBe(provider.post.run.nanoBanana3.layerDecomposition);
    expect(leaf).not.toBe(provider.run.nanoBanana3.segment);
    expect(leaf).not.toBe(provider.run.nanoBanana3.edit);
    expect(leaf.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<
      FalRunNamespace["nanoBanana3"]
    >().toEqualTypeOf<FalRunNanoBanana3Namespace>();
    expectTypeOf(leaf).toEqualTypeOf<
      FalRunNanoBanana3Namespace["layerDecomposition"]
    >();
    expectTypeOf(leaf)
      .parameter(0)
      .toEqualTypeOf<FalNanoBanana3LayerDecompositionRequest>();
    expectTypeOf(
      leaf
    ).returns.resolves.toEqualTypeOf<FalNanoBanana3LayerDecompositionResponse>();
    expectTypeOf<FalNanoBanana3LayerDecompositionRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalNanoBanana3LayerDecompositionRequestInput>().toEqualTypeOf<FalNanoBanana3LayerDecompositionRequest>();
    expectTypeOf<FalNanoBanana3LayerDecompositionParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
    // The live Output requires layers; description is optional (default "").
    expectTypeOf<FalNanoBanana3LayerDecompositionResponse>().toEqualTypeOf<{
      layers: {
        url: string;
        content_type?: string | null;
        file_name?: string | null;
        file_size?: number | null;
        width?: number | null;
        height?: number | null;
      }[];
      description?: string;
    }>();
  });

  it("posts the body unchanged to fal.run with the key header", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      jsonResponse({
        layers: [
          { url: "https://example.com/0.png", width: 864, height: 1152 },
          { url: "https://example.com/1.png", width: 864, height: 1152 },
          { url: "https://example.com/2.png", width: 864, height: 1152 },
        ],
        description: "",
      })
    );
    const provider = createFal({
      apiKey: "fal-test-key",
      fetch: mockFetch as unknown as typeof fetch,
    });
    const result = await provider.run.nanoBanana3.layerDecomposition(recorded);
    expect(result.layers.map((layer) => layer.url)).toEqual([
      "https://example.com/0.png",
      "https://example.com/1.png",
      "https://example.com/2.png",
    ]);
    expect(result.description).toBe("");
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [
      RequestInfo | URL,
      RequestInit,
    ];
    expect(String(url)).toBe(
      "https://fal.run/google/nano-banana-3/layer-decomposition"
    );
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Key fal-test-key",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init.body))).toEqual(recorded);
  });

  it("follows the live field order, requires image_url and fills the documented defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "image_url",
      "layers",
      "num_layers",
      "prompt",
      "aspect_ratio",
      "resolution",
      "thinking_level",
      "seed",
      "sync_mode",
      "safety_tolerance",
    ]);
    // The default resolution is 2K, not the card's "by default we use 1K",
    // and the default thinking level is high, not medium as on segment.
    expect(schema.parse({ image_url: cat1 })).toEqual({
      image_url: cat1,
      num_layers: 4,
      prompt: "",
      aspect_ratio: "auto",
      resolution: "2K",
      thinking_level: "high",
      sync_mode: false,
      safety_tolerance: "4",
    });
    // A missing image_url is what fal's validator refused with a 422 on
    // 2026-12-09.
    const missing = schema.safeParse({ num_layers: 3 });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([
      ["image_url"],
    ]);
    expect(accepts({ image_url: {} })).toBe(false);
    // fal ignored an unknown output_format field in the same probes.
    expect(accepts({ output_format: "gif" })).toBe(true);
  });

  it("bounds num_layers to the integers 3 to 6", () => {
    // 3 and 6 passed, and 2, 7, 3.5 and null were refused, by fal's
    // validator on 2026-12-09.
    for (const num_layers of [3, 4, 5, 6])
      expect(accepts({ num_layers })).toBe(true);
    for (const num_layers of [2, 7, 3.5, null, "4"])
      expect(accepts({ num_layers })).toBe(false);
  });

  it("takes three to six layer descriptions or null", () => {
    // 3 and 6 items and null passed, and 0, 2 and 7 items and a bare string
    // were refused, by fal's validator on 2026-12-09.
    for (const layers of [names(3), names(4), names(6), null])
      expect(accepts({ layers })).toBe(true);
    for (const layers of [[], names(2), names(7), "background", [1, 2, 3]])
      expect(accepts({ layers })).toBe(false);
    // layers overrides num_layers; fal accepted 3 layers beside num_layers 5.
    expect(accepts({ layers: names(3), num_layers: 5 })).toBe(true);
  });

  it("caps prompt at 50000 characters and never takes null", () => {
    // 50000 passed, and 50001 and null were refused, by fal's validator on
    // 2026-12-09.
    expect(accepts({ prompt: "x".repeat(50000) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(50001) })).toBe(false);
    expect(accepts({ prompt: null })).toBe(false);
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

  it("accepts the 1K to 8K tiers", () => {
    for (const resolution of ["1K", "2K", "4K", "8K"])
      expect(accepts({ resolution })).toBe(true);
    // "16K" is the guaranteed error every 2026-12-09 probe carried.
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
    // "7" is the value fal's validator refused with a 422 on 2026-12-09.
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

  it("keeps token billing dynamic, each layer billed as an output image", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).toContain(endpoint);
    expect(falPricing[endpoint]).toBeUndefined();
    expect(MODEL_SLUGS.fal).not.toHaveProperty(endpoint);
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Nano Banana 3 Layer Decomposition"
    );
    expect(FAL_DYNAMIC_BILLED_UNITS[endpoint].unit).toContain(
      "each layer billed as one output image"
    );
    // Three 1K layers are 3 x 1120 output image tokens at $35.294/1M; the
    // recorded bill of 0.127531866 units leaves 0.008944026 for input and
    // text+thinking tokens.
    expect((3 * 1120 * 35.294) / 1e6).toBeCloseTo(0.11858784, 9);
    expect((1219 * 1.764 + 770 * 8.823 + 3360 * 35.294) / 1e6).toBeCloseTo(
      0.127531866,
      9
    );
    const estimate = computeEstimate({
      provider: "fal",
      endpoint,
      payload: recorded,
    });
    expect(estimate.usd).toBe(0);
    expect(estimate.warnings.join(" ")).toContain("pricing/estimate");
    expect(estimate.warnings.join(" ")).toContain("$35.294/1M");
  });
});
