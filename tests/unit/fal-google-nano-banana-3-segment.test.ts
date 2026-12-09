import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalNanoBanana3SegmentParsedRequest,
  type FalNanoBanana3SegmentRequest,
  type FalNanoBanana3SegmentRequestInput,
  type FalNanoBanana3SegmentResponse,
  type FalRunNamespace,
  type FalRunNanoBanana3Namespace,
} from "@apicity/fal";
import {
  FalNanoBanana3SegmentRequestSchema as schema,
  FAL_ENDPOINT_REQUEST_SCHEMAS,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-12-09
// (sha256 cc40279228b10fed51e895d6817d791618d69d2b07be3ca9aa17de1da45ce622).
const endpoint = "google/nano-banana-3/segment";
const cat1 =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
// The recorded call: one "cat" cutout from cat1.jpg at 1K, minimal thinking.
const recorded = {
  image_url: cat1,
  objects: ["cat"],
  resolution: "1K",
  thinking_level: "minimal",
} satisfies FalNanoBanana3SegmentRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Nano Banana 3 segment contract", () => {
  it("exposes the leaf on both run aliases and the queue registry", () => {
    const provider = createFal({ apiKey: "test-key" });
    const leaf = provider.run.nanoBanana3.segment;
    expect(leaf).toBe(provider.post.run.nanoBanana3.segment);
    expect(leaf).not.toBe(provider.run.nanoBanana3.edit);
    expect(leaf).not.toBe(provider.run.nanoBanana3.upsample);
    expect(leaf.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<
      FalRunNamespace["nanoBanana3"]
    >().toEqualTypeOf<FalRunNanoBanana3Namespace>();
    expectTypeOf(leaf).toEqualTypeOf<FalRunNanoBanana3Namespace["segment"]>();
    expectTypeOf(leaf)
      .parameter(0)
      .toEqualTypeOf<FalNanoBanana3SegmentRequest>();
    expectTypeOf(
      leaf
    ).returns.resolves.toEqualTypeOf<FalNanoBanana3SegmentResponse>();
    expectTypeOf<FalNanoBanana3SegmentRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalNanoBanana3SegmentRequestInput>().toEqualTypeOf<FalNanoBanana3SegmentRequest>();
    expectTypeOf<FalNanoBanana3SegmentParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
    // The live Output requires both images and description.
    expectTypeOf<FalNanoBanana3SegmentResponse>().toEqualTypeOf<{
      images: {
        url: string;
        content_type?: string | null;
        file_name?: string | null;
        file_size?: number | null;
        width?: number | null;
        height?: number | null;
      }[];
      description: string;
    }>();
  });

  it("posts the body unchanged to fal.run with the key header", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      jsonResponse({
        images: [
          { url: "https://example.com/cat.png", width: 864, height: 1152 },
        ],
        description: "",
      })
    );
    const provider = createFal({
      apiKey: "fal-test-key",
      fetch: mockFetch as unknown as typeof fetch,
    });
    const result = await provider.run.nanoBanana3.segment(recorded);
    expect(result.images[0].url).toBe("https://example.com/cat.png");
    expect(result.description).toBe("");
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [
      RequestInfo | URL,
      RequestInit,
    ];
    expect(String(url)).toBe("https://fal.run/google/nano-banana-3/segment");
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
      "objects",
      "marked_image_url",
      "prompt",
      "placement",
      "aspect_ratio",
      "resolution",
      "thinking_level",
      "seed",
      "sync_mode",
      "safety_tolerance",
    ]);
    // The default resolution is 2K, not the card's "by default we use 1K".
    expect(schema.parse({ image_url: cat1, objects: ["cat"] })).toEqual({
      image_url: cat1,
      objects: ["cat"],
      prompt: "",
      placement: "original",
      aspect_ratio: "auto",
      resolution: "2K",
      thinking_level: "medium",
      sync_mode: false,
      safety_tolerance: "4",
    });
    // A missing image_url is what fal's validator refused with a 422 on
    // 2026-12-09.
    const missing = schema.safeParse({ objects: ["cat"] });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([
      ["image_url"],
    ]);
    // fal ignored an unknown output_format field in the same probes.
    expect(accepts({ output_format: "gif" })).toBe(true);
  });

  it("bounds objects at ten strings", () => {
    // 10 and an empty list passed, and 11 and a bare string were refused,
    // by fal's validator on 2026-12-09.
    for (const count of [1, 2, 10])
      expect(accepts({ objects: Array(count).fill("cat") })).toBe(true);
    expect(accepts({ objects: [], prompt: "the cat" })).toBe(true);
    for (const objects of [Array(11).fill("cat"), "cat", [1], null])
      expect(accepts({ objects })).toBe(false);
  });

  it("requires objects, marked_image_url or a prompt", () => {
    // The documented rule: prompt is required when both objects and
    // marked_image_url are omitted. fal's field validation did not report it.
    for (const body of [
      { image_url: cat1 },
      { image_url: cat1, objects: [] },
      { image_url: cat1, prompt: "" },
      { image_url: cat1, marked_image_url: null },
    ]) {
      const result = schema.safeParse(body);
      expect(result.success).toBe(false);
      expect(result.error?.issues).toEqual([
        expect.objectContaining({
          path: ["prompt"],
          message:
            "Provide objects, marked_image_url, or prompt: prompt is required when both objects and marked_image_url are omitted.",
        }),
      ]);
    }
    for (const body of [
      { image_url: cat1, objects: ["cat"] },
      { image_url: cat1, marked_image_url: cat1 },
      { image_url: cat1, prompt: "the cat on the left" },
    ])
      expect(schema.safeParse(body).success).toBe(true);
  });

  it("caps prompt at 50000 characters", () => {
    // 50000 passed and 50001 was refused by fal's validator on 2026-12-09.
    expect(accepts({ prompt: "x".repeat(50000) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(50001) })).toBe(false);
    expect(accepts({ prompt: null })).toBe(false);
  });

  it("accepts only the documented placements, and never null", () => {
    for (const placement of ["original", "centered"])
      expect(accepts({ placement })).toBe(true);
    // "middle" and null are the values fal's validator refused on 2026-12-09.
    for (const placement of ["middle", null])
      expect(accepts({ placement })).toBe(false);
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

  it("takes an integer or null seed, a nullable marked image and a boolean sync_mode", () => {
    for (const seed of [0, 42, null]) expect(accepts({ seed })).toBe(true);
    for (const seed of [1.5, "42"]) expect(accepts({ seed })).toBe(false);
    for (const marked_image_url of [cat1, null])
      expect(accepts({ marked_image_url })).toBe(true);
    expect(accepts({ marked_image_url: 1 })).toBe(false);
    for (const value of [true, false])
      expect(accepts({ sync_mode: value })).toBe(true);
    for (const value of ["true", 1, null])
      expect(accepts({ sync_mode: value })).toBe(false);
  });

  it("keeps token billing dynamic", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).toContain(endpoint);
    expect(falPricing[endpoint]).toBeUndefined();
    expect(MODEL_SLUGS.fal).not.toHaveProperty(endpoint);
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Nano Banana 3 Segment"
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
