import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalBytedanceSeedance2p6FlashReferenceToVideoParsedRequest,
  type FalBytedanceSeedance2p6FlashReferenceToVideoRequest,
  type FalBytedanceSeedance2p6FlashReferenceToVideoRequestInput,
} from "@apicity/fal";
import {
  FalBytedanceSeedance2p6FlashReferenceToVideoRequestSchema as schema,
  FAL_ENDPOINT_REQUEST_SCHEMAS,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";
import type { CostHints } from "../../packages/provider/cost/src/types";

// Pinned against the live queue OpenAPI read on 2026-12-23
// (Seedance26FlashReferenceToVideoInput, ac-e9079l).
const endpoint = "bytedance/seedance-2.6/flash/reference-to-video";
const CAT =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
const recorded = {
  prompt: "The cat in @Image1 blinks slowly.",
  image_urls: [CAT],
  resolution: "720p",
  duration: "4",
  aspect_ratio: "16:9",
} satisfies FalBytedanceSeedance2p6FlashReferenceToVideoRequest;

describe("Seedance 2.6 Flash reference-to-video contract", () => {
  it("mounts the leaf beside image-to-video", () => {
    const provider = createFal({ apiKey: "test-key" });
    const { imageToVideo, referenceToVideo } =
      provider.run.bytedance.seedance2p6.flash;
    expect(imageToVideo).toBeTypeOf("function");
    expect(referenceToVideo).toBe(
      provider.post.run.bytedance.seedance2p6.flash.referenceToVideo
    );
    expect(referenceToVideo.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalBytedanceSeedance2p6FlashReferenceToVideoRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalBytedanceSeedance2p6FlashReferenceToVideoRequestInput>().toEqualTypeOf<FalBytedanceSeedance2p6FlashReferenceToVideoRequest>();
    expectTypeOf<FalBytedanceSeedance2p6FlashReferenceToVideoParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
  });

  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "task",
      "image_urls",
      "video_urls",
      "audio_urls",
      "resolution",
      "duration",
      "aspect_ratio",
      "generate_audio",
      "bitrate_mode",
      "codec",
      "output_format",
      "return_last_frame",
      "seed",
      "end_user_id",
    ]);
    expect(schema.parse({})).toEqual({
      task: "reference",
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
    const accepts = (body: Record<string, unknown>) =>
      schema.safeParse({ ...recorded, ...body }).success;
    for (const body of [
      { task: "auto" },
      { task: "editing", video_urls: ["v"] },
      { task: "extension", video_urls: ["v"] },
      { resolution: "1080p" },
      { duration: "30" },
      { aspect_ratio: "21:9" },
      { codec: "H265", output_format: "mov" },
      { prompt: null, seed: null, end_user_id: null },
    ]) {
      expect(accepts(body), JSON.stringify(body)).toBe(true);
    }
    for (const body of [
      { task: "edit" },
      { resolution: "480p" },
      { resolution: "4k" },
      { duration: "31" },
      { duration: 4 },
      { aspect_ratio: "2:1" },
      { codec: "h264" },
      { seed: 1.5 },
    ]) {
      expect(accepts(body), JSON.stringify(body)).toBe(false);
    }
  });

  it.each([
    ["image_urls", 10],
    ["video_urls", 5],
    ["audio_urls", 5],
  ] as const)("accepts up to the documented %s limit", (field, limit) => {
    const urls = Array<string>(limit).fill("https://example.com/reference");
    expect(schema.safeParse({ [field]: urls }).success).toBe(true);
    expect(schema.safeParse({ [field]: [...urls, urls[0]] }).success).toBe(
      false
    );
  });
});

describe("Seedance 2.6 Flash reference-to-video pricing", () => {
  const estimate = (payload: Record<string, unknown>, costHints?: CostHints) =>
    computeEstimate({ provider: "fal", endpoint, payload, costHints });

  // width x height x (24 x seconds + 1) / 1024, ByteDance's published sizes.
  it.each([
    ["720p", 1280 * 720, 0.0094, 0.0056],
    ["1080p", 1920 * 1080, 0.0084, 0.005],
  ])(
    "prices %s with and without video input",
    (resolution, area, rate, video) => {
      const payload = { ...recorded, resolution };
      const plain = estimate(payload);
      expect(plain.warnings).toEqual([]);
      expect(plain.usd).toBeCloseTo(((area * 97) / 1024 / 1000) * rate, 10);
      const withVideo = estimate(
        { ...payload, video_urls: ["clip"] },
        { inputDurationSeconds: 6 }
      );
      expect(withVideo.warnings).toEqual([]);
      expect(withVideo.usd).toBeCloseTo(
        ((area * (24 * 6 + 97)) / 1024 / 1000) * video,
        10
      );
    }
  );

  // The recorded call returned 1280x720 at 97 frames and billed 87.3 units.
  it("reproduces the recorded bill", () => {
    expect(estimate(recorded).usd).toBeCloseTo(87.3 * 0.0094, 10);
  });

  it("does not charge for audio or image references", () => {
    const base = estimate(recorded).usd;
    expect(estimate({ ...recorded, generate_audio: false }).usd).toBe(base);
    expect(
      estimate({ ...recorded, image_urls: [CAT, CAT], audio_urls: ["a"] }).usd
    ).toBe(base);
  });

  it("prices an edit or extension only from declared tokens", () => {
    for (const task of ["editing", "extension", "auto"]) {
      const payload = { task, video_urls: ["clip"], duration: "4" };
      const bare = estimate(payload, { inputDurationSeconds: 6 });
      expect(bare.usd).toBe(0);
      expect(bare.warnings.join(" ")).toContain(`task '${task}'`);
      expect(bare.warnings.join(" ")).toContain("costHints.videoInputTokens");
      const declared = estimate(payload, {
        videoInputTokens: 1000,
        videoOutputTokens: 2000,
      });
      expect(declared.warnings).toEqual([]);
      expect(declared.usd).toBeCloseTo(3 * 0.0056, 12);
      expect(estimate(payload, { videoOutputTokens: 2000 }).usd).toBe(0);
    }
  });

  it.each<[string, Record<string, unknown>, CostHints | undefined, string]>([
    ["auto aspect", { aspect_ratio: "auto" }, undefined, "aspect_ratio"],
    ["auto duration", { duration: "auto" }, undefined, "durationSeconds"],
    [
      "no clip length",
      { video_urls: ["c"] },
      undefined,
      "inputDurationSeconds",
    ],
    [
      "a clip under 4 s",
      { video_urls: ["c"] },
      { inputDurationSeconds: 3 },
      "under 4 s",
    ],
    ["480p", { resolution: "480p" }, undefined, "prices 720p, 1080p"],
  ])("fails closed on %s", (_name, body, hints, warning) => {
    const { usd, warnings } = estimate({ ...recorded, ...body }, hints);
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
