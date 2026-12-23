import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalBytedanceSeedance2p6FlashImageToVideoParsedRequest,
  type FalBytedanceSeedance2p6FlashImageToVideoRequest,
  type FalBytedanceSeedance2p6FlashImageToVideoRequestInput,
} from "@apicity/fal";
import {
  FalBytedanceSeedance2p6FlashImageToVideoRequestSchema as schema,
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

// Pinned against the live queue OpenAPI read on 2026-12-23
// (Seedance26FlashImageToVideoInput, ac-duwzh8).
const endpoint = "bytedance/seedance-2.6/flash/image-to-video";
const CAT =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
const recorded = {
  prompt: "The cat blinks slowly and turns its head toward the camera.",
  image_url: CAT,
  resolution: "720p",
  duration: "4",
} satisfies FalBytedanceSeedance2p6FlashImageToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Seedance 2.6 Flash image-to-video contract", () => {
  it("mounts the leaf on bytedance.seedance2p6.flash", () => {
    const provider = createFal({ apiKey: "test-key" });
    const leaf = provider.run.bytedance.seedance2p6.flash.imageToVideo;
    expect(leaf).toBe(
      provider.post.run.bytedance.seedance2p6.flash.imageToVideo
    );
    expect(leaf.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalBytedanceSeedance2p6FlashImageToVideoRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalBytedanceSeedance2p6FlashImageToVideoRequestInput>().toEqualTypeOf<FalBytedanceSeedance2p6FlashImageToVideoRequest>();
    expectTypeOf<FalBytedanceSeedance2p6FlashImageToVideoParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
  });

  it("posts the body unchanged to fal.run with the key header", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          video: { url: "https://example.com/v.mp4" },
          seed: 1,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    const provider = createFal({
      apiKey: "fal-test-key",
      fetch: mockFetch as unknown as typeof fetch,
    });
    await provider.run.bytedance.seedance2p6.flash.imageToVideo(recorded);
    const [url, init] = mockFetch.mock.calls[0] as [
      RequestInfo | URL,
      RequestInit,
    ];
    expect(String(url)).toBe(
      "https://fal.run/bytedance/seedance-2.6/flash/image-to-video"
    );
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Key fal-test-key",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init.body))).toEqual(recorded);
  });

  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "image_url",
      "end_image_url",
      "resolution",
      "duration",
      "aspect_ratio",
      "generate_audio",
      "bitrate_mode",
      "codec",
      "output_format",
      "return_last_frame",
      "end_user_id",
    ]);
    expect(schema.parse({ image_url: CAT })).toEqual({
      image_url: CAT,
      resolution: "720p",
      duration: "auto",
      aspect_ratio: "auto",
      generate_audio: true,
      bitrate_mode: "standard",
      codec: "auto",
      output_format: "mp4",
      return_last_frame: false,
    });
  });

  it("accepts the live enums and rejects what 2.6 Flash does not offer", () => {
    for (const body of [
      { resolution: "1080p" },
      { duration: "auto" },
      { duration: "30" },
      { codec: "H264" },
      { codec: "H265", bitrate_mode: "high" },
      { output_format: "mov" },
      { return_last_frame: true },
      { end_image_url: CAT },
      { end_image_url: null },
      { prompt: null },
      { end_user_id: null },
    ]) {
      expect(accepts(body), JSON.stringify(body)).toBe(true);
    }
    for (const body of [
      { resolution: "480p" },
      { resolution: "4k" },
      { duration: "3" },
      { duration: "31" },
      { duration: 4 },
      { codec: "h264" },
      { output_format: "webm" },
      { aspect_ratio: "16:9" },
      { image_url: undefined },
      { image_url: null },
    ]) {
      expect(accepts(body), JSON.stringify(body)).toBe(false);
    }
  });
});

describe("Seedance 2.6 Flash image-to-video pricing", () => {
  const estimate = (
    payload: Record<string, unknown>,
    videoOutputTokens?: number
  ) =>
    computeEstimate({
      provider: "fal",
      endpoint,
      payload,
      costHints: { videoOutputTokens },
    });

  it.each([
    ["720p", 0.0094],
    ["1080p", 0.0084],
  ])("prices declared %s output tokens at $%f per 1,000", (resolution, usd) => {
    const { usd: total, warnings } = estimate(
      { ...recorded, resolution },
      1000
    );
    expect(total).toBeCloseTo(usd, 12);
    expect(warnings).toEqual([]);
  });

  // The recorded call returned 834x1112 at 97 frames and billed 87.85 units
  // of $0.0094: tokens = width x height x frames / 1024.
  it("reproduces the recorded bill from the output's tokens", () => {
    const tokens = Math.round((834 * 1112 * 97) / 1024);
    expect(tokens / 1000).toBeCloseTo(87.85, 2);
    expect(estimate(recorded, tokens).usd).toBeCloseTo(87.85 * 0.0094, 4);
  });

  it("defaults to 720p and ignores generate_audio", () => {
    expect(estimate({ image_url: CAT }, 1000).usd).toBeCloseTo(0.0094, 12);
    expect(
      estimate({ ...recorded, generate_audio: false }, 1000).usd
    ).toBeCloseTo(0.0094, 12);
  });

  it("asks for tokens, as the output follows the input image", () => {
    for (const resolution of ["720p", "1080p"]) {
      const { usd, warnings } = estimate({ ...recorded, resolution });
      expect(usd).toBe(0);
      expect(warnings.join(" ")).toContain("costHints.videoOutputTokens");
    }
  });

  it("is a priced row with a slug and a display name", () => {
    expect(falPricing[endpoint]?.source).toEqual({
      url: `https://fal.ai/models/${endpoint}`,
      asOf: "2026-12-23",
    });
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS as readonly string[]).not.toContain(
      endpoint
    );
    expect(MODEL_SLUGS.fal[endpoint]).toBe("sd2p6flash");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Seedance 2.6 Flash");
  });
});
