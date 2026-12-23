import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalBytedanceSeedance2p6TextToVideoParsedRequest,
  type FalBytedanceSeedance2p6TextToVideoRequest,
  type FalBytedanceSeedance2p6TextToVideoRequestInput,
} from "@apicity/fal";
import {
  FalBytedanceSeedance2p6TextToVideoRequestSchema as schema,
  FAL_ENDPOINT_REQUEST_SCHEMAS,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-12-23
// (Seedance26TextToVideoInput, ac-7a7ec3).
const endpoint = "bytedance/seedance-2.6/text-to-video";
const recorded = {
  prompt: "A paper boat drifts across a still pond.",
  resolution: "720p",
  duration: "4",
  aspect_ratio: "16:9",
} satisfies FalBytedanceSeedance2p6TextToVideoRequest;

describe("Seedance 2.6 text-to-video contract", () => {
  it("mounts the leaf beside its siblings", () => {
    const provider = createFal({ apiKey: "test-key" });
    const { seedance2p6 } = provider.run.bytedance;
    expect(Object.keys(seedance2p6).sort()).toEqual([
      "flash",
      "imageToVideo",
      "referenceToVideo",
      "textToVideo",
    ]);
    expect(seedance2p6.textToVideo).toBe(
      provider.post.run.bytedance.seedance2p6.textToVideo
    );
    expect(seedance2p6.textToVideo.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalBytedanceSeedance2p6TextToVideoRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalBytedanceSeedance2p6TextToVideoRequestInput>().toEqualTypeOf<FalBytedanceSeedance2p6TextToVideoRequest>();
    expectTypeOf<FalBytedanceSeedance2p6TextToVideoParsedRequest>().toEqualTypeOf<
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

  it("accepts the live enums and rejects what 2.6 does not offer", () => {
    const accepts = (body: Record<string, unknown>) =>
      schema.safeParse({ ...recorded, ...body }).success;
    for (const body of [
      { resolution: "1080p" },
      { resolution: "4k" },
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
      { duration: "3" },
      { duration: "31" },
      { duration: 4 },
      { aspect_ratio: "5:4" },
      { codec: "h264" },
    ])
      expect(accepts(body), JSON.stringify(body)).toBe(false);
  });
});

describe("Seedance 2.6 text-to-video pricing", () => {
  const estimate = (body: Record<string, unknown>) =>
    computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...recorded, ...body },
    });

  // width x height x (24 x 4 + 1) / 1024, ByteDance's published sizes.
  it.each([
    ["720p", 1280 * 720, 0.0234],
    ["1080p", 1920 * 1080, 0.0256],
    ["4k", 3840 * 2160, 0.0104],
  ])("prices %s, with or without audio", (resolution, area, rate) => {
    for (const generate_audio of [true, false]) {
      const { usd, warnings } = estimate({ resolution, generate_audio });
      expect(warnings).toEqual([]);
      expect(usd).toBeCloseTo(((area * 97) / 1024 / 1000) * rate, 10);
    }
  });

  // The recorded call returned 1280x720 at 97 frames and billed 87.3 units.
  it("reproduces the recorded bill", () => {
    expect(estimate({}).usd).toBeCloseTo(87.3 * 0.0234, 10);
  });

  it.each([
    ["auto aspect", { aspect_ratio: "auto" }, "aspect_ratio"],
    ["auto duration", { duration: "auto" }, "durationSeconds"],
    ["480p", { resolution: "480p" }, "prices 720p, 1080p, 4k"],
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
    expect(MODEL_SLUGS.fal[endpoint]).toBe("sd2p6");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Seedance 2.6");
  });
});
