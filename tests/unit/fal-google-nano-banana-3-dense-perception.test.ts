import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalNanoBanana3DensePerceptionParsedRequest,
  type FalNanoBanana3DensePerceptionRequest,
  type FalNanoBanana3DensePerceptionRequestInput,
  type FalNanoBanana3DensePerceptionResponse,
  type FalRunNamespace,
  type FalRunNanoBanana3Namespace,
} from "@apicity/fal";
import {
  FalNanoBanana3DensePerceptionRequestSchema as schema,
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
// (sha256 7cbfe8cfc53d77fd2630e893647e661fd72e635aa2a7656a87bcf51e57c5bd6c).
const endpoint = "google/nano-banana-3/dense-perception";
const cat1 =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
// The recorded call: the metric depth of cat1.jpg at 1K with minimal
// thinking.
const recorded = {
  image_url: cat1,
  task: "metric_depth",
  resolution: "1K",
  thinking_level: "minimal",
} satisfies FalNanoBanana3DensePerceptionRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Nano Banana 3 dense perception contract", () => {
  it("exposes the leaf on both run aliases and the queue registry", () => {
    const provider = createFal({ apiKey: "test-key" });
    const leaf = provider.run.nanoBanana3.densePerception;
    expect(leaf).toBe(provider.post.run.nanoBanana3.densePerception);
    expect(leaf).not.toBe(provider.run.nanoBanana3.segment);
    expect(leaf).not.toBe(provider.run.nanoBanana3.svgLayering);
    expect(leaf.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<
      FalRunNamespace["nanoBanana3"]
    >().toEqualTypeOf<FalRunNanoBanana3Namespace>();
    expectTypeOf(leaf).toEqualTypeOf<
      FalRunNanoBanana3Namespace["densePerception"]
    >();
    expectTypeOf(leaf)
      .parameter(0)
      .toEqualTypeOf<FalNanoBanana3DensePerceptionRequest>();
    expectTypeOf(
      leaf
    ).returns.resolves.toEqualTypeOf<FalNanoBanana3DensePerceptionResponse>();
    expectTypeOf<FalNanoBanana3DensePerceptionRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalNanoBanana3DensePerceptionRequestInput>().toEqualTypeOf<FalNanoBanana3DensePerceptionRequest>();
    expectTypeOf<FalNanoBanana3DensePerceptionParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
    // The live Output requires image (an ImageFile) and task; description
    // is optional (default "").
    expectTypeOf<FalNanoBanana3DensePerceptionResponse>().toEqualTypeOf<{
      image: {
        url: string;
        content_type?: string | null;
        file_name?: string | null;
        file_size?: number | null;
        width?: number | null;
        height?: number | null;
      };
      task: "instance_segmentation" | "metric_depth" | "surface_normals";
      description?: string;
    }>();
  });

  it("posts the body unchanged to fal.run with the key header", async () => {
    // The recorded response, with the CDN URL replaced.
    const mockFetch = vi.fn().mockResolvedValue(
      jsonResponse({
        image: {
          url: "https://example.com/depth.png",
          content_type: "image/png",
          file_name: "depth.png",
          file_size: null,
          width: 864,
          height: 1152,
        },
        task: "metric_depth",
        description: "",
      })
    );
    const provider = createFal({
      apiKey: "fal-test-key",
      fetch: mockFetch as unknown as typeof fetch,
    });
    const result = await provider.run.nanoBanana3.densePerception(recorded);
    expect(result.image.url).toBe("https://example.com/depth.png");
    expect(result.image.width).toBe(864);
    expect(result.task).toBe("metric_depth");
    expect(result.description).toBe("");
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [
      RequestInfo | URL,
      RequestInit,
    ];
    expect(String(url)).toBe(
      "https://fal.run/google/nano-banana-3/dense-perception"
    );
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Key fal-test-key",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init.body))).toEqual(recorded);
  });

  it("follows the live field order, requires image_url and task and fills the documented defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "image_url",
      "task",
      "target",
      "prompt",
      "aspect_ratio",
      "resolution",
      "thinking_level",
      "seed",
      "sync_mode",
      "safety_tolerance",
    ]);
    // The default resolution is 2K and the default thinking level is high,
    // which the card recommends for dense perception.
    expect(schema.parse({ image_url: cat1, task: "surface_normals" })).toEqual({
      image_url: cat1,
      task: "surface_normals",
      target: "",
      prompt: "",
      aspect_ratio: "auto",
      resolution: "2K",
      thinking_level: "high",
      sync_mode: false,
      safety_tolerance: "4",
    });
    // A missing image_url and a missing task are what fal's validator
    // refused with a 422 on 2026-12-09.
    const missing = schema.safeParse({ resolution: "1K" });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([
      ["image_url"],
      ["task"],
    ]);
    expect(accepts({ image_url: null })).toBe(false);
    // fal ignored unknown output_format and background fields in the same
    // probes.
    expect(accepts({ output_format: "gif" })).toBe(true);
    expect(accepts({ background: "sideways" })).toBe(true);
  });

  it("takes one of the three tasks, never null", () => {
    for (const task of [
      "instance_segmentation",
      "metric_depth",
      "surface_normals",
    ])
      expect(accepts({ task })).toBe(true);
    // "depth" and null were refused by fal's validator on 2026-12-09.
    for (const task of ["depth", null]) expect(accepts({ task })).toBe(false);
  });

  it("caps target at 5000 and prompt at 50000 characters, never null", () => {
    // The bounds passed, and one character more and null were refused, on
    // 2026-12-09.
    expect(accepts({ target: "x".repeat(5000) })).toBe(true);
    for (const target of ["x".repeat(5001), null])
      expect(accepts({ target })).toBe(false);
    expect(
      accepts({ task: "instance_segmentation", target: "cat", prompt: "" })
    ).toBe(true);
    expect(accepts({ prompt: "x".repeat(50000) })).toBe(true);
    for (const prompt of ["x".repeat(50001), null])
      expect(accepts({ prompt })).toBe(false);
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

  it("keeps token billing dynamic, one 1K output image plus input and thinking as recorded", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).toContain(endpoint);
    expect(falPricing[endpoint]).toBeUndefined();
    expect(MODEL_SLUGS.fal).not.toHaveProperty(endpoint);
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Nano Banana 3 Dense Perception"
    );
    expect(FAL_DYNAMIC_BILLED_UNITS[endpoint].unit).toContain(
      "the perception map billed as one output image"
    );
    // The recorded bill of 0.049230278 units is one 1K output image (1120
    // tokens at $35.294/1M) plus 1288 input and 842 text+thinking tokens
    // (the only other whole-token split is 4229 input with 254).
    expect((1120 * 35.294 + 1288 * 1.764 + 842 * 8.823) / 1e6).toBeCloseTo(
      0.049230278,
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
