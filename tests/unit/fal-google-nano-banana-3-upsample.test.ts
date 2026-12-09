import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalNanoBanana3UpsampleParsedRequest,
  type FalNanoBanana3UpsampleRequest,
  type FalNanoBanana3UpsampleRequestInput,
  type FalNanoBanana3UpsampleResponse,
  type FalRunNamespace,
  type FalRunNanoBanana3Namespace,
} from "@apicity/fal";
import {
  FalNanoBanana3UpsampleRequestSchema as schema,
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
// (sha256 01c8221baf10abec14e380aef964f7a6e992304ca0eea2f4e97863860e2cea8c).
const endpoint = "google/nano-banana-3/upsample";
const cat1 =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
// The recorded call: cat1.jpg at a pinned commit, upsampled to 2K.
const recorded = {
  image_urls: [cat1],
  resolution: "2K",
} satisfies FalNanoBanana3UpsampleRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Nano Banana 3 upsample contract", () => {
  it("exposes the leaf on both run aliases and the queue registry", () => {
    const provider = createFal({ apiKey: "test-key" });
    const leaf = provider.run.nanoBanana3.upsample;
    expect(leaf).toBe(provider.post.run.nanoBanana3.upsample);
    expect(leaf).not.toBe(provider.run.nanoBanana3.edit);
    expect(leaf.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<
      FalRunNamespace["nanoBanana3"]
    >().toEqualTypeOf<FalRunNanoBanana3Namespace>();
    expectTypeOf(leaf).toEqualTypeOf<FalRunNanoBanana3Namespace["upsample"]>();
    expectTypeOf(leaf)
      .parameter(0)
      .toEqualTypeOf<FalNanoBanana3UpsampleRequest>();
    expectTypeOf(
      leaf
    ).returns.resolves.toEqualTypeOf<FalNanoBanana3UpsampleResponse>();
    expectTypeOf<FalNanoBanana3UpsampleRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalNanoBanana3UpsampleRequestInput>().toEqualTypeOf<FalNanoBanana3UpsampleRequest>();
    expectTypeOf<FalNanoBanana3UpsampleParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
    // Upsampling returns images only: no description, unlike edit.
    expectTypeOf<FalNanoBanana3UpsampleResponse>().toEqualTypeOf<{
      images: {
        url: string;
        content_type?: string | null;
        file_name?: string | null;
        file_size?: number | null;
        width?: number | null;
        height?: number | null;
      }[];
    }>();
  });

  it("posts the body unchanged to fal.run with the key header", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      jsonResponse({
        images: [
          { url: "https://example.com/cat.png", width: 1536, height: 2048 },
        ],
      })
    );
    const provider = createFal({
      apiKey: "fal-test-key",
      fetch: mockFetch as unknown as typeof fetch,
    });
    const result = await provider.run.nanoBanana3.upsample(recorded);
    expect(result.images[0].url).toBe("https://example.com/cat.png");
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [
      RequestInfo | URL,
      RequestInit,
    ];
    expect(String(url)).toBe("https://fal.run/google/nano-banana-3/upsample");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Key fal-test-key",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init.body))).toEqual(recorded);
  });

  it("requires image_urls and fills the documented defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "image_urls",
      "resolution",
      "output_format",
      "sync_mode",
      "safety_tolerance",
    ]);
    expect(schema.parse({ image_urls: [cat1] })).toEqual({
      image_urls: [cat1],
      resolution: "2K",
      output_format: "png",
      sync_mode: false,
      safety_tolerance: "4",
    });
    // A missing image_urls is what fal's validator refused with a 422 on
    // 2026-12-09.
    const missing = schema.safeParse({});
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([
      ["image_urls"],
    ]);
    // fal ignored an unknown prompt field in the same probes.
    expect(accepts({ prompt: "sharpen" })).toBe(true);
  });

  it("bounds image_urls at one to fourteen strings", () => {
    // 14 passed and 0 and 15 were refused by fal's validator on 2026-12-09.
    for (const count of [1, 2, 14])
      expect(accepts({ image_urls: Array(count).fill(cat1) })).toBe(true);
    for (const count of [0, 15])
      expect(accepts({ image_urls: Array(count).fill(cat1) })).toBe(false);
    for (const images of [null, cat1, [1], [null]])
      expect(accepts({ image_urls: images })).toBe(false);
  });

  it("accepts only the 2K, 4K and 8K tiers", () => {
    for (const resolution of ["2K", "4K", "8K"])
      expect(accepts({ resolution })).toBe(true);
    // 1K is the value fal's validator refused with a 422 on 2026-12-09:
    // upsampling has no 1K tier.
    for (const resolution of ["1K", "0.5K", "16K", "2k", null])
      expect(accepts({ resolution })).toBe(false);
  });

  it("accepts only the documented output formats", () => {
    for (const format of ["jpeg", "png", "webp"])
      expect(accepts({ output_format: format })).toBe(true);
    // gif is the value fal's validator refused with a 422 on 2026-12-09.
    for (const format of ["gif", "jpg", null])
      expect(accepts({ output_format: format })).toBe(false);
  });

  it("accepts safety_tolerance as the strings 1 to 6", () => {
    for (const level of ["1", "2", "3", "4", "5", "6"])
      expect(accepts({ safety_tolerance: level })).toBe(true);
    // "7" is the value fal's validator refused with a 422 on 2026-12-09.
    for (const level of ["0", "7", 4, null])
      expect(accepts({ safety_tolerance: level })).toBe(false);
  });

  it("takes sync_mode as a boolean", () => {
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
      "Nano Banana 3 Upsample"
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
