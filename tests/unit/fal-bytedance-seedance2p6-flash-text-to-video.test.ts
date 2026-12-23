import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalBytedanceSeedance2p6FlashTextToVideoParsedRequest,
  type FalBytedanceSeedance2p6FlashTextToVideoRequest,
  type FalBytedanceSeedance2p6FlashTextToVideoRequestInput,
} from "@apicity/fal";
import {
  FalBytedanceSeedance2p6FlashTextToVideoRequestSchema as schema,
  FAL_ENDPOINT_REQUEST_SCHEMAS,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-12-23
// (Seedance26FlashTextToVideoInput, ac-fzfdnj).
const endpoint = "bytedance/seedance-2.6/flash/text-to-video";
const recorded = {
  prompt: "A paper boat drifts across a still pond.",
  resolution: "720p",
  duration: "4",
  aspect_ratio: "16:9",
} satisfies FalBytedanceSeedance2p6FlashTextToVideoRequest;

describe("Seedance 2.6 Flash text-to-video contract", () => {
  it("mounts the leaf beside its siblings", () => {
    const provider = createFal({ apiKey: "test-key" });
    const { flash } = provider.run.bytedance.seedance2p6;
    expect(Object.keys(flash).sort()).toEqual([
      "imageToVideo",
      "referenceToVideo",
      "textToVideo",
    ]);
    expect(flash.textToVideo).toBe(
      provider.post.run.bytedance.seedance2p6.flash.textToVideo
    );
    expect(flash.textToVideo.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalBytedanceSeedance2p6FlashTextToVideoRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalBytedanceSeedance2p6FlashTextToVideoRequestInput>().toEqualTypeOf<FalBytedanceSeedance2p6FlashTextToVideoRequest>();
    expectTypeOf<FalBytedanceSeedance2p6FlashTextToVideoParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
  });

  it("requires a prompt and applies the documented defaults", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ prompt: null }).success).toBe(false);
    expect(schema.parse({ prompt: "A paper boat." })).toEqual({
      prompt: "A paper boat.",
      resolution: "720p",
      duration: "auto",
      aspect_ratio: "auto",
      generate_audio: true,
      bitrate_mode: "standard",
      codec: "auto",
      output_format: "mp4",
      return_last_frame: false,
    });
    // The live Input has no seed and no media fields.
    expect(Object.keys(schema.shape).sort()).toEqual([
      "aspect_ratio",
      "bitrate_mode",
      "codec",
      "duration",
      "end_user_id",
      "generate_audio",
      "output_format",
      "prompt",
      "resolution",
      "return_last_frame",
    ]);
  });

  it("accepts the live enums and rejects what 2.6 Flash does not offer", () => {
    const accepts = (body: Record<string, unknown>) =>
      schema.safeParse({ ...recorded, ...body }).success;
    for (const body of [
      { resolution: "1080p" },
      { duration: "auto" },
      { duration: "30" },
      { aspect_ratio: "21:9" },
      { bitrate_mode: "high" },
      { codec: "H265", output_format: "mov" },
      { end_user_id: null },
    ])
      expect(accepts(body), JSON.stringify(body)).toBe(true);
    for (const body of [
      { resolution: "480p" },
      { resolution: "4k" },
      { duration: "3" },
      { duration: "31" },
      { duration: 4 },
      { aspect_ratio: "5:4" },
      { codec: "h264" },
    ])
      expect(accepts(body), JSON.stringify(body)).toBe(false);
  });
});

describe("Seedance 2.6 Flash text-to-video pricing", () => {
  const estimate = (body: Record<string, unknown>) =>
    computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...recorded, ...body },
    });

  // width x height x (24 x 4 + 1) / 1024, ByteDance's published sizes.
  it.each([
    ["720p", 1280 * 720, 0.0094],
    ["1080p", 1920 * 1080, 0.0084],
  ])("prices %s, with or without audio", (resolution, area, rate) => {
    for (const generate_audio of [true, false]) {
      const { usd, warnings } = estimate({ resolution, generate_audio });
      expect(warnings).toEqual([]);
      expect(usd).toBeCloseTo(((area * 97) / 1024 / 1000) * rate, 10);
    }
  });

  // The recorded call returned 1280x720 at 97 frames and billed 87.3 units.
  it("reproduces the recorded bill", () => {
    expect(estimate({}).usd).toBeCloseTo(87.3 * 0.0094, 10);
  });

  it.each([
    ["auto aspect", { aspect_ratio: "auto" }, "aspect_ratio"],
    ["auto duration", { duration: "auto" }, "durationSeconds"],
    ["480p", { resolution: "480p" }, "prices 720p, 1080p"],
  ])("fails closed on %s", (_name, body, warning) => {
    const { usd, warnings } = estimate(body);
    expect(usd).toBe(0);
    expect(warnings.join(" ")).toContain(warning);
  });

  it("carries the card's source, slug and display name", () => {
    expect(falPricing[endpoint]?.source).toEqual({
      url: `https://fal.ai/models/${endpoint}`,
      asOf: "2026-12-23",
    });
    expect(MODEL_SLUGS.fal[endpoint]).toBe("sd2p6flash");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Seedance 2.6 Flash");
  });
});
