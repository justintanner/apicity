import { describe, it, expect } from "vitest";
import {
  asString,
  asNumber,
  asObject,
  coerceSeconds,
} from "../../packages/provider/cost/src/pricing/helpers";
import {
  PRICING,
  PRICING_AS_OF,
} from "../../packages/provider/cost/src/pricing/index";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
  type SlugProviderId,
} from "../../packages/provider/cost/src/slugs";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { extractActual } from "../../packages/provider/cost/src/actual";
import { classifyEstimate } from "../../packages/provider/cost/src/cost-tier";
import { lookupPaidEndpoint } from "../../packages/provider/cost/src/paid-endpoints";
import type {
  CostHints,
  EstimateRequest,
} from "../../packages/provider/cost/src/types";
// Imported from kie source so the seedance-2 pins below can prove the
// linkage end to end: a payload the shipped SDK schema accepts must land on
// the rate keys this pricing table publishes. Unit tests reaching into kie
// source follow existing precedent (tests/unit/kie-model-input-schemas.test.ts).
import {
  Seedance2RequestSchema,
  Seedance2FastRequestSchema,
  Seedance25RequestSchema,
  Qwen3ProTextToImageRequestSchema,
  Qwen3ProImageToImageRequestSchema,
  QwenTextToImageRequestSchema,
  PixverseV6TextToVideoRequestSchema,
  PixverseV6ImageToVideoRequestSchema,
  PixverseV6ExtendRequestSchema,
  VeoExtendRequestSchema,
  PixverseV6ReferenceToVideoRequestSchema,
  PixverseV6TransitionRequestSchema,
  SeedreamProTextToImageRequestSchema,
  SeedreamProImageToImageRequestSchema,
  SeedreamProLayerDecompositionRequestSchema,
  MiniMaxH3TextToVideoRequestSchema,
  MiniMaxH3ImageToVideoRequestSchema,
  MiniMaxH3ReferenceToVideoRequestSchema,
  Wan22A14bTextToVideoTurboRequestSchema,
  Wan22A14bImageToVideoTurboRequestSchema,
  Wan22A14bSpeechToVideoTurboRequestSchema,
  Wan22AnimateMoveRequestSchema,
  Wan22AnimateReplaceRequestSchema,
  Wan25TextToVideoRequestSchema,
  Wan25ImageToVideoRequestSchema,
  Wan26TextToVideoRequestSchema,
  Wan26ImageToVideoRequestSchema,
  Wan26VideoToVideoRequestSchema,
  BytedanceSeedreamRequestSchema,
  BytedanceSeedreamV4EditRequestSchema,
  BytedanceSeedreamV4TextToImageRequestSchema,
  BytedanceV1LiteImageToVideoRequestSchema,
  BytedanceV1LiteTextToVideoRequestSchema,
  BytedanceV1ProImageToVideoRequestSchema,
  BytedanceV1ProTextToVideoRequestSchema,
  BytedanceV1ProFastImageToVideoRequestSchema,
} from "../../packages/provider/kie/src/zod";

describe("pricing helpers", () => {
  describe("asString", () => {
    it("returns the string when input is a string", () => {
      expect(asString("hello")).toBe("hello");
      expect(asString("")).toBe("");
    });

    it("returns undefined for non-string values", () => {
      expect(asString(42)).toBeUndefined();
      expect(asString(null)).toBeUndefined();
      expect(asString(undefined)).toBeUndefined();
      expect(asString({})).toBeUndefined();
      expect(asString([])).toBeUndefined();
      expect(asString(true)).toBeUndefined();
    });
  });

  describe("asNumber", () => {
    it("returns the number when input is a finite number", () => {
      expect(asNumber(42)).toBe(42);
      expect(asNumber(0)).toBe(0);
      expect(asNumber(3.14)).toBe(3.14);
      expect(asNumber(-1)).toBe(-1);
    });

    it("returns undefined for non-number values", () => {
      expect(asNumber("42")).toBeUndefined();
      expect(asNumber(null)).toBeUndefined();
      expect(asNumber(undefined)).toBeUndefined();
      expect(asNumber({})).toBeUndefined();
      expect(asNumber([])).toBeUndefined();
    });

    it("returns undefined for non-finite numbers", () => {
      expect(asNumber(Infinity)).toBeUndefined();
      expect(asNumber(-Infinity)).toBeUndefined();
      expect(asNumber(NaN)).toBeUndefined();
    });
  });

  describe("asObject", () => {
    it("returns the object when input is a plain object", () => {
      const obj = { a: 1 };
      expect(asObject(obj)).toBe(obj);
      expect(asObject({})).toEqual({});
    });

    it("returns undefined for non-object values", () => {
      expect(asObject("hello")).toBeUndefined();
      expect(asObject(42)).toBeUndefined();
      expect(asObject(null)).toBeUndefined();
      expect(asObject(undefined)).toBeUndefined();
      expect(asObject([])).toBeUndefined();
    });

    it("returns undefined for arrays", () => {
      expect(asObject([1, 2, 3])).toBeUndefined();
    });
  });

  describe("coerceSeconds", () => {
    it("returns number input directly", () => {
      expect(coerceSeconds(5)).toBe(5);
      expect(coerceSeconds(10)).toBe(10);
      expect(coerceSeconds(0)).toBe(0);
      expect(coerceSeconds(3.5)).toBe(3.5);
    });

    it("parses '5s' style strings", () => {
      expect(coerceSeconds("5s")).toBe(5);
      expect(coerceSeconds("10s")).toBe(10);
      expect(coerceSeconds("120s")).toBe(120);
    });

    it("parses bare digit strings", () => {
      expect(coerceSeconds("6")).toBe(6);
      expect(coerceSeconds("30")).toBe(30);
    });

    it("parses decimal strings", () => {
      expect(coerceSeconds("5.5")).toBe(5.5);
      expect(coerceSeconds("5.5s")).toBe(5.5);
    });

    it("returns undefined for non-numeric strings", () => {
      expect(coerceSeconds("hello")).toBeUndefined();
      expect(coerceSeconds("")).toBeUndefined();
      expect(coerceSeconds("s5")).toBeUndefined();
    });

    it("returns undefined for non-finite values", () => {
      expect(coerceSeconds(Infinity)).toBeUndefined();
      expect(coerceSeconds(NaN)).toBeUndefined();
      expect(coerceSeconds(null)).toBeUndefined();
      expect(coerceSeconds(undefined)).toBeUndefined();
    });
  });
});

describe("PRICING data", () => {
  it("has PRICING_AS_OF as a valid date string", () => {
    expect(PRICING_AS_OF).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(
      new Date(PRICING_AS_OF).toISOString().startsWith(PRICING_AS_OF)
    ).toBe(true);
  });

  it("has all expected providers", () => {
    expect(Object.keys(PRICING)).toEqual(
      expect.arrayContaining([
        "alibaba",
        "anthropic",
        "elevenlabs",
        "fireworks",
        "kimicoding",
        "kie",
        "openai",
        "xai",
      ])
    );
  });

  it("alibaba has token-priced models", () => {
    expect(PRICING.alibaba["qwen3.6-plus"]).toMatchObject({
      kind: "tokens",
      rate: { input: 0.276, output: 1.651 },
    });
    expect(PRICING.alibaba["qwen3.5-0.8b"]).toMatchObject({
      kind: "tokens",
      rate: { input: 0.01, output: 0.04 },
    });
  });

  it("alibaba prices every registered image model per image", () => {
    const perImage: Record<string, number> = {
      "qwen-image-2.0": 0.035,
      "qwen-image-2.0-pro": 0.075,
      "qwen-image-edit": 0.045,
      "qwen-image-edit-plus": 0.03,
      "qwen-image-edit-max": 0.075,
      "wan2.7-image": 0.03,
      "wan2.7-image-pro": 0.075,
    };
    for (const [model, rate] of Object.entries(perImage)) {
      expect(PRICING.alibaba[model]).toMatchObject({
        kind: "perUnit",
        unit: "images",
        rates: { "": rate },
      });
    }
  });

  it("alibaba prices wan2.7 video per second by resolution", () => {
    // model-pricing, Wan-I2V, International (read 2026-11-30): the stable id
    // and its dated snapshot both list $0.10/s at 720P and $0.15/s at 1080P.
    for (const [model, asOf] of [
      ["wan2.7-i2v", "2026-11-30"],
      ["wan2.7-i2v-2026-04-25", "2026-11-30"],
      ["wan2.7-videoedit", "2026-11-05"],
    ]) {
      expect(PRICING.alibaba[model]).toMatchObject({
        kind: "perUnit",
        unit: "seconds",
        rates: { "720P": 0.1, "1080P": 0.15 },
        source: { asOf },
      });
    }
  });

  it("alibaba prices wan3.0-video and wan3.0-video-prime by resolution and input/output duration", () => {
    expect(PRICING.alibaba["wan3.0-video"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "480P": 0.05, "720P": 0.1, "1080P": 0.2 },
      source: { asOf: "2026-11-21" },
    });
    expect(PRICING.alibaba["wan3.0-video-prime"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "480P": 0.068, "720P": 0.14, "1080P": 0.28 },
      source: { asOf: "2026-11-21" },
    });

    const intlBase = "https://dashscope-intl.aliyuncs.com/api/v1";
    const t2vMinimal = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "wan3.0-video",
        input: { prompt: "A red cube rotates" },
        parameters: { resolution: "480P", duration: 2 },
      },
    });
    expect(t2vMinimal.usd).toBeCloseTo(0.1, 10);
    expect(t2vMinimal.warnings).toEqual([]);

    const defaultPrime = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "wan3.0-video-prime",
        input: { prompt: "A red cube rotates" },
      },
    });
    // Default resolution is 1080P ($0.28/s) and default duration is 5 s.
    expect(defaultPrime.usd).toBeCloseTo(1.4, 10);

    const missingInputHint = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "wan3.0-video",
        input: {
          prompt: "Extend Video 1",
          media: [
            { type: "reference_video", url: "https://example.com/v.mp4" },
          ],
        },
        parameters: { resolution: "720P", duration: 5 },
      },
    });
    expect(missingInputHint.usd).toBe(0);
    expect(missingInputHint.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );

    const withInputHint = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "wan3.0-video",
        input: {
          prompt: "Extend Video 1",
          media: [
            { type: "reference_video", url: "https://example.com/v.mp4" },
          ],
        },
        parameters: { resolution: "720P", duration: 5 },
      },
      costHints: { inputDurationSeconds: 4 },
    });
    expect(withInputHint.usd).toBeCloseTo(0.9, 10);

    const missingDynamicDurationHint = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "wan3.0-video",
        input: { prompt: "hi" },
        parameters: { resolution: "480P", duration: -1 },
      },
    });
    expect(missingDynamicDurationHint.usd).toBe(0);
    expect(missingDynamicDurationHint.warnings.join(" ")).toContain(
      "costHints.durationSeconds"
    );

    const withDynamicDurationHint = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "wan3.0-video",
        input: { prompt: "hi" },
        parameters: { resolution: "480P", duration: -1 },
      },
      costHints: { durationSeconds: 6 },
    });
    expect(withDynamicDurationHint.usd).toBeCloseTo(0.3, 10);
  });

  it("alibaba prices happywan by International resolution and input/output duration", () => {
    expect(PRICING.alibaba.happywan).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "480P": 0.05, "720P": 0.1, "1080P": 0.2 },
      source: {
        url: "https://www.alibabacloud.com/help/en/model-studio/happywan",
        asOf: "2026-12-14",
      },
    });

    const intlBase = "https://dashscope-intl.aliyuncs.com/api/v1";
    const t2vMinimal = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happywan",
        input: { prompt: "A red cube rotates" },
        parameters: { resolution: "480P", duration: 2 },
      },
    });
    expect(t2vMinimal.usd).toBeCloseTo(0.1, 10);
    expect(t2vMinimal.warnings).toEqual([]);

    // 4K and HDR are happywan-prime only, so plain happywan fails closed.
    for (const parameters of [
      { resolution: "4K", duration: 2 },
      { resolution: "1080P", dynamic_range: "hdr", duration: 2 },
    ]) {
      const unpublished = computeEstimate({
        provider: "alibaba",
        baseURL: intlBase,
        payload: { model: "happywan", input: { prompt: "hi" }, parameters },
      });
      expect(unpublished.usd).toBe(0);
      expect(unpublished.warnings.join(" ")).toContain("no rate for variant");
    }

    const withAudio = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happywan",
        input: { prompt: "A red cube rotates" },
        parameters: { resolution: "480P", duration: 2, audio: true },
      },
    });
    expect(withAudio.usd).toBeCloseTo(0.1, 10);

    // Omitted duration is -1, not Wan 3.0's 5 s default.
    const omittedDuration = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happywan",
        input: { prompt: "hi" },
        parameters: { resolution: "480P" },
      },
    });
    expect(omittedDuration.usd).toBe(0);
    expect(omittedDuration.warnings.join(" ")).toContain(
      "costHints.durationSeconds"
    );

    const dynamic = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happywan",
        input: { prompt: "hi" },
        parameters: { resolution: "480P", duration: -1 },
      },
    });
    expect(dynamic.usd).toBe(0);
    expect(dynamic.warnings.join(" ")).toContain("costHints.durationSeconds");

    const withDynamicHint = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happywan",
        input: { prompt: "hi" },
        parameters: { resolution: "480P", duration: -1 },
      },
      costHints: { durationSeconds: 6 },
    });
    expect(withDynamicHint.usd).toBeCloseTo(0.3, 10);

    const hintTooLong = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happywan",
        input: { prompt: "hi" },
        parameters: { duration: -1 },
      },
      costHints: { durationSeconds: 46 },
    });
    expect(hintTooLong.usd).toBe(0);
    expect(hintTooLong.warnings.join(" ")).toContain("2-45");

    // Default resolution is 1080P ($0.20/s).
    const default1080p = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happywan",
        input: { prompt: "hi" },
        parameters: { duration: 2 },
      },
    });
    expect(default1080p.usd).toBeCloseTo(0.4, 10);

    const missingInputHint = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happywan",
        input: {
          prompt: "Extend the clip",
          media: [
            { type: "reference_video", url: "https://example.com/v.mp4" },
          ],
        },
        parameters: { resolution: "720P", duration: 2 },
      },
    });
    expect(missingInputHint.usd).toBe(0);
    expect(missingInputHint.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );

    const withInputHint = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happywan",
        input: {
          prompt: "Extend the clip",
          media: [
            { type: "reference_video", url: "https://example.com/v.mp4" },
          ],
        },
        parameters: { resolution: "720P", duration: 2 },
      },
      costHints: { inputDurationSeconds: 4 },
    });
    expect(withInputHint.usd).toBeCloseTo(0.6, 10);

    const inputTooLong = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happywan",
        input: {
          media: [
            { type: "reference_video", url: "https://example.com/v.mp4" },
          ],
        },
        parameters: { resolution: "480P", duration: 2 },
      },
      costHints: { inputDurationSeconds: 46 },
    });
    expect(inputTooLong.usd).toBe(0);
    expect(inputTooLong.warnings.join(" ")).toContain("45");

    const mainland = computeEstimate({
      provider: "alibaba",
      baseURL: "https://dashscope.aliyuncs.com/api/v1",
      payload: {
        model: "happywan",
        input: { prompt: "hi" },
        parameters: { resolution: "480P", duration: 2 },
      },
    });
    expect(mainland.usd).toBe(0);
    expect(mainland.warnings.join(" ")).toContain(
      "no bundled media rate for scope 'Chinese mainland'"
    );
  });

  it("alibaba prices happywan-prime output and reference-video input at separate International rates", () => {
    expect(PRICING.alibaba["happywan-prime"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: {
        "480P": 0.068,
        "720P": 0.14,
        "1080P": 0.28,
        "4K": 0.51,
        "4K|hdr": 0.59,
      },
      source: {
        url: "https://www.alibabacloud.com/help/en/model-studio/happywan-prime",
        asOf: "2026-12-16",
      },
    });

    const intlBase = "https://dashscope-intl.aliyuncs.com/api/v1";
    const estimate = (
      payload: Record<string, unknown>,
      costHints?: Record<string, number>
    ) =>
      computeEstimate({
        provider: "alibaba",
        baseURL: intlBase,
        payload: { model: "happywan-prime", ...payload },
        ...(costHints ? { costHints } : {}),
      });

    // The recorded call: text-to-video, 480P, 2 s, no input video.
    const t2vMinimal = estimate({
      input: { prompt: "A red cube rotates" },
      parameters: { resolution: "480P", duration: 2 },
    });
    expect(t2vMinimal.usd).toBeCloseTo(0.136, 10);
    expect(t2vMinimal.breakdown).toEqual({
      units: 2,
      unit: "seconds",
      perUnitUsd: 0.068,
    });
    expect(t2vMinimal.warnings).toEqual([]);

    // Default resolution is 1080P ($0.28/s).
    expect(
      estimate({ input: { prompt: "hi" }, parameters: { duration: 2 } }).usd
    ).toBeCloseTo(0.56, 10);

    const dynamic = estimate({
      input: { prompt: "hi" },
      parameters: { resolution: "480P", duration: -1 },
    });
    expect(dynamic.usd).toBe(0);
    expect(dynamic.warnings.join(" ")).toContain("costHints.durationSeconds");
    expect(
      estimate(
        {
          input: { prompt: "hi" },
          parameters: { resolution: "480P", duration: -1 },
        },
        { durationSeconds: 6 }
      ).usd
    ).toBeCloseTo(0.408, 10);

    // Reference video: output at $0.14/s, input at the lower $0.084/s (720P).
    const withVideo = {
      input: {
        prompt: "Extend the clip",
        media: [{ type: "reference_video", url: "https://example.com/v.mp4" }],
      },
      parameters: { resolution: "720P", duration: 2 },
    };
    const withInputHint = estimate(withVideo, { inputDurationSeconds: 4 });
    expect(withInputHint.usd).toBeCloseTo(0.28 + 0.336, 10);
    expect(withInputHint.breakdown?.units).toBe(2);
    expect(withInputHint.breakdown?.extraUsd).toBeCloseTo(0.336, 10);
    expect(withInputHint.warnings).toEqual([]);
    expect(
      estimate(
        { ...withVideo, parameters: { resolution: "1080P", duration: 2 } },
        { inputDurationSeconds: 3 }
      ).usd
    ).toBeCloseTo(0.56 + 0.504, 10);

    const missingInputHint = estimate(withVideo);
    expect(missingInputHint.usd).toBe(0);
    expect(missingInputHint.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );

    const inputTooLong = estimate(withVideo, { inputDurationSeconds: 46 });
    expect(inputTooLong.usd).toBe(0);
    expect(inputTooLong.warnings.join(" ")).toContain("45");

    const malformedMedia = estimate({
      input: { prompt: "hi", media: { type: "reference_video" } },
      parameters: { resolution: "480P", duration: 2 },
    });
    expect(malformedMedia.usd).toBe(0);

    // The recorded 4K call: text-to-video, 2 s, dynamic range omitted (sdr).
    const fourK = estimate({
      input: { prompt: "A red cube rotates" },
      parameters: { resolution: "4K", duration: 2 },
    });
    expect(fourK.usd).toBeCloseTo(1.02, 10);
    expect(fourK.breakdown).toEqual({
      units: 2,
      unit: "seconds",
      perUnitUsd: 0.51,
    });
    expect(fourK.warnings).toEqual([]);
    expect(
      estimate({
        input: { prompt: "hi" },
        parameters: { resolution: "4K", dynamic_range: "sdr", duration: 2 },
      }).usd
    ).toBeCloseTo(1.02, 10);
    // 4K HDR output is $0.59/s; reference-video input stays at $0.31/s.
    expect(
      estimate({
        input: { prompt: "hi" },
        parameters: { resolution: "4K", dynamic_range: "hdr", duration: 2 },
      }).usd
    ).toBeCloseTo(1.18, 10);
    const hdrWithVideo = estimate(
      {
        ...withVideo,
        parameters: { resolution: "4K", dynamic_range: "hdr", duration: 2 },
      },
      { inputDurationSeconds: 4 }
    );
    expect(hdrWithVideo.usd).toBeCloseTo(1.18 + 1.24, 10);
    expect(hdrWithVideo.breakdown?.extraUsd).toBeCloseTo(1.24, 10);
    expect(
      estimate(
        { ...withVideo, parameters: { resolution: "4K", duration: 2 } },
        { inputDurationSeconds: 4 }
      ).usd
    ).toBeCloseTo(1.02 + 1.24, 10);
    // HDR exists at 4K only, so an HDR cell below 4K fails closed.
    const hdr1080 = estimate({
      input: { prompt: "hi" },
      parameters: { resolution: "1080P", dynamic_range: "hdr", duration: 2 },
    });
    expect(hdr1080.usd).toBe(0);
    expect(hdr1080.warnings.join(" ")).toContain(
      "no rate for variant '1080P|hdr'"
    );

    const mainland = computeEstimate({
      provider: "alibaba",
      baseURL: "https://dashscope.aliyuncs.com/api/v1",
      payload: {
        model: "happywan-prime",
        input: { prompt: "hi" },
        parameters: { resolution: "480P", duration: 2 },
      },
    });
    expect(mainland.usd).toBe(0);
    expect(mainland.warnings.join(" ")).toContain(
      "no bundled media rate for scope 'Chinese mainland'"
    );
  });

  it("alibaba prices happywan-prime-us at the US (Virginia) rates, in the US scope only", () => {
    expect(PRICING.alibaba["happywan-prime-us"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: {
        "480P": 0.068,
        "720P": 0.14,
        "1080P": 0.28,
        "4K": 0.51,
        "4K|hdr": 0.59,
      },
      source: {
        url: "https://www.alibabacloud.com/help/en/model-studio/happywan-prime-us",
        asOf: "2026-12-26",
      },
    });

    const usBase = "https://ws-example.us-east-1.maas.aliyuncs.com";
    const estimate = (
      parameters: Record<string, unknown>,
      options: { baseURL?: string; costHints?: CostHints } = {
        baseURL: usBase,
      },
      media?: Record<string, unknown>[]
    ) =>
      computeEstimate({
        provider: "alibaba",
        payload: {
          model: "happywan-prime-us",
          input: { prompt: "hi", ...(media ? { media } : {}) },
          parameters,
        },
        ...options,
      });

    // Published output rate per second, two seconds each.
    for (const [parameters, usd] of [
      [{ resolution: "480P" }, 0.136],
      [{ resolution: "720P" }, 0.28],
      [{ resolution: "1080P" }, 0.56],
      [{}, 0.56],
      [{ resolution: "4K" }, 1.02],
      [{ resolution: "4K", dynamic_range: "hdr" }, 1.18],
    ] as const) {
      const quote = estimate({ ...parameters, duration: 2 });
      expect(quote.warnings).toEqual([]);
      expect(quote.usd).toBeCloseTo(usd, 10);
      expect(quote.rateAsOf).toBe("2026-12-26");
    }

    // Published input rate per second, for a 4 s reference video.
    const clip = [
      { type: "reference_video", url: "https://example.com/v.mp4" },
    ];
    for (const [parameters, extraUsd] of [
      [{ resolution: "480P" }, 0.1632],
      [{ resolution: "720P" }, 0.336],
      [{ resolution: "1080P" }, 0.672],
      [{ resolution: "4K" }, 1.24],
      [{ resolution: "4K", dynamic_range: "hdr" }, 1.24],
    ] as const) {
      const quote = estimate(
        { ...parameters, duration: 2 },
        { baseURL: usBase, costHints: { inputDurationSeconds: 4 } },
        clip
      );
      expect(quote.warnings).toEqual([]);
      expect(quote.breakdown?.extraUsd).toBeCloseTo(extraUsd, 10);
    }
    expect(
      estimate(
        { resolution: "480P", duration: 2 },
        { baseURL: usBase },
        clip
      ).warnings.join(" ")
    ).toContain("costHints.inputDurationSeconds");

    // An explicit US hint selects the scope without a host.
    const minimal = { resolution: "480P", duration: 2 };
    expect(
      estimate(minimal, { costHints: { alibabaDeploymentScope: "US" } }).usd
    ).toBeCloseTo(0.136, 10);

    // No other deployment serves this id, so no other scope quotes it.
    for (const [options, warning] of [
      [{}, "no bundled media rate for scope 'Chinese mainland'"],
      [
        { baseURL: "https://dashscope-intl.aliyuncs.com" },
        "no bundled media rate for scope 'International'",
      ],
      [
        {
          baseURL: usBase,
          costHints: { alibabaDeploymentScope: "International" },
        },
        "conflicts with baseURL",
      ],
      [
        { baseURL: "https://us-east-1.maas.aliyuncs.com.evil.example" },
        "costHints.alibabaDeploymentScope",
      ],
    ] as const) {
      const quote = estimate(minimal, options);
      expect(quote.usd).toBe(0);
      expect(quote.warnings.join(" ")).toContain(warning);
    }

    // A US host or hint does not open the International rows.
    const international = (options: {
      baseURL?: string;
      costHints?: CostHints;
    }) =>
      computeEstimate({
        provider: "alibaba",
        payload: {
          model: "happywan-prime",
          input: { prompt: "hi" },
          parameters: minimal,
        },
        ...options,
      });
    expect(international({ baseURL: usBase }).warnings.join(" ")).toContain(
      "costHints.alibabaDeploymentScope"
    );
    expect(
      international({
        baseURL: usBase,
        costHints: { alibabaDeploymentScope: "US" },
      }).warnings.join(" ")
    ).toContain("no bundled media rate for scope 'US'");
  });

  it("alibaba prices happyhorse-1.0-video-edit on input + output seconds at International rates", () => {
    expect(PRICING.alibaba["happyhorse-1.0-video-edit"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "720P": 0.14, "1080P": 0.24 },
      source: { asOf: "2026-11-21" },
    });

    const intlBase = "https://dashscope-intl.aliyuncs.com/api/v1";
    const missingHint = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happyhorse-1.0-video-edit",
        input: {
          prompt: "Make the cat watercolor",
          media: [{ type: "video", url: "https://example.com/clip.mp4" }],
        },
        parameters: { resolution: "720P" },
      },
    });
    expect(missingHint.usd).toBe(0);
    expect(missingHint.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );

    const at720p = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happyhorse-1.0-video-edit",
        input: {
          prompt: "Make the cat watercolor",
          media: [{ type: "video", url: "https://example.com/clip.mp4" }],
        },
        parameters: { resolution: "720P" },
      },
      costHints: { inputDurationSeconds: 3 },
    });
    expect(at720p.usd).toBeCloseTo(0.84, 10);
    expect(at720p.breakdown).toEqual({
      units: 6,
      unit: "seconds",
      perUnitUsd: 0.14,
    });
    expect(at720p.warnings).toEqual([]);

    // Omitting resolution defaults to 1080P ($0.24/s).
    const default1080p = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happyhorse-1.0-video-edit",
        input: {
          prompt: "Make the cat watercolor",
          media: [{ type: "video", url: "https://example.com/clip.mp4" }],
        },
      },
      costHints: { inputDurationSeconds: 5 },
    });
    expect(default1080p.usd).toBeCloseTo(2.4, 10);
    expect(default1080p.breakdown).toEqual({
      units: 10,
      unit: "seconds",
      perUnitUsd: 0.24,
    });

    // Rejects >15s sources fail-closed until DashScope documents post-15s billing.
    const over15s = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happyhorse-1.0-video-edit",
        input: {
          prompt: "Make the cat watercolor",
          media: [{ type: "video", url: "https://example.com/long.mp4" }],
        },
        parameters: { resolution: "720P" },
      },
      costHints: { inputDurationSeconds: 20 },
    });
    expect(over15s.usd).toBe(0);
    expect(over15s.warnings.join(" ")).toContain("truncated");

    // 480P has no published rate and fails closed.
    const invalid480p = computeEstimate({
      provider: "alibaba",
      baseURL: intlBase,
      payload: {
        model: "happyhorse-1.0-video-edit",
        input: {
          prompt: "Make the cat watercolor",
          media: [{ type: "video", url: "https://example.com/clip.mp4" }],
        },
        parameters: { resolution: "480P" },
      },
      costHints: { inputDurationSeconds: 3 },
    });
    expect(invalid480p.usd).toBe(0);
  });

  it("alibaba prices fun-asr-realtime per second at International rates for flat and nested run-task payloads", () => {
    expect(PRICING.alibaba["fun-asr-realtime"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "": 0.00009 },
      source: { asOf: "2026-12-11" },
    });

    const intlHttpBase = "https://dashscope-intl.aliyuncs.com/api/v1";
    const intlWsBase = "wss://dashscope-intl.aliyuncs.com/api-ws/v1/inference";
    const runTaskPayload = {
      header: {
        action: "run-task",
        task_id: "0123456789abcdef0123456789abcdef",
        streaming: "duplex",
      },
      payload: {
        task_group: "audio",
        task: "asr",
        function: "recognition",
        model: "fun-asr-realtime",
        parameters: { format: "mp3", sample_rate: 22050 },
        input: {},
      },
    };

    const flatEstimate = computeEstimate({
      provider: "alibaba",
      baseURL: intlHttpBase,
      payload: { model: "fun-asr-realtime" },
      costHints: { durationSeconds: 6 },
    });
    expect(flatEstimate.usd).toBeCloseTo(0.00054, 10);
    expect(flatEstimate.breakdown).toEqual({
      units: 6,
      unit: "seconds",
      perUnitUsd: 0.00009,
    });
    expect(flatEstimate.warnings).toEqual([]);

    const nestedEstimate = computeEstimate({
      provider: "alibaba",
      baseURL: intlWsBase,
      payload: runTaskPayload,
      costHints: { durationSeconds: 6 },
    });
    expect(nestedEstimate.usd).toBeCloseTo(0.00054, 10);
    expect(nestedEstimate.breakdown).toEqual({
      units: 6,
      unit: "seconds",
      perUnitUsd: 0.00009,
    });
    expect(nestedEstimate.warnings).toEqual([]);

    const missingHint = computeEstimate({
      provider: "alibaba",
      baseURL: intlWsBase,
      payload: runTaskPayload,
    });
    expect(missingHint.usd).toBe(0);
    expect(missingHint.warnings.join(" ")).toContain(
      "costHints.durationSeconds"
    );

    const mainlandEstimate = computeEstimate({
      provider: "alibaba",
      payload: runTaskPayload,
      costHints: { durationSeconds: 6 },
    });
    expect(mainlandEstimate.usd).toBe(0);
    expect(mainlandEstimate.warnings).toEqual([
      "alibaba 'fun-asr-realtime': no bundled media rate for scope 'Chinese mainland'",
    ]);
  });

  it("prices Qwen Audio 4 streaming ASR by rounded audio seconds in Beijing and Singapore", () => {
    const model = "qwen-audio-4-asr-streaming";
    expect(PRICING.alibaba[model]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "": 0.00005 },
      source: { asOf: "2026-12-30" },
    });
    const request = {
      provider: "alibaba",
      payload: {
        header: { action: "run-task", task_id: "asr", streaming: "duplex" },
        payload: {
          task_group: "audio",
          task: "asr",
          function: "recognition",
          model,
          parameters: { format: "pcm", sample_rate: 16000 },
          input: {},
        },
      },
    } as const;
    // The recorded sentence ended at 5950 ms. Context and output tokens
    // carry no charge, even if supplied alongside the duration.
    const costHints = {
      durationSeconds: 5.95,
      inputTokens: 300,
      outputTokens: 20,
    };
    const beijing = computeEstimate({ ...request, costHints });
    expect(beijing.warnings).toEqual([]);
    expect(beijing.usd).toBeCloseTo(0.00021, 12);
    expect(beijing.breakdown).toEqual({
      units: 6,
      unit: "seconds",
      perUnitUsd: 0.000035,
    });
    const singapore = computeEstimate({
      provider: "alibaba",
      baseURL: "wss://dashscope-intl.aliyuncs.com/api-ws/v1/inference",
      payload: { model },
      costHints: { durationSeconds: 6 },
    });
    expect(singapore.warnings).toEqual([]);
    expect(singapore.usd).toBeCloseTo(0.0003, 12);
    const hinted = computeEstimate({
      ...request,
      costHints: {
        durationSeconds: 6.1,
        alibabaDeploymentScope: "International",
      },
    });
    expect(hinted.breakdown).toEqual(singapore.breakdown);
    const missing = computeEstimate({
      ...request,
      costHints: { inputTokens: 300 },
    });
    expect(missing.usd).toBe(0);
    expect(missing.warnings.join(" ")).toContain("costHints.durationSeconds");
    const eu = computeEstimate({
      ...request,
      costHints: { ...costHints, alibabaDeploymentScope: "EU" },
    });
    expect(eu.usd).toBe(0);
    expect(eu.warnings.join(" ")).toContain("EU");
  });

  it("alibaba prices qwen-audio-4-live per active and standby session second in Beijing and Singapore", () => {
    const model = "qwen-audio-4-live";
    expect(PRICING.alibaba[model]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "": 0.00065 },
      source: { asOf: "2027-01-01" },
    });
    const quote = (
      region: string,
      costHints: { durationSeconds?: number; standbySeconds?: number }
    ) =>
      computeEstimate({
        provider: "alibaba",
        baseURL: `https://llm-abc123.${region}.maas.aliyuncs.com`,
        payload: { model },
        costHints,
      });

    // The captured session's session.closed usage
    // (tests/fixtures/alibaba-live-qwen-audio-4-live.transcript.json).
    const captured = quote("cn-beijing", {
      durationSeconds: 12.023,
      standbySeconds: 0,
    });
    expect(captured.warnings).toEqual([]);
    expect(captured.usd).toBeCloseTo(0.005097752, 12);
    expect(quote("cn-beijing", { durationSeconds: 12.023 }).usd).toBe(
      captured.usd
    );

    // 40 s active and 20 s standby of a 60 s session.
    const paused = { durationSeconds: 60, standbySeconds: 20 };
    const beijing = quote("cn-beijing", paused);
    expect(beijing.warnings).toEqual([]);
    expect(beijing.usd).toBeCloseTo(40 * 0.000424 + 20 * 0.000212, 12);
    expect(beijing.breakdown).toMatchObject({
      units: 40,
      unit: "seconds",
      perUnitUsd: 0.000424,
    });
    expect(beijing.breakdown.extraUsd).toBeCloseTo(20 * 0.000212, 12);
    const singapore = quote("ap-southeast-1", paused);
    expect(singapore.warnings).toEqual([]);
    expect(singapore.usd).toBeCloseTo(40 * 0.00065 + 20 * 0.000325, 12);

    for (const standbySeconds of [-1, 61, Number.NaN]) {
      const refused = quote("cn-beijing", {
        durationSeconds: 60,
        standbySeconds,
      });
      expect(refused.usd).toBe(0);
      expect(refused.warnings.join(" ")).toContain("costHints.standbySeconds");
    }
    expect(quote("cn-beijing", {}).warnings.join(" ")).toContain(
      "costHints.durationSeconds"
    );
    // Frankfurt has no published row.
    expect(
      computeEstimate({
        provider: "alibaba",
        payload: { model },
        costHints: { ...paused, alibabaDeploymentScope: "EU" },
      }).warnings
    ).toEqual([
      "alibaba 'qwen-audio-4-live': no bundled media rate for scope 'EU'",
    ]);
  });

  it("alibaba prices qwen-audio-4-asr per second of input audio in Beijing, Singapore and Frankfurt", () => {
    const model = "qwen-audio-4-asr";
    expect(PRICING.alibaba[model]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "": 0.00003 },
      source: { asOf: "2026-12-31" },
    });
    const payload = {
      model,
      input: {
        messages: [
          {
            role: "user",
            content: [
              {
                type: "input_audio",
                input_audio: { data: "https://example.com/meeting.wav" },
              },
            ],
          },
        ],
      },
      parameters: { format: "wav" },
    };
    // The default host is Beijing. Context and output tokens are free.
    const costHints = { durationSeconds: 6, inputTokens: 22, outputTokens: 9 };
    const beijing = computeEstimate({
      provider: "alibaba",
      payload,
      costHints,
    });
    expect(beijing.warnings).toEqual([]);
    expect(beijing.usd).toBeCloseTo(0.000168, 12);
    expect(beijing.breakdown).toEqual({
      units: 6,
      unit: "seconds",
      perUnitUsd: 0.000028,
    });
    for (const [baseURL, scope] of [
      ["https://dashscope-intl.aliyuncs.com/api/v1", "International"],
      ["https://ws.eu-central-1.maas.aliyuncs.com/api/v1", "EU"],
    ] as const) {
      const estimate = computeEstimate({
        provider: "alibaba",
        baseURL,
        payload,
        costHints: { ...costHints, alibabaDeploymentScope: scope },
      });
      expect(estimate.warnings, scope).toEqual([]);
      expect(estimate.usd, scope).toBeCloseTo(0.00018, 12);
    }
    const japan = computeEstimate({
      provider: "alibaba",
      baseURL: "https://ws.ap-northeast-1.maas.aliyuncs.com/api/v1",
      payload,
      costHints: { ...costHints, alibabaDeploymentScope: "Japan" },
    });
    expect(japan.usd).toBe(0);
    expect(japan.warnings.join(" ")).toContain("Japan");
    // The request does not say how long the audio is.
    const missing = computeEstimate({ provider: "alibaba", payload });
    expect(missing.usd).toBe(0);
    expect(missing.warnings.join(" ")).toContain("costHints.durationSeconds");

    // The recorded answer states usage at its top level.
    const actual = extractActual({
      provider: "alibaba",
      method: "POST",
      url: "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation",
      status: 200,
      requestBody: payload,
      responseHeaders: {},
      responseBody: {
        text: "Hello, welcome to the meeting. ",
        request_id: "req-1",
        usage: {
          duration: 6,
          input_tokens: 0,
          output_tokens: 0,
          total_tokens: 0,
        },
      },
    });
    expect(actual.warnings).toEqual([]);
    expect(actual.basis).toBe("derived");
    expect(actual.usage.seconds).toBe(6);
    expect(actual.derivedUsd).toBeCloseTo(0.000168, 12);
  });

  it("alibaba prices qwen-audio-3.1-asr-flash-message per input and output token across Beijing, International, and Japan scopes", () => {
    expect(PRICING.alibaba["qwen-audio-3.1-asr-flash-message"]).toMatchObject({
      kind: "tokens",
      rate: { input: 0.848, output: 0.636 },
      source: { asOf: "2026-12-18" },
    });

    // The captured session's task-finished usage
    // (tests/fixtures/alibaba-inference-qwen-audio-3-1-asr-flash-message.transcript.json):
    // 5.95 s of 16 kHz speech, input_tokens 75, output_tokens 18.
    const usage = { inputTokens: 75, outputTokens: 18 };
    const runTaskPayload = {
      header: {
        action: "run-task",
        task_id: "0123456789abcdef0123456789abcdef",
        streaming: "duplex",
      },
      payload: {
        task_group: "audio",
        task: "asr",
        function: "recognition",
        model: "qwen-audio-3.1-asr-flash-message",
        parameters: { format: "pcm", sample_rate: 16000 },
        input: {},
      },
    };

    // Default scope (Chinese mainland / Beijing), the key that captured it.
    const beijing = computeEstimate({
      provider: "alibaba",
      payload: runTaskPayload,
      costHints: usage,
    });
    expect(beijing.warnings).toEqual([]);
    expect(beijing.rateAsOf).toBe("2026-12-18");
    expect(beijing.usd).toBeCloseTo((75 * 0.848 + 18 * 0.636) / 1_000_000, 12);
    expect(beijing.breakdown).toMatchObject({
      inputTokens: 75,
      outputTokens: 18,
      unit: "tokens",
      inputUsdPerMillion: 0.848,
      outputUsdPerMillion: 0.636,
    });

    // International (Singapore) on a flat payload: $0.93 / $0.70.
    const intl = computeEstimate({
      provider: "alibaba",
      baseURL: "https://dashscope-intl.aliyuncs.com/api/v1",
      payload: { model: "qwen-audio-3.1-asr-flash-message" },
      costHints: usage,
    });
    expect(intl.warnings).toEqual([]);
    expect(intl.usd).toBeCloseTo((75 * 0.93 + 18 * 0.7) / 1_000_000, 12);

    // Japan (Tokyo) lists the International rates.
    const japan = computeEstimate({
      provider: "alibaba",
      payload: runTaskPayload,
      costHints: { ...usage, alibabaDeploymentScope: "Japan" },
    });
    expect(japan.warnings).toEqual([]);
    expect(japan.usd).toBeCloseTo(intl.usd, 12);

    // No EU row is published for this model.
    const eu = computeEstimate({
      provider: "alibaba",
      payload: runTaskPayload,
      costHints: { ...usage, alibabaDeploymentScope: "EU" },
    });
    expect(eu.usd).toBe(0);
    expect(eu.warnings).toEqual([
      "alibaba 'qwen-audio-3.1-asr-flash-message': no bundled rate for scope 'EU'",
    ]);

    // The request carries no audio length, so token counts must be declared.
    const missing = computeEstimate({
      provider: "alibaba",
      payload: runTaskPayload,
    });
    expect(missing.usd).toBe(0);
    expect(missing.warnings).not.toEqual([]);
  });

  it("alibaba prices qwen-audio-3.1-tts-plus per input character in the International and Beijing scopes, counting a Chinese character as 2", () => {
    expect(PRICING.alibaba["qwen-audio-3.1-tts-plus"]).toMatchObject({
      kind: "perUnit",
      unit: "characters",
      rates: { "": 0.00003 },
      source: { asOf: "2026-12-11" },
    });

    const intlBase = "https://dashscope-intl.aliyuncs.com/api/v1";
    const estimate = (input: Record<string, unknown>, baseURL?: string) =>
      computeEstimate({
        provider: "alibaba",
        ...(baseURL === undefined ? {} : { baseURL }),
        payload: { model: "qwen-audio-3.1-tts-plus", input },
      });

    const hello = estimate(
      { text: "Hello.", voice: "longanhuan_v3.1" },
      intlBase
    );
    expect(hello.usd).toBeCloseTo(0.00018, 10);
    expect(hello.breakdown).toEqual({
      units: 6,
      unit: "characters",
      perUnitUsd: 0.00003,
    });
    expect(hello.warnings).toEqual([]);

    // 21 Latin characters: $0.2 / 10,000 on default host (Beijing) = 0.00042 USD,
    // $0.3 / 10,000 on Singapore host (International) = 0.00063 USD.
    const twentyOne = "Hello from Apicity...";
    expect(twentyOne).toHaveLength(21);

    const beijing = estimate({ text: twentyOne, voice: "longanhuan_v3.1" });
    expect(beijing.warnings).toEqual([]);
    expect(beijing.usd).toBeCloseTo(0.00042, 12);
    expect(beijing.breakdown).toEqual({
      units: 21,
      unit: "characters",
      perUnitUsd: 0.00002,
    });

    const singapore = estimate(
      { text: twentyOne, voice: "longanhuan_v3.1" },
      intlBase
    );
    expect(singapore.warnings).toEqual([]);
    expect(singapore.usd).toBeCloseTo(0.00063, 12);
    expect(singapore.breakdown).toEqual({
      units: 21,
      unit: "characters",
      perUnitUsd: 0.00003,
    });

    // The pricing page's own example: two Chinese characters and a period
    // count as 5 characters (2+2+1).
    expect(
      estimate({ text: "你好。", voice: "longanhuan_v3.1" }, intlBase).breakdown
    ).toMatchObject({ units: 5, perUnitUsd: 0.00003 });
    expect(
      estimate({ text: "你好。", voice: "longanhuan_v3.1" }).breakdown
    ).toMatchObject({ units: 5, perUnitUsd: 0.00002 });

    // SSML tags are not counted when enable_ssml is set.
    expect(
      estimate(
        {
          text: '<speak>Hi<break time="1s"/>.</speak>',
          voice: "longanhuan_v3.1",
          enable_ssml: true,
        },
        intlBase
      ).breakdown
    ).toMatchObject({ units: 3 });

    // No EU row is published for this model.
    const eu = computeEstimate({
      provider: "alibaba",
      baseURL: "https://ws.eu-central-1.maas.aliyuncs.com/api/v1",
      payload: {
        model: "qwen-audio-3.1-tts-plus",
        input: { text: twentyOne, voice: "longanhuan_v3.1" },
      },
      costHints: { alibabaDeploymentScope: "EU" },
    });
    expect(eu.usd).toBe(0);
    expect(eu.warnings).toEqual([
      "alibaba 'qwen-audio-3.1-tts-plus': no bundled media rate for scope 'EU'",
    ]);

    // usage.characters on the default Beijing host derives the Beijing charge.
    const actual = extractActual({
      provider: "alibaba",
      method: "POST",
      url: "https://dashscope.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer",
      status: 200,
      requestBody: {
        model: "qwen-audio-3.1-tts-plus",
        input: { text: twentyOne, voice: "longanhuan_v3.1" },
      },
      responseHeaders: {},
      responseBody: {
        output: {
          finish_reason: "stop",
          audio: { url: "https://example/a.wav" },
        },
        usage: {
          characters: 21,
          input_tokens: 5,
          output_tokens: 20,
          total_tokens: 25,
        },
        request_id: "req-1",
      },
    });
    expect(actual.warnings).toEqual([]);
    expect(actual.basis).toBe("derived");
    expect(actual.derivedUsd).toBeCloseTo(0.00042, 12);

    // Media models without a bundled Beijing rate still fail closed on the
    // default host.
    const unbundledMainland = computeEstimate({
      provider: "alibaba",
      payload: {
        model: "qwen-image-2.0",
        input: { prompt: "a cat" },
      },
    });
    expect(unbundledMainland.usd).toBe(0);
    expect(unbundledMainland.warnings).toEqual([
      "alibaba 'qwen-image-2.0': no bundled media rate for scope 'Chinese mainland'",
    ]);
  });

  it("alibaba prices qwen-audio-4-tts per input character in the International and Beijing scopes", () => {
    expect(PRICING.alibaba["qwen-audio-4-tts"]).toMatchObject({
      kind: "perUnit",
      unit: "characters",
      rates: { "": 0.00002 },
      source: { asOf: "2026-12-30" },
    });

    const payload = {
      model: "qwen-audio-4-tts",
      input: { text: "Hello from Apicity.", voice: "longanhuan_v4" },
    };

    // International (Singapore): $0.2 per 10,000 characters.
    const intl = computeEstimate({
      provider: "alibaba",
      baseURL: "https://dashscope-intl.aliyuncs.com/api/v1",
      payload,
    });
    expect(intl.warnings).toEqual([]);
    expect(intl.usd).toBeCloseTo(19 * 0.00002, 12);
    expect(intl.breakdown).toEqual({
      units: 19,
      unit: "characters",
      perUnitUsd: 0.00002,
    });

    // The provider's default host is China (Beijing): $0.197866 per 10,000.
    const beijing = computeEstimate({ provider: "alibaba", payload });
    expect(beijing.warnings).toEqual([]);
    expect(beijing.rateAsOf).toBe("2026-12-30");
    expect(beijing.usd).toBeCloseTo(19 * 0.0000197866, 12);
    expect(beijing.breakdown).toEqual({
      units: 19,
      unit: "characters",
      perUnitUsd: 0.0000197866,
    });

    // Two Chinese characters and a period count as 5 characters (2+2+1).
    expect(
      computeEstimate({
        provider: "alibaba",
        payload: {
          model: "qwen-audio-4-tts",
          input: { text: "你好。", voice: "longanhuan_v4" },
        },
      }).breakdown
    ).toMatchObject({ units: 5, perUnitUsd: 0.0000197866 });

    // No EU row is published for this model.
    const eu = computeEstimate({
      provider: "alibaba",
      baseURL: "https://ws.eu-central-1.maas.aliyuncs.com/api/v1",
      payload,
      costHints: { alibabaDeploymentScope: "EU" },
    });
    expect(eu.usd).toBe(0);
    expect(eu.warnings).toEqual([
      "alibaba 'qwen-audio-4-tts': no bundled media rate for scope 'EU'",
    ]);

    // usage.characters on the recorded response derives the Beijing charge.
    const actual = extractActual({
      provider: "alibaba",
      method: "POST",
      url: "https://dashscope.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer",
      status: 200,
      requestBody: payload,
      responseHeaders: {},
      responseBody: {
        output: {
          finish_reason: "stop",
          audio: { url: "https://example/a.wav" },
        },
        usage: {
          characters: 19,
          input_tokens: 5,
          output_tokens: 20,
          total_tokens: 25,
        },
        request_id: "req-1",
      },
    });
    expect(actual.warnings).toEqual([]);
    expect(actual.basis).toBe("derived");
    expect(actual.derivedUsd).toBeCloseTo(19 * 0.0000197866, 12);
  });

  it("openai prices gpt-live-1 and gpt-live-1.1 per voice second at the active rate", () => {
    expect(PRICING.openai["gpt-live-1.1"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      source: {
        url: "https://developers.openai.com/api/docs/pricing",
        asOf: "2026-12-11",
      },
    });
    for (const model of ["gpt-live-1", "gpt-live-1.1"]) {
      // A WebRTC create bills 15 s at initialization; the recorded session
      // (live_u7_EuLnHp3oMkjlWjZIY7uKStKZrQ7x6ajr) closed with
      // usage.seconds 15, active_seconds 15.
      const estimate = computeEstimate({
        provider: "openai",
        payload: { model },
        costHints: { durationSeconds: 15 },
      });
      expect(estimate.warnings, model).toEqual([]);
      expect(estimate.usd, model).toBeCloseTo((15 * 0.05) / 60, 12);
    }
    const missing = computeEstimate({
      provider: "openai",
      payload: { model: "gpt-live-1.1" },
    });
    expect(missing.usd).toBe(0);
    expect(missing.warnings.join(" ")).toContain("costHints.durationSeconds");
  });

  it("openai prices gpt-live-1.2 per voice second plus 0.02 USD/min while the caller shares video", () => {
    expect(PRICING.openai["gpt-live-1.2"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      source: {
        url: "https://developers.openai.com/api/docs/pricing",
        asOf: "2026-12-19",
      },
    });
    const estimate = (costHints: Record<string, unknown>) =>
      computeEstimate({
        provider: "openai",
        payload: { model: "gpt-live-1.2" },
        costHints,
      });
    // The voice-latency-cost guide's example: a two-minute active call with
    // one minute of video costs 0.12 USD (0.10 audio plus 0.02 video).
    const call = estimate({ durationSeconds: 120, inputDurationSeconds: 60 });
    expect(call.warnings).toEqual([]);
    expect(call.usd).toBeCloseTo(0.12, 12);
    expect(call.breakdown).toMatchObject({ units: 120, extraUsd: 0.02 });
    // Video for the whole session is the 0.07 USD/min rate.
    expect(
      estimate({ durationSeconds: 60, inputDurationSeconds: 60 }).usd
    ).toBeCloseTo(0.07, 12);
    // No video declared, or 0 seconds of it, prices the audio rate: the 15 s
    // a WebRTC create bills at initialization is 0.0125 USD. The recorded
    // video-offer session (live_u7_EwhETp3oM1YRo5alRxgMn0Z8qnKdxBbW) never
    // connected media and closed with usage.seconds 15, active_seconds 15.
    for (const hints of [
      { durationSeconds: 15 },
      { durationSeconds: 15, inputDurationSeconds: 0 },
    ]) {
      const audio = estimate(hints);
      expect(audio.warnings, JSON.stringify(hints)).toEqual([]);
      expect(audio.usd, JSON.stringify(hints)).toBeCloseTo(
        (15 * 0.05) / 60,
        12
      );
    }
    // Video longer than the session, or not a positive count, fails closed.
    for (const inputDurationSeconds of [61, -1, Number.NaN, "60"]) {
      const bad = estimate({ durationSeconds: 60, inputDurationSeconds });
      expect(bad.usd, String(inputDurationSeconds)).toBe(0);
      expect(bad.warnings.join(" "), String(inputDurationSeconds)).toContain(
        "costHints.inputDurationSeconds"
      );
    }
    const missing = estimate({ inputDurationSeconds: 60 });
    expect(missing.usd).toBe(0);
    expect(missing.warnings.join(" ")).toContain("costHints.durationSeconds");
  });

  it("alibaba prices qwen-audio-3.0-realtime-plus per text and audio token from declared response.done usage in Beijing and International scopes", () => {
    expect(PRICING.alibaba["qwen-audio-3.0-realtime-plus"]).toMatchObject({
      kind: "tokens",
      rate: { input: 0.688, output: 5.501 },
      modalityRates: { audio: { input: 5.501, output: 20.628 } },
      source: { asOf: "2026-12-11" },
    });

    // The captured push-to-talk turn's response.done usage
    // (tests/fixtures/alibaba-realtime-qwen-audio-3-0-realtime-plus.transcript.json):
    // input 122 (text 47 + audio 75), output 46 (text 10 + audio 36).
    const usage = {
      inputTokens: 122,
      outputTokens: 46,
      audioInputTokens: 75,
      audioOutputTokens: 36,
    };
    const params = { model: "qwen-audio-3.0-realtime-plus" };

    // Default scope (Chinese mainland / Beijing), the key that captured it.
    const beijing = computeEstimate({
      provider: "alibaba",
      payload: params,
      costHints: usage,
    });
    expect(beijing.warnings).toEqual([]);
    expect(beijing.rateAsOf).toBe("2026-12-11");
    expect(beijing.usd).toBeCloseTo(
      (47 * 0.688 + 75 * 5.501 + 10 * 5.501 + 36 * 20.628) / 1_000_000,
      12
    );
    expect(beijing.breakdown.modalities).toMatchObject({
      text: { inputTokens: 47, outputTokens: 10 },
      audio: { inputTokens: 75, outputTokens: 36 },
    });

    // International (Singapore): text $0.8 / $6.4, audio $6.4 / $24.
    const intl = computeEstimate({
      provider: "alibaba",
      baseURL: "https://dashscope-intl.aliyuncs.com/api/v1",
      payload: params,
      costHints: usage,
    });
    expect(intl.warnings).toEqual([]);
    expect(intl.usd).toBeCloseTo(
      (47 * 0.8 + 75 * 6.4 + 10 * 6.4 + 36 * 24) / 1_000_000,
      12
    );

    // No EU row is published for this model.
    const eu = computeEstimate({
      provider: "alibaba",
      payload: params,
      costHints: { ...usage, alibabaDeploymentScope: "EU" },
    });
    expect(eu.usd).toBe(0);
    expect(eu.warnings).toEqual([
      "alibaba 'qwen-audio-3.0-realtime-plus': no bundled rate for scope 'EU'",
    ]);

    // Text-only totals cannot price a model that bills audio apart.
    const noAudio = computeEstimate({
      provider: "alibaba",
      payload: params,
      costHints: { inputTokens: 122, outputTokens: 46 },
    });
    expect(noAudio.usd).toBe(0);
    expect(noAudio.warnings.join(" ")).toContain(
      "costHints.audioInputTokens, costHints.audioOutputTokens"
    );
    const nothing = computeEstimate({ provider: "alibaba", payload: params });
    expect(nothing.usd).toBe(0);
    expect(nothing.warnings.join(" ")).toContain("per-modality rates");
  });

  it("alibaba prices qwen-audio-3.1-tts-flash per input and output token across Beijing, International, and EU scopes", () => {
    expect(PRICING.alibaba["qwen-audio-3.1-tts-flash"]).toMatchObject({
      kind: "tokens",
      rate: { input: 0.212, output: 1.696 },
      source: { asOf: "2026-12-11" },
    });

    const payload = {
      model: "qwen-audio-3.1-tts-flash",
      input: { text: "Hello.", voice: "longanhuan_v3.1" },
    };

    // Default scope (Chinese mainland / Beijing): $0.212 / $1.696 per 1M tokens.
    const beijing = computeEstimate({
      provider: "alibaba",
      payload,
      costHints: { inputTokens: 2, outputTokens: 10 },
    });
    expect(beijing.warnings).toEqual([]);
    expect(beijing.rateAsOf).toBe("2026-12-11");
    expect(beijing.usd).toBeCloseTo((2 * 0.212 + 10 * 1.696) / 1_000_000, 12);
    expect(beijing.breakdown).toMatchObject({
      inputTokens: 2,
      outputTokens: 10,
      unit: "tokens",
      inputUsdPerMillion: 0.212,
      outputUsdPerMillion: 1.696,
    });

    // International (Singapore): $0.23 / $1.87 per 1M tokens.
    const intl = computeEstimate({
      provider: "alibaba",
      baseURL: "https://dashscope-intl.aliyuncs.com/api/v1",
      payload,
      costHints: { inputTokens: 1000, outputTokens: 5000 },
    });
    expect(intl.warnings).toEqual([]);
    expect(intl.rateAsOf).toBe("2026-12-11");
    expect(intl.usd).toBeCloseTo((1000 * 0.23 + 5000 * 1.87) / 1_000_000, 12);

    // EU (Frankfurt): $0.23 / $1.87 per 1M tokens with explicit scope hint.
    const eu = computeEstimate({
      provider: "alibaba",
      baseURL: "https://ws.eu-central-1.maas.aliyuncs.com/api/v1",
      payload,
      costHints: {
        alibabaDeploymentScope: "EU",
        inputTokens: 1000,
        outputTokens: 5000,
      },
    });
    expect(eu.warnings).toEqual([]);
    expect(eu.usd).toBeCloseTo((1000 * 0.23 + 5000 * 1.87) / 1_000_000, 12);

    // Unbundled scope fails closed.
    const us = computeEstimate({
      provider: "alibaba",
      payload,
      costHints: {
        alibabaDeploymentScope: "US",
        inputTokens: 2,
        outputTokens: 10,
      },
    });
    expect(us.usd).toBe(0);
    expect(us.warnings).toEqual([
      "alibaba 'qwen-audio-3.1-tts-flash': no bundled rate for scope 'US'",
    ]);

    // Missing declared token usage fails closed instead of guessing chars/4.
    const missingCounts = computeEstimate({
      provider: "alibaba",
      payload,
    });
    expect(missingCounts.usd).toBe(0);
    expect(missingCounts.warnings.join(" ")).toContain("costHints.inputTokens");
    expect(missingCounts.warnings.join(" ")).toContain(
      "costHints.outputTokens"
    );

    // Actual extraction derives Beijing USD directly from usage.input_tokens
    // and usage.output_tokens on SpeechSynthesizer responses.
    const actual = extractActual({
      provider: "alibaba",
      method: "POST",
      url: "https://dashscope.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer",
      status: 200,
      requestBody: payload,
      responseHeaders: {},
      responseBody: {
        output: {
          finish_reason: "stop",
          audio: { url: "https://example/a.wav" },
        },
        usage: {
          characters: 6,
          input_tokens: 2,
          output_tokens: 10,
          total_tokens: 12,
        },
        request_id: "req-1",
      },
    });
    expect(actual.warnings).toEqual([]);
    expect(actual.basis).toBe("derived");
    expect(actual.rateAsOf).toBe("2026-12-11");
    expect(actual.derivedUsd).toBeCloseTo(
      (2 * 0.212 + 10 * 1.696) / 1_000_000,
      12
    );
  });

  // apicity har cost reads a capture older than a rate's asOf as a price change,
  // so a row with no real date of its own would weaken that gate. RateSource makes
  // the field required, and this holds it to a date at runtime too, for any row the
  // types cannot see, such as one built with a cast.
  it("dates every row of every provider's table", () => {
    const undated: string[] = [];
    for (const [provider, table] of Object.entries(PRICING)) {
      for (const [key, row] of Object.entries(table)) {
        const asOf = (row as { source?: { asOf?: unknown } }).source?.asOf;
        const date =
          typeof asOf === "string" ? new Date(`${asOf}T00:00:00Z`) : null;
        if (
          !date ||
          Number.isNaN(date.getTime()) ||
          date.toISOString().slice(0, 10) !== asOf
        ) {
          undated.push(`${provider} ${key}: ${String(asOf)}`);
        }
      }
    }
    expect(undated).toEqual([]);
  });

  it("stamps the new alibaba media rates with their own asOf", () => {
    const entry = PRICING.alibaba["qwen-image-2.0"];
    expect(entry.source.asOf).toBe("2026-07-20");
    expect(entry.source.asOf).not.toBe(PRICING_AS_OF);
  });

  // The slug registry and the pricing table are two halves of one fact.
  // Registering a slug without a rate produced the alibaba/googleflow split
  // this walk generalizes, so walk every provider family of the registry
  // rather than pinning today's provider or model list.
  //
  // Slugs registered in MODEL_SLUGS with intentionally no direct PRICING
  // entry. Every entry is itself asserted below: it must exist in
  // MODEL_SLUGS and be absent from PRICING, so a stale entry fails.
  const UNPRICED_SLUG_ALLOWLIST: Partial<
    Record<SlugProviderId, readonly string[]>
  > = {
    // Legacy identifiers retained; the current card no longer publishes their rates.
    fireworks: [
      "deepseek-v4-pro",
      "deepseek-v3",
      "glm-5",
      "glm-5.1",
      "kimi-k2.6",
      "qwen3-vl-30b",
    ],
    kie: [
      // Synthetic tier keys over the single mode-tiered "kling-3.0/video"
      // pricing entry (slugs.ts:10-14).
      "kling-3.0/video/std",
      "kling-3.0/video/pro",
    ],
  };

  it.each(Object.keys(MODEL_SLUGS) as SlugProviderId[])(
    "has a PRICING entry for every registered %s slug",
    (provider) => {
      const allow = new Set(UNPRICED_SLUG_ALLOWLIST[provider] ?? []);
      const priced = (PRICING as Record<string, Record<string, unknown>>)[
        provider
      ];
      const unpriced = Object.keys(MODEL_SLUGS[provider]).filter(
        (model) => priced?.[model] === undefined && !allow.has(model)
      );
      expect(unpriced, `${provider} registered-but-unpriced`).toEqual([]);
    }
  );

  it("keeps the unpriced-slug allowlist registered and rate-free", () => {
    for (const [provider, models] of Object.entries(UNPRICED_SLUG_ALLOWLIST)) {
      for (const model of models) {
        expect(
          MODEL_SLUGS[provider as SlugProviderId],
          `${provider}/${model} allowlisted but not registered`
        ).toHaveProperty([model]);
        expect(
          (PRICING as Record<string, Record<string, unknown>>)[provider]?.[
            model
          ],
          `${provider}/${model} allowlisted but priced`
        ).toBeUndefined();
      }
    }
  });

  it("openai has token-priced models", () => {
    expect(PRICING.openai["gpt-5"]).toMatchObject({
      kind: "tokens",
      rate: { input: 1.25, output: 10 },
    });
    expect(PRICING.openai["gpt-4o-mini"]).toMatchObject({
      kind: "tokens",
      rate: { input: 0.15, output: 0.6 },
    });
  });

  it("openai prices gpt-5.6-sol with cache and long-context rates", () => {
    expect(PRICING.openai["gpt-5.6-sol"]).toEqual({
      kind: "tokens",
      rate: { input: 5, output: 30, cacheRead: 0.5, cacheWrite: 6.25 },
      longContext: {
        aboveInputTokens: 272_000,
        rate: { input: 10, output: 45, cacheRead: 1, cacheWrite: 12.5 },
      },
      source: {
        url: "https://developers.openai.com/api/docs/pricing",
        asOf: "2026-12-02",
      },
    });
  });

  it("openai prices gpt-realtime-2.1 per token modality", () => {
    expect(PRICING.openai["gpt-realtime-2.1"]).toEqual({
      kind: "tokens",
      rate: { input: 4, output: 24, cacheRead: 0.4 },
      modalityRates: {
        audio: { input: 32, cacheRead: 0.4, output: 64 },
        image: { input: 5, cacheRead: 0.5 },
      },
      source: {
        url: "https://developers.openai.com/api/docs/pricing",
        asOf: "2026-11-04",
      },
    });
  });

  it("keeps per-modality rows free of cache writes and long context", () => {
    for (const [provider, table] of Object.entries(PRICING)) {
      for (const [model, entry] of Object.entries(
        table as Record<string, (typeof PRICING)["openai"][string]>
      )) {
        if (entry.kind !== "tokens" || !entry.modalityRates) continue;
        const label = `${provider}/${model}`;
        expect(entry.longContext, label).toBeUndefined();
        expect(entry.rate.cacheWrite, label).toBeUndefined();
        expect(entry.rate.cacheWrite5m, label).toBeUndefined();
        if (
          (provider === "openai" &&
            ["gpt-image-1-mini", "chatgpt-image-latest"].includes(model)) ||
          (provider === "kie" && model.startsWith("gpt-image-2-6/")) ||
          (provider === "google" &&
            ["gemini-nano-banana-2.1", "gemini-nano-banana-3"].includes(model))
        ) {
          expect(entry.modalityRates.image?.output, label).toBeGreaterThan(0);
        } else expect(entry.modalityRates.image?.output, label).toBeUndefined();
      }
    }
  });

  it("keeps every long-context tier on the base tier's rate keys", () => {
    for (const [provider, table] of Object.entries(PRICING)) {
      for (const [model, entry] of Object.entries(
        table as Record<string, (typeof PRICING)["openai"][string]>
      )) {
        if (entry.kind !== "tokens") continue;
        const label = `${provider}/${model}`;
        expect(
          entry.rate.cacheWrite !== undefined &&
            entry.rate.cacheWrite5m !== undefined,
          `${label} sets both cacheWrite and cacheWrite5m`
        ).toBe(false);
        if (!entry.longContext) continue;
        expect(
          Number.isSafeInteger(entry.longContext.aboveInputTokens) &&
            entry.longContext.aboveInputTokens > 0,
          `${label} aboveInputTokens`
        ).toBe(true);
        expect(Object.keys(entry.longContext.rate).sort(), label).toEqual(
          Object.keys(entry.rate).sort()
        );
      }
    }
  });

  it("anthropic has token-priced models with cache rates", () => {
    expect(PRICING.anthropic["claude-opus-4-7"]).toMatchObject({
      kind: "tokens",
      rate: { input: 5, output: 25, cacheRead: 0.5, cacheWrite5m: 6.25 },
    });
  });

  it("xai has token-priced models", () => {
    expect(PRICING.xai["grok-4"]).toMatchObject({
      kind: "tokens",
      rate: { input: 1.25, output: 2.5 },
    });
    expect(PRICING.xai["grok-4.6"]).toMatchObject({
      kind: "tokens",
      rate: { input: 2, output: 6 },
    });
    expect(PRICING.xai["grok-build-0.1"]).toMatchObject({
      kind: "tokens",
      rate: { input: 1, output: 2, cacheRead: 0.2 },
    });
    expect(PRICING.xai["grok-code-fast-1"]).toBe(PRICING.xai["grok-build-0.1"]);
    expect(PRICING.xai["grok-code-fast"]).toBe(PRICING.xai["grok-build-0.1"]);
    expect(PRICING.xai["grok-code-fast-1-0825"]).toBe(
      PRICING.xai["grok-build-0.1"]
    );
  });

  // The page's figure is the 480p rate; the other tiers are recorded bills.
  it("xai has per-second video rates by resolution", () => {
    expect(PRICING.xai["grok-imagine-video"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "480p": 0.05, "720p": 0.07 },
    });
    expect(PRICING.xai["grok-imagine-video-1.5"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "480p": 0.08, "720p": 0.14, "1080p": 0.25 },
    });
    // The provider exports the preview id; it prices at the released rate.
    expect(PRICING.xai["grok-imagine-video-1.5-preview"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "480p": 0.08, "720p": 0.14, "1080p": 0.25 },
    });
    expect(PRICING.xai["grok-imagine-video-1.5-lite"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "480p": 0.02, "720p": 0.03, "1080p": 0.14 },
    });
  });

  it("xai has per-generation image rates", () => {
    expect(PRICING.xai["grok-imagine-image"]).toMatchObject({
      kind: "perUnit",
      unit: "generations",
      rates: { "": 0.02 },
    });
    expect(PRICING.xai["grok-imagine-image-2.0"]).toMatchObject({
      kind: "perUnit",
      unit: "generations",
      rates: {
        "low|1k": 0.04,
        "low|1.5k": 0.05,
        "low|2k": 0.06,
        "medium|1k": 0.06,
        "medium|1.5k": 0.07,
        "medium|2k": 0.08,
      },
    });
  });

  // From 2026-11-02 grok-imagine-image-2.0 serves the retired slug at low, so
  // the entry carries the 2.0 low row and no medium rate it cannot bill.
  it("prices retired grok-imagine-image-quality on the 2.0 low row", () => {
    const entry = PRICING.xai["grok-imagine-image-quality"];
    expect(entry.kind).toBe("perUnit");
    if (entry.kind !== "perUnit") return;

    expect(entry.unit).toBe("generations");
    expect(entry.rates).toEqual({
      "low|1k": 0.04,
      "low|1.5k": 0.05,
      "low|2k": 0.06,
    });
  });

  // The page's Imagine rates were re-read on 2026-10-31; the preview id
  // shares the 1.5 rate. The grok-imagine-image-2.0 grid comes from the
  // `pricing` list of GET /v1/image-generation-models, which the models
  // reference documents. xAI's migration note bills the retired
  // grok-imagine-image-quality slug at the 2.0 low rate from 2026-11-02.
  it("stamps the xai media rates with the pricing page read", () => {
    const sources: Record<string, { url: string; asOf: string }> = {
      ...Object.fromEntries(
        [
          "text-to-speech",
          "speech-to-text",
          "collections-search",
          "file-download",
        ].map((key) => [
          key,
          {
            url: "https://docs.x.ai/developers/pricing.md",
            asOf: "2026-11-04",
          },
        ])
      ),
      "grok-voice-3.0": {
        url: "https://docs.x.ai/developers/pricing.md",
        asOf: "2026-12-11",
      },
      "speech-to-text-streaming": {
        url: "https://docs.x.ai/developers/pricing.md",
        asOf: "2026-12-11",
      },
      "grok-imagine-image-2.0": {
        url: "https://docs.x.ai/developers/rest-api-reference/inference/models",
        asOf: "2026-10-31",
      },
      "grok-imagine-image-quality": {
        url: "https://docs.x.ai/developers/migration/imagine-image-quality-nov-2",
        asOf: "2026-11-02",
      },
    };
    for (const [model, entry] of Object.entries(PRICING.xai)) {
      if (entry.kind !== "perUnit") continue;
      expect(entry.source, model).toEqual(
        sources[model] ?? {
          url: "https://docs.x.ai/developers/pricing",
          asOf: "2026-10-31",
        }
      );
    }
  });

  it("every xai media rate carries a source url and asOf stamp", () => {
    for (const [model, entry] of Object.entries(PRICING.xai)) {
      if (entry.kind !== "perUnit") continue;
      expect(entry.source.url, model).toMatch(/^https:\/\/docs\.x\.ai\//);
      expect(entry.source.asOf, model).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  // Review finding R-3: the per-unit route is derived from the table's own
  // `kind`, so the set of per-unit xai models is pinned here rather than in a
  // hand-maintained endpoint allowlist that could drift from it.
  it("marks Grok Imagine and fixed-unit operations as per-unit", () => {
    const perUnit = Object.entries(PRICING.xai)
      .filter(([, entry]) => entry.kind === "perUnit")
      .map(([model]) => model)
      .sort();
    expect(perUnit).toEqual([
      "collections-search",
      "file-download",
      "grok-imagine-image",
      "grok-imagine-image-2.0",
      "grok-imagine-image-quality",
      "grok-imagine-video",
      "grok-imagine-video-1.5",
      "grok-imagine-video-1.5-lite",
      "grok-imagine-video-1.5-preview",
      "grok-voice-3.0",
      "speech-to-text",
      "speech-to-text-streaming",
      "text-to-speech",
    ]);
  });

  // Voice pricing from https://docs.x.ai/developers/pricing.md on 2026-12-11:
  // $0.08/min ($4.80/hr) connected audio + $0.004 per text input.
  it("prices xai grok-voice-3.0 per connected audio second with a text-input floor warning", () => {
    expect(PRICING.xai["grok-voice-3.0"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "": 0.08 / 60 },
      source: {
        url: "https://docs.x.ai/developers/pricing.md",
        asOf: "2026-12-11",
      },
    });
    const priced = computeEstimate({
      provider: "xai",
      payload: { model: "grok-voice-3.0" },
      costHints: { durationSeconds: 60 },
    });
    expect(priced.usd).toBeCloseTo(0.08, 12);
    expect(priced.breakdown).toMatchObject({
      unit: "seconds",
      units: 60,
      perUnitUsd: 0.08 / 60,
    });
    expect(priced.rateAsOf).toBe("2026-12-11");
    expect(priced.warnings).toEqual([
      "xai 'grok-voice-3.0': prices connected audio at 0.08 USD/min (0.0013333333 USD/s); text inputs bill 0.004 USD each on top, so this estimate is a floor",
    ]);

    const missingDuration = computeEstimate({
      provider: "xai",
      payload: { model: "grok-voice-3.0" },
    });
    expect(missingDuration.usd).toBe(0);
    expect(classifyEstimate(missingDuration)).toBe("prohibitive");
    expect(missingDuration.warnings.join(" ")).toContain(
      "costHints.durationSeconds"
    );
  });

  // Streaming STT pricing from https://docs.x.ai/developers/pricing.md on
  // 2026-12-11: $0.20/hr (0.20 / 3600 USD/s), plus $0.05/hr with redact.
  it("prices xai speech-to-text-streaming per second with optional redaction surcharge", () => {
    expect(PRICING.xai["speech-to-text-streaming"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "": 0.2 / 3600 },
      source: {
        url: "https://docs.x.ai/developers/pricing.md",
        asOf: "2026-12-11",
      },
    });

    const base = computeEstimate({
      provider: "xai",
      endpoint: "speech-to-text-streaming",
      payload: { model: "grok-voice-transcribe-2.0" },
      costHints: { durationSeconds: 3600 },
    });
    expect(base.usd).toBeCloseTo(0.2, 12);
    expect(base.breakdown).toMatchObject({
      unit: "seconds",
      units: 3600,
      perUnitUsd: 0.2 / 3600,
    });
    expect(base.rateAsOf).toBe("2026-12-11");

    const redacted = computeEstimate({
      provider: "xai",
      endpoint: "speech-to-text-streaming",
      payload: { model: "grok-voice-transcribe-2.0", redact: ["pii", "pci"] },
      costHints: { durationSeconds: 3600 },
    });
    expect(redacted.usd).toBeCloseTo(0.25, 12);

    const singleRedact = computeEstimate({
      provider: "xai",
      endpoint: "speech-to-text-streaming",
      payload: { model: "grok-voice-transcribe-2.0", redact: "ssn" },
      costHints: { durationSeconds: 3600 },
    });
    expect(singleRedact.usd).toBeCloseTo(0.25, 12);

    const missingDuration = computeEstimate({
      provider: "xai",
      endpoint: "speech-to-text-streaming",
      payload: { model: "grok-voice-transcribe-2.0" },
    });
    expect(missingDuration.usd).toBe(0);
    expect(classifyEstimate(missingDuration)).toBe("prohibitive");
    expect(missingDuration.warnings.join(" ")).toContain(
      "costHints.durationSeconds"
    );

    const uplift = computeEstimate({
      provider: "xai",
      endpoint: "speech-to-text-streaming",
      payload: { model: "grok-voice-transcribe-2.0" },
      costHints: { durationSeconds: 60, regionalProcessing: true },
    });
    expect(uplift.usd).toBe(0);
    expect(classifyEstimate(uplift)).toBe("prohibitive");
  });

  it("kimicoding has token-priced models", () => {
    expect(PRICING.kimicoding["kimi-k2.6"]).toMatchObject({
      kind: "tokens",
      rate: { input: 0.95, output: 4, cacheRead: 0.16 },
    });
  });

  it("fireworks has token-priced models", () => {
    expect(
      PRICING.fireworks["accounts/fireworks/models/ember-1"]
    ).toMatchObject({
      kind: "tokens",
      rate: { input: 3, output: 15, cacheRead: 0.3 },
    });
  });

  it("elevenlabs has per-unit (character) pricing", () => {
    expect(PRICING.elevenlabs.eleven_flash_v2_5).toMatchObject({
      kind: "perUnit",
      unit: "characters",
      rates: { "": 0.00004 },
    });
  });

  // Hourly list prices from https://elevenlabs.io/pricing/api on 2026-12-11
  // (0.20 USD batch, 0.22 USD realtime; 0.22 and 0.39 on 2026-11-04),
  // stored per second. 10 minutes is an exact fraction of the hour.
  it("elevenlabs prices published Scribe models per audio second", () => {
    expect(PRICING.elevenlabs.scribe_v3).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { base: 0.2 / 3600, keyterms: 0.25 / 3600 },
      source: {
        url: "https://elevenlabs.io/pricing/api",
        asOf: "2026-12-24",
      },
    });
    expect(PRICING.elevenlabs.scribe_v2).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { base: 0.2 / 3600, keyterms: 0.25 / 3600 },
      source: {
        url: "https://elevenlabs.io/pricing/api",
        asOf: "2026-12-24",
      },
    });
    expect(PRICING.elevenlabs.scribe_v2_medical).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { base: 0.2 / 3600, keyterms: 0.25 / 3600 },
    });
    expect(PRICING.elevenlabs.scribe_v2_realtime).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "": 0.22 / 3600 },
      source: { asOf: "2026-12-11" },
    });
    expect(PRICING.elevenlabs.scribe_v3_live).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "": 0.22 / 3600 },
      source: {
        url: "https://elevenlabs.io/pricing/api",
        asOf: "2026-12-11",
      },
    });
    expect(PRICING.elevenlabs.eleven_realtime_v1_max).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "": 0.08 / 60 },
      source: {
        url: "https://elevenlabs.io/pricing/api",
        asOf: "2026-12-11",
      },
    });
    expect(PRICING.elevenlabs.eleven_realtime_v1_mini).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "": 0.08 / 60 },
      source: {
        url: "https://elevenlabs.io/pricing/api",
        asOf: "2026-12-11",
      },
    });
  });

  it("kie has per-unit pricing for video", () => {
    expect(PRICING.kie["wan/2-7-text-to-video"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "720p": 0.08, "1080p": 0.12 },
    });
  });

  // Veo moved from per-second to per-video: the unit is `generations` and the
  // rates are keyed by the page's resolution columns, not a bare "" flat rate.
  it("kie prices veo per video, keyed by resolution", () => {
    expect(PRICING.kie.veo3_lite).toMatchObject({
      kind: "perUnit",
      unit: "generations",
      rates: { "720p": 0.15, "1080p": 0.175, "4k": 0.75 },
      source: { url: "https://kie.ai/veo-3-1", asOf: "2026-08-06" },
    });
  });

  it("kie prices the registered Nano Banana image model", () => {
    expect(PRICING.kie["nano-banana"]).toMatchObject({
      kind: "perUnit",
      unit: "images",
      rates: { "": 0.02 },
      source: {
        url: "https://kie.ai/nano-banana",
        asOf: "2026-07-22",
      },
    });
  });

  it("kie has tiered per-unit pricing for kling", () => {
    expect(PRICING.kie["kling-3.0/video"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: {
        std: 0.0755,
        "std|sound": 0.1135,
        pro: 0.101,
        "pro|sound": 0.151,
        "4K": 0.3775,
        "4K|sound": 0.3775,
      },
    });
  });

  it("fal has flat per-image pricing", () => {
    expect(PRICING.fal["fal-ai/nano-banana"]).toMatchObject({
      kind: "perUnit",
      unit: "images",
      rates: { "": 0.0398 },
    });
  });

  it("fal has resolution-tiered per-image pricing", () => {
    expect(PRICING.fal["fal-ai/nano-banana-pro"]).toMatchObject({
      kind: "perUnit",
      unit: "images",
      rates: { "1K": 0.15, "2K": 0.15, "4K": 0.3 },
    });
  });

  it("fal has per-megapixel pricing for area-billed models", () => {
    expect(PRICING.fal["fal-ai/flux/dev"]).toMatchObject({
      kind: "perUnit",
      unit: "megapixels",
      rates: { "": 0.025 },
    });
  });

  it("every fal rate carries a source url and an asOf stamp", () => {
    for (const [model, entry] of Object.entries(PRICING.fal)) {
      expect(entry.source.url, `fal/${model} url`).toMatch(
        /^https:\/\/fal\.ai\/models\//
      );
      expect(entry.source.asOf, `fal/${model} asOf`).toMatch(
        /^\d{4}-\d{2}-\d{2}$/
      );
    }
  });

  it("kie has flat per-second pricing for the lip-sync models", () => {
    expect(PRICING.kie["omnihuman-1-5"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "": 0.135 },
    });
    expect(PRICING.kie["volcengine/video-to-video-lip-sync"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "": 0.04 },
    });
  });

  it("kie lip-sync entries carry a source url and asOf stamp", () => {
    for (const model of [
      "omnihuman-1-5",
      "volcengine/video-to-video-lip-sync",
    ]) {
      const entry = PRICING.kie[model];
      expect(entry.source.url, model).toMatch(/^https:\/\/kie\.ai\//);
      expect(entry.source.asOf, model).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("kie lip-sync requests return estimates", () => {
    const omni = computeEstimate({
      provider: "kie" as const,
      payload: {
        model: "omnihuman-1-5",
        duration: 8,
        input: { image_url: "https://example.com/a.png" },
      },
    });
    expect(omni.usd).toBeCloseTo(1.08, 10); // 8 * 0.135
    expect(omni.source).toBe("per-unit-table");
    expect(omni.breakdown).toMatchObject({
      units: 8,
      unit: "seconds",
      perUnitUsd: 0.135,
    });
    expect(omni.warnings).toEqual([]);

    // The lip-sync schema declares no duration field — the output length
    // follows the source video — so the seconds arrive through the cost-only
    // hint rather than through a wire field the caller cannot actually send.
    const lipSync = computeEstimate({
      provider: "kie" as const,
      payload: {
        model: "volcengine/video-to-video-lip-sync",
        input: { mode: "basic" },
      },
      costHints: { durationSeconds: 12 },
    });
    expect(lipSync.usd).toBeCloseTo(0.48, 10); // 12 * 0.04
    expect(lipSync.source).toBe("per-unit-table");
    expect(lipSync.warnings).toEqual([]);
  });

  // Back-compat for the pre-hint fixture this test used to carry: callers that
  // already stuff seconds into the payload keep the estimate they had, whether
  // they use input.duration or the deprecated top-level duration.
  it("kie lip-sync still prices legacy payload durations (back-compat)", () => {
    const viaInput = computeEstimate({
      provider: "kie" as const,
      payload: {
        model: "volcengine/video-to-video-lip-sync",
        input: { duration: 12, mode: "basic" },
      },
    });
    expect(viaInput.usd).toBeCloseTo(0.48, 10); // 12 * 0.04
    expect(viaInput.warnings).toEqual([]);

    const viaTopLevel = computeEstimate({
      provider: "kie" as const,
      payload: {
        model: "volcengine/video-to-video-lip-sync",
        duration: 12,
        input: { mode: "basic" },
      },
    });
    expect(viaTopLevel.usd).toBe(viaInput.usd);
    expect(viaTopLevel.warnings).toEqual([]);
  });

  it("kie lip-sync rate is flat across mode and resolution", () => {
    const lite = computeEstimate({
      provider: "kie" as const,
      payload: {
        model: "volcengine/video-to-video-lip-sync",
        input: { duration: 10, mode: "lite" },
      },
    });
    const basic = computeEstimate({
      provider: "kie" as const,
      payload: {
        model: "volcengine/video-to-video-lip-sync",
        input: { duration: 10, mode: "basic" },
      },
    });
    expect(lite.usd).toBe(basic.usd);

    const at720 = computeEstimate({
      provider: "kie" as const,
      payload: {
        model: "omnihuman-1-5",
        duration: 5,
        input: { output_resolution: "720" },
      },
    });
    const at1080 = computeEstimate({
      provider: "kie" as const,
      payload: {
        model: "omnihuman-1-5",
        duration: 5,
        input: { output_resolution: "1080" },
      },
    });
    expect(at720.usd).toBe(at1080.usd);
  });

  // Since KIE's 2026-12-09 reprice both Gemini Omni keys bill per output
  // second by resolution alone: no mode or duration segment is left in a key.
  it("kie gemini-omni-video and flash 1.1 rate keys are resolutions only", () => {
    for (const [model, keys] of [
      ["gemini-omni-video", ["1080p", "4k", "720p"]],
      ["google/gemini-omni-flash-1-1", ["1080p", "360p", "4k", "720p"]],
    ] as const) {
      const entry = PRICING.kie[model];
      expect(entry.kind, model).toBe("perUnit");
      if (entry.kind !== "perUnit") return;
      expect(entry.unit, model).toBe("seconds");
      expect(Object.keys(entry.rates).sort(), model).toEqual(keys);
    }
  });

  it("every pricing entry has a source", () => {
    for (const [provider, models] of Object.entries(PRICING)) {
      for (const [model, entry] of Object.entries(models)) {
        expect(entry.source, `${provider}/${model}`).toBeDefined();
        expect(entry.source.url, `${provider}/${model}`).toBeTruthy();
      }
    }
  });

  it("token entries have input and output rates", () => {
    for (const [provider, models] of Object.entries(PRICING)) {
      for (const [model, entry] of Object.entries(models)) {
        if (entry.kind === "tokens") {
          expect(entry.rate.input, `${provider}/${model} input`).toBeDefined();
          expect(
            entry.rate.output,
            `${provider}/${model} output`
          ).toBeDefined();
          expect(
            entry.rate.input,
            `${provider}/${model} input`
          ).toBeGreaterThanOrEqual(0);
          expect(
            entry.rate.output,
            `${provider}/${model} output`
          ).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it("stamps googleflow rates with their own asOf, ahead of the global", () => {
    // The Veo credit costs were read on 2026-07-20. The image models'
    // zero-credit entries (ac-j3d6ki.5) were read on 2026-10-17. The three ids
    // Google retired on 2026-12-05 were re-priced to the models they run from
    // the 2026-12-09 read (ac-w03y60), and Nano Banana 3's zero-credit entry
    // comes from the 2026-12-09 read of the POST /images page (ac-fi1oz2).
    const readOn20261209 = new Set([
      "veo-3.1-quality",
      "veo-3.1-fast",
      "omni-flash",
      "nano-banana-3",
    ]);
    const readOn20261017 = new Set([
      "nano-banana-2-lite",
      "nano-banana-2",
      "nano-banana-pro",
      "nano-banana",
      "imagen-4",
    ]);
    for (const [model, entry] of Object.entries(PRICING.googleflow)) {
      expect(entry.source.asOf, model).toBe(
        model === "omni-flash-1.2"
          ? "2026-11-22"
          : model === "videos/extend"
            ? "2026-12-08"
            : model === "videos/upscale" || readOn20261209.has(model)
              ? "2026-12-09"
              : readOn20261017.has(model)
                ? "2026-10-17"
                : "2026-07-20"
      );
      expect(Date.parse(entry.source.asOf as string), model).toBeGreaterThan(
        Date.parse(PRICING_AS_OF)
      );
    }
  });

  // REQ-003 table shape: every googleflow variant exposes exactly the four
  // plan rates, ordered by credit value. A priced variant is strictly
  // plus > pro > ultra-99 > ultra > 0, so Plus is the highest rate everywhere
  // (the unrecognized-tier fallback never under-charges); a zero-credit
  // variant (lite-low-priority, every image model) is 0 on all four.
  it("googleflow prices every variant on all four plans, plus > pro > ultra-99 > ultra", () => {
    const plans = ["plus", "pro", "ultra-99", "ultra"];
    for (const [model, entry] of Object.entries(PRICING.googleflow)) {
      expect(entry.kind, model).toBe("perUnit");
      if (entry.kind !== "perUnit") continue;
      const variants = new Map<string, Map<string, number>>();
      for (const [key, usd] of Object.entries(entry.rates)) {
        const cut = key.lastIndexOf("|");
        const variant = cut === -1 ? "" : key.slice(0, cut);
        const plan = key.slice(cut + 1);
        if (!variants.has(variant)) variants.set(variant, new Map());
        variants.get(variant)?.set(plan, usd);
      }
      expect(variants.size, `${model} variants`).toBeGreaterThan(0);
      for (const [variant, byPlan] of variants) {
        const label = `${model} ${variant || "(flat)"}`;
        // 4K upscale is only offered on Ultra; absent tiers fail closed.
        if (model === "videos/upscale" && variant === "4K") {
          expect([...byPlan.keys()].sort(), label).toEqual([
            "ultra",
            "ultra-99",
          ]);
          expect(byPlan.get("ultra")).toBe(50 * 0.008);
          expect(byPlan.get("ultra-99")).toBe(50 * 0.01);
          continue;
        }
        expect([...byPlan.keys()].sort(), label).toEqual([...plans].sort());
        const usd = plans.map((plan) => byPlan.get(plan) ?? NaN);
        if (usd.every((x) => x === 0)) continue;
        expect(usd[0], `${label} plus > pro`).toBeGreaterThan(usd[1]);
        expect(usd[1], `${label} pro > ultra-99`).toBeGreaterThan(usd[2]);
        expect(usd[2], `${label} ultra-99 > ultra`).toBeGreaterThan(usd[3]);
        expect(usd[3], `${label} ultra > 0`).toBeGreaterThan(0);
      }
    }
  });

  it("per-unit entries have at least one rate", () => {
    for (const [provider, models] of Object.entries(PRICING)) {
      for (const [model, entry] of Object.entries(models)) {
        if (entry.kind === "perUnit") {
          expect(
            Object.keys(entry.rates).length,
            `${provider}/${model} rates`
          ).toBeGreaterThan(0);
        }
      }
    }
  });
});

// The kie video entries whose upstream schema carries no duration field at
// all: the output length follows a source clip or a driving audio track, so
// the payload can never bound the estimate on its own.
//
// Every payload here is deliberately duration-free — `costHints` is the only
// seconds source. The tiered entries still carry their selector value
// (`input.resolution` for happyhorse, `input.mode` for kling motion-control);
// without it the variant key is "" and the estimate fails on "no rate for
// variant" rather than on units, which would make `warnings: []` unreachable
// for reasons that have nothing to do with the hint.
const HINT_ONLY_KIE = [
  // happyhorse/video-edit bills input plus output. These 6 s clips fit
  // within the 15 s edit limit, so the billed seconds count each clip twice.
  {
    label: "happyhorse/video-edit @720p",
    model: "happyhorse/video-edit",
    input: {
      video_url: "https://example.com/in.mp4",
      resolution: "720p",
    } as Record<string, unknown>,
    seconds: 6,
    units: 12,
    perUnitUsd: 0.14,
  },
  {
    label: "happyhorse/video-edit @1080p",
    model: "happyhorse/video-edit",
    input: {
      video_url: "https://example.com/in.mp4",
      resolution: "1080p",
    } as Record<string, unknown>,
    seconds: 6,
    units: 12,
    perUnitUsd: 0.24,
  },
  {
    label: "kling-3.0/motion-control @720p",
    model: "kling-3.0/motion-control",
    input: {
      video_url: "https://example.com/in.mp4",
      mode: "720p",
    } as Record<string, unknown>,
    seconds: 5,
    perUnitUsd: 0.1135,
  },
  {
    label: "kling-3.0/motion-control @1080p",
    model: "kling-3.0/motion-control",
    input: {
      video_url: "https://example.com/in.mp4",
      mode: "1080p",
    } as Record<string, unknown>,
    seconds: 5,
    perUnitUsd: 0.151,
  },
  {
    label: "omnihuman-1-5",
    model: "omnihuman-1-5",
    input: {
      image_url: "https://example.com/a.png",
      audio_url: "https://example.com/a.mp3",
    } as Record<string, unknown>,
    seconds: 8,
    perUnitUsd: 0.135,
  },
  {
    label: "volcengine/video-to-video-lip-sync",
    model: "volcengine/video-to-video-lip-sync",
    input: {
      video_url: "https://example.com/in.mp4",
      mode: "basic",
    } as Record<string, unknown>,
    seconds: 12,
    perUnitUsd: 0.04,
  },
  {
    label: "happyhorse/video-edit",
    model: "happyhorse/video-edit",
    input: {
      video_url: "https://example.com/in.mp4",
      resolution: "720p",
    } as Record<string, unknown>,
    seconds: 8,
    units: 16,
    perUnitUsd: 0.14,
  },
  // 2026-08-06 pull: four more per-second families whose schema carries no
  // duration field. Motion-control follows the source clip; the avatar and
  // InfiniTalk models follow the driving audio; topaz follows the input video.
  {
    label: "kling-2.6/motion-control @720p",
    model: "kling-2.6/motion-control",
    input: {
      input_urls: ["https://example.com/x.jpg"],
      video_urls: ["https://example.com/in.mp4"],
      character_orientation: "image",
      mode: "720p",
    } as Record<string, unknown>,
    seconds: 5,
    perUnitUsd: 0.063,
  },
  {
    label: "kling-2.6/motion-control @1080p",
    model: "kling-2.6/motion-control",
    input: {
      input_urls: ["https://example.com/x.jpg"],
      video_urls: ["https://example.com/in.mp4"],
      character_orientation: "image",
      mode: "1080p",
    } as Record<string, unknown>,
    seconds: 5,
    perUnitUsd: 0.101,
  },
  {
    label: "kling/ai-avatar-standard",
    model: "kling/ai-avatar-standard",
    input: {
      image_url: "https://example.com/a.png",
      audio_url: "https://example.com/a.mp3",
      prompt: "x",
    } as Record<string, unknown>,
    seconds: 12,
    perUnitUsd: 0.0505,
  },
  {
    label: "kling/ai-avatar-pro",
    model: "kling/ai-avatar-pro",
    input: {
      image_url: "https://example.com/a.png",
      audio_url: "https://example.com/a.mp3",
      prompt: "x",
    } as Record<string, unknown>,
    seconds: 12,
    perUnitUsd: 0.101,
  },
  {
    label: "topaz/video-upscale @4x",
    model: "topaz/video-upscale",
    input: {
      video_url: "https://example.com/in.mp4",
      upscale_factor: "4",
    } as Record<string, unknown>,
    seconds: 10,
    perUnitUsd: 0.07,
  },
  {
    label: "infinitalk/from-audio @720p",
    model: "infinitalk/from-audio",
    input: {
      image_url: "https://example.com/a.png",
      audio_url: "https://example.com/a.mp3",
      prompt: "x",
      resolution: "720p",
    } as Record<string, unknown>,
    seconds: 15,
    perUnitUsd: 0.06,
  },
];

describe("kie costHints.durationSeconds", () => {
  it.each(HINT_ONLY_KIE)(
    "bounds $label from the hint alone",
    ({ model, input, seconds, perUnitUsd, units = seconds }) => {
      const costHints: CostHints = { durationSeconds: seconds };
      const req: EstimateRequest = {
        provider: "kie",
        payload: { model, input },
        costHints,
      };
      const result = computeEstimate(req);

      expect(result.usd).toBeCloseTo(units * perUnitUsd, 10);
      expect(result.source).toBe("per-unit-table");
      expect(result.breakdown).toEqual({
        units,
        unit: "seconds",
        perUnitUsd,
      });
      expect(result.warnings).toEqual([]);
    }
  );

  it.each(HINT_ONLY_KIE)(
    "tells a $label caller which field to pass when nothing bounds it",
    ({ model, input }) => {
      const result = computeEstimate({
        provider: "kie" as const,
        payload: { model, input },
      });

      expect(result.usd).toBe(0);
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toContain("costHints.durationSeconds");
      expect(result.warnings[0]).toContain(model);
    }
  );

  // Precedence tier 1: the wire field is what upstream actually bills, so a
  // present input.duration outranks any hint.
  it("bills the wire input.duration over a conflicting hint", () => {
    const result = computeEstimate({
      provider: "kie" as const,
      payload: {
        model: "wan/2-7-text-to-video",
        input: { prompt: "a sunset", duration: 8, resolution: "720p" },
      },
      costHints: { durationSeconds: 3 },
    });

    expect(result.usd).toBeCloseTo(0.64, 10); // 8 * 0.08, not 3 * 0.08
    expect(result.breakdown.units).toBe(8);
    expect(result.warnings).toEqual([]);
  });

  // Tier 1 is a stop, not a probe. A present-but-uncoercible input.duration
  // means the wire value is malformed, so pricing must fail loudly rather than
  // fall through to the hint or to the deprecated top-level field and quote a
  // number the caller never asked upstream for.
  it("stops at an uncoercible wire input.duration instead of falling through", () => {
    const hinted = computeEstimate({
      provider: "kie" as const,
      payload: {
        model: "wan/2-7-text-to-video",
        input: { prompt: "a sunset", duration: "about eight" },
      },
      costHints: { durationSeconds: 6 },
    });

    expect(hinted.usd).toBe(0); // not 0.6 — the hint must not rescue it
    expect(hinted.warnings).toHaveLength(1);
    expect(hinted.warnings[0]).toContain("costHints.durationSeconds");

    const alsoLegacy = computeEstimate({
      provider: "kie" as const,
      payload: {
        model: "wan/2-7-text-to-video",
        duration: 8,
        input: { prompt: "a sunset", duration: "about eight" },
      },
      costHints: { durationSeconds: 6 },
    });

    expect(alsoLegacy.usd).toBe(0); // not 0.8 either
    expect(alsoLegacy.warnings).toHaveLength(1);
  });

  // Precedence tier 3: the deprecated top-level convention keeps its 0.8.0
  // estimate for callers who never adopt the hint.
  it("keeps the legacy top-level duration estimate unchanged", () => {
    const result = computeEstimate({
      provider: "kie" as const,
      payload: { model: "omnihuman-1-5", duration: 8 },
    });

    expect(result.usd).toBeCloseTo(1.08, 10); // 8 * 0.135
    expect(result.breakdown.units).toBe(8);
    expect(result.warnings).toEqual([]);
  });

  // Precedence tier 2 beats tier 3: with no wire field in play, the declared
  // hint wins over the deprecated top-level channel.
  it("lets the hint outrank the deprecated top-level duration", () => {
    const result = computeEstimate({
      provider: "kie" as const,
      payload: { model: "omnihuman-1-5", duration: 8 },
      costHints: { durationSeconds: 4 },
    });

    expect(result.usd).toBeCloseTo(0.54, 10); // 4 * 0.135
    expect(result.breakdown.units).toBe(4);
    expect(result.warnings).toEqual([]);
  });

  it.each(["5s", "5"])(
    "still coerces the string wire duration %s",
    (duration) => {
      const result = computeEstimate({
        provider: "kie" as const,
        payload: {
          model: "kling-3.0/motion-control",
          input: {
            video_url: "https://example.com/in.mp4",
            mode: "720p",
            duration,
          },
        },
      });

      expect(result.usd).toBeCloseTo(0.5675, 10); // 5 * 0.1135
      expect(result.breakdown.units).toBe(5);
      expect(result.warnings).toEqual([]);
    }
  );

  // An unusable hint is ABSENT, not a number to multiply by: it must fall
  // through to the missing-units warning rather than produce -0.20 or NaN.
  it.each([
    { label: "zero", costHints: { durationSeconds: 0 } as CostHints },
    { label: "negative", costHints: { durationSeconds: -5 } as CostHints },
    { label: "NaN", costHints: { durationSeconds: NaN } as CostHints },
    {
      label: "Infinity",
      costHints: { durationSeconds: Infinity } as CostHints,
    },
    {
      // Untyped JS callers can reach this path; the guard is runtime, not
      // compile-time.
      label: "a non-number",
      costHints: { durationSeconds: "12" } as unknown as CostHints,
    },
  ])(
    "rejects $label durationSeconds without inventing a number",
    ({ costHints }) => {
      const result = computeEstimate({
        provider: "kie" as const,
        payload: {
          model: "volcengine/video-to-video-lip-sync",
          input: { video_url: "https://example.com/in.mp4", mode: "basic" },
        },
        costHints,
      });

      expect(result.usd).toBe(0);
      expect(Number.isFinite(result.usd)).toBe(true);
      expect(result.usd).toBeGreaterThanOrEqual(0);
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toContain("costHints.durationSeconds");
    }
  );

  // gemini-omni-video reads its seconds from the wire duration, then the
  // hint, so a hinted call prices the same seconds as the wire one.
  it("selects the same gemini-omni-video rate row from the hint as from the wire", () => {
    const viaWire = computeEstimate({
      provider: "kie" as const,
      payload: {
        model: "gemini-omni-video",
        input: { prompt: "a cat", duration: 6, resolution: "720p" },
      },
    });
    const viaHint = computeEstimate({
      provider: "kie" as const,
      payload: {
        model: "gemini-omni-video",
        input: { prompt: "a cat", resolution: "720p" },
      },
      costHints: { durationSeconds: 6 },
    });

    expect(viaWire.usd).toBeCloseTo(0.27, 10); // 6 s x 0.045 at 720p
    expect(viaHint.usd).toBe(viaWire.usd);
    expect(viaHint.breakdown).toEqual(viaWire.breakdown);
    expect(viaHint.warnings).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Veo per-video restructure + endpoint-keyed kie entries (REQ-004 veo row,
// REQ-006, REQ-010). Rates verified against the 2026-08-06 kie pricing pull.
// ---------------------------------------------------------------------------

const kieEstimate = (
  payload: Record<string, unknown>,
  extra: Partial<EstimateRequest> = {}
) => computeEstimate({ provider: "kie", payload, ...extra } as EstimateRequest);

describe("Seedance 1.0 billed-duration precedence", () => {
  it.each([
    ["bytedance/v1-lite-text-to-video", 0.0225],
    ["bytedance/v1-lite-image-to-video", 0.0225],
    ["bytedance/v1-pro-text-to-video", 0.0513],
    ["bytedance/v1-pro-image-to-video", 0.0513],
  ] as const)(
    "prices %s from wire/default, never a cost-only hint",
    (model, rate) => {
      for (const durationSeconds of [3, 10]) {
        const extra = { costHints: { durationSeconds } };
        expect(kieEstimate({ model, input: {} }, extra).usd).toBeCloseTo(
          5 * rate,
          10
        );
        expect(
          kieEstimate({ model, duration: 3, input: {} }, extra).usd
        ).toBeCloseTo(5 * rate, 10);
        expect(
          kieEstimate({ model, input: { duration: "10" } }, extra).usd
        ).toBeCloseTo(10 * rate, 10);
        for (const duration of [null, "abc"]) {
          const invalid = kieEstimate({ model, input: { duration } }, extra);
          expect(invalid.usd).toBe(0);
          expect(invalid.warnings.length).toBeGreaterThan(0);
        }
      }
    }
  );
});

// The fail-closed shape shared by every kie entry on the "(input video
// duration + output video duration) x rate" rule — Wan 3.0 first (ac-ge9l10),
// the Seedance families and MiniMax H3 reference-to-video since ac-u8y5xg: no
// figure, an empty breakdown, the table source, the global stamp, and exactly
// one warning naming the pricing key, the field, the rule and the hint.
const expectInputRuleFailure = (
  result: ReturnType<typeof kieEstimate>,
  model: string
) => {
  expect(result.usd).toBe(0);
  expect(result.breakdown).toEqual({});
  expect(result.source).toBe("per-unit-table");
  expect(result.rateAsOf).toBe(PRICING_AS_OF);
  expect(result.warnings).toHaveLength(1);
  for (const needle of [
    model,
    "reference_video_urls",
    "input video duration",
    "inputDurationSeconds",
  ]) {
    expect(result.warnings[0]).toContain(needle);
  }
};

describe("kie veo per-video pricing", () => {
  // The behavior-change pin: veo used to bill per second, so a duration hint
  // scaled the price. It bills per video now, and this rate must not move no
  // matter what the caller declares.
  it.each([undefined, 4, 8, 30])(
    "prices veo3_lite 1080p at $0.175 regardless of costHints.durationSeconds=%s",
    (durationSeconds) => {
      const result = kieEstimate(
        { model: "veo3_lite", prompt: "a sunset", resolution: "1080p" },
        durationSeconds === undefined
          ? {}
          : { costHints: { durationSeconds } as CostHints }
      );

      expect(result.usd).toBeCloseTo(0.175, 10);
      expect(result.source).toBe("per-unit-table");
      expect(result.breakdown).toEqual({
        units: 1,
        unit: "generations",
        perUnitUsd: 0.175,
      });
      expect(result.warnings).toEqual([]);
    }
  );

  // A wire `duration` is equally inert — the field still exists on the veo
  // schema, it just no longer scales the bill.
  it("prices veo3_lite the same with and without a wire duration", () => {
    const withDuration = kieEstimate({
      model: "veo3_lite",
      prompt: "a sunset",
      resolution: "4k",
      duration: 8,
    });
    const withoutDuration = kieEstimate({
      model: "veo3_lite",
      prompt: "a sunset",
      resolution: "4k",
    });

    expect(withDuration.usd).toBeCloseTo(0.75, 10);
    expect(withoutDuration.usd).toBe(withDuration.usd);
  });

  it.each([
    { model: "veo3_lite", resolution: "720p", usd: 0.15 },
    { model: "veo3_lite", resolution: "1080p", usd: 0.175 },
    { model: "veo3_lite", resolution: "4k", usd: 0.75 },
  ])("prices $model at $resolution", ({ model, resolution, usd }) => {
    const result = kieEstimate({ model, prompt: "a sunset", resolution });

    expect(result.usd).toBeCloseTo(usd, 10);
    expect(result.breakdown.unit).toBe("generations");
    expect(result.warnings).toEqual([]);
  });

  it("defaults to 720p for veo3_lite", () => {
    const result = kieEstimate({ model: "veo3_lite", prompt: "a sunset" });
    expect(result.usd).toBeCloseTo(0.15, 10);
    expect(result.warnings).toEqual([]);
  });

  it.each(["veo3", "veo3_fast"])(
    "fails closed for retired model %s",
    (model) => {
      const result = kieEstimate({ model, prompt: "a sunset" });
      expect(result.usd).toBe(0);
      expect(result.warnings.join()).toContain(`model '${model}' not found`);
    }
  );

  it("fails closed when the generation model is omitted", () => {
    const result = kieEstimate({ prompt: "a sunset" });
    expect(result.usd).toBe(0);
    expect(result.warnings.join()).toContain(
      "endpoint or payload.model is required"
    );
  });
});

describe("kie veo auxiliary endpoints", () => {
  it("prices veo/extend lite per video", () => {
    const result = kieEstimate(
      { taskId: "t", prompt: "keep going", model: "lite" },
      { endpoint: "veo/extend" }
    );

    expect(result.usd).toBeCloseTo(0.15, 10);
    expect(result.breakdown).toEqual({
      units: 1,
      unit: "generations",
      perUnitUsd: 0.15,
    });
    expect(result.warnings).toEqual([]);
  });

  it.each(["fast", "quality"])(
    "fails closed for retired veo/extend tier %s",
    (model) => {
      const result = kieEstimate(
        { taskId: "t", prompt: "keep going", model },
        { endpoint: "veo/extend" }
      );
      expect(result.usd).toBe(0);
      expect(result.warnings.join()).toContain(
        `no rate for variant '${model}'`
      );
    }
  );

  // Unlike the model-keyed generate entries, the endpoint key resolves without
  // `payload.model`, so the documented default is reachable here. KIE's
  // default became "lite" when it retired fast and quality on 2026-12-09.
  it("applies the documented lite default when veo/extend omits model", () => {
    const result = kieEstimate(
      { taskId: "t", prompt: "keep going" },
      { endpoint: "veo/extend" }
    );

    expect(result.usd).toBeCloseTo(0.15, 10);
    expect(result.warnings).toEqual([]);
  });

  // Every tier VeoExtendRequestSchema accepts has a rate, and no other.
  it("prices exactly the veo/extend tiers the schema accepts", () => {
    const entry = PRICING.kie["veo/extend"];
    expect(entry.kind).toBe("perUnit");
    if (entry.kind !== "perUnit") throw new Error("expected a per-unit entry");
    expect(Object.keys(entry.rates).sort()).toEqual(
      [...VeoExtendRequestSchema.shape.model.unwrap().options].sort()
    );
  });

  it.each([
    { endpoint: "veo/get-1080p-video", usd: 0.025 },
    { endpoint: "veo/get-4k-video", usd: 0.6 },
  ])("prices $endpoint flat", ({ endpoint, usd }) => {
    const result = kieEstimate({ taskId: "t" }, { endpoint });

    expect(result.usd).toBeCloseTo(usd, 10);
    expect(result.breakdown).toEqual({
      units: 1,
      unit: "generations",
      perUnitUsd: usd,
    });
  });
});

describe("kie runway / gpt4o-image / flux-kontext", () => {
  // `duration` is numeric on the wire (5 | 10), so this also pins the String
  // coercion at pick time — asString alone would miss every rate.
  it.each([
    { duration: 5, quality: "720p", usd: 0.06 },
    { duration: 10, quality: "720p", usd: 0.15 },
    { duration: 5, quality: "1080p", usd: 0.15 },
  ])(
    "prices runway/generate $duration s at $quality",
    ({ duration, quality, usd }) => {
      const result = kieEstimate(
        { prompt: "a cat", duration, quality },
        { endpoint: "runway/generate" }
      );

      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.breakdown).toEqual({
        units: 1,
        unit: "generations",
        perUnitUsd: usd,
      });
      expect(result.warnings).toEqual([]);
    }
  );

  // Upstream documents 10s @ 1080p as unsupported and publishes no rate, so
  // the estimate must fail rather than invent one.
  it("has no runway/generate rate for the unsupported 10s 1080p combo", () => {
    const result = kieEstimate(
      { prompt: "a cat", duration: 10, quality: "1080p" },
      { endpoint: "runway/generate" }
    );

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("10|1080p");
  });

  it.each([
    { quality: "720p", usd: 0.06 },
    { quality: "1080p", usd: 0.15 },
  ])("prices runway/extend at $quality", ({ quality, usd }) => {
    const result = kieEstimate(
      { taskId: "t", prompt: "more", quality },
      { endpoint: "runway/extend" }
    );

    expect(result.usd).toBeCloseTo(usd, 10);
    expect(result.warnings).toEqual([]);
  });

  it("prices gpt4o-image/generate flat per image", () => {
    const result = kieEstimate(
      { prompt: "a cat", size: "1:1" },
      { endpoint: "gpt4o-image/generate" }
    );

    expect(result.usd).toBeCloseTo(0.03, 10);
    expect(result.breakdown).toEqual({
      units: 1,
      unit: "images",
      perUnitUsd: 0.03,
    });
  });

  it.each([
    { model: "flux-kontext-pro", usd: 0.025 },
    { model: "flux-kontext-max", usd: 0.05 },
  ])("prices $model per image", ({ model, usd }) => {
    const result = kieEstimate({ model, prompt: "a cat" });

    expect(result.usd).toBeCloseTo(usd, 10);
    expect(result.breakdown).toEqual({
      units: 1,
      unit: "images",
      perUnitUsd: usd,
    });
  });

  // Model-keyed entries cannot apply upstream's documented default model: with
  // no `payload.model` and no caller endpoint there is no pricing key at all,
  // so the estimate fails by engine rule instead of guessing flux-kontext-pro.
  it("fails the estimate when flux-kontext omits payload.model", () => {
    const result = kieEstimate({ prompt: "a cat" });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("endpoint or payload.model");
  });
});

describe("kie suno rows", () => {
  it("prices suno/timestamped-lyrics flat per request", () => {
    const result = kieEstimate(
      { taskId: "t", audioId: "a" },
      { endpoint: "suno/timestamped-lyrics" }
    );

    expect(result.usd).toBeCloseTo(0.0025, 10);
    expect(result.breakdown).toEqual({
      units: 1,
      unit: "generations",
      perUnitUsd: 0.0025,
    });
    expect(result.warnings).toEqual([]);
  });

  // Published at 0 credits. These resolve to a real $0 estimate rather than
  // failing with "model not found" — the reason they are entries at all.
  it.each([
    "suno/cover-generate",
    "suno/persona-generate",
    "suno/midi-generate",
  ])("resolves %s to a $0 estimate", (endpoint) => {
    const result = kieEstimate({ taskId: "t" }, { endpoint });

    expect(result.usd).toBe(0);
    expect(result.source).toBe("per-unit-table");
    expect(result.breakdown).toEqual({
      units: 1,
      unit: "generations",
      perUnitUsd: 0,
    });
    expect(result.warnings).toEqual([]);
  });

  // The two schema-representable separate-vocals rates stay as they are; the
  // page's "Advanced Split" ($0.10) has no schema discriminator to key on.
  it.each([
    { type: "separate_vocal", usd: 0.05 },
    { type: "split_stem", usd: 0.25 },
  ])("prices suno/vocal-removal-generate $type", ({ type, usd }) => {
    const result = kieEstimate(
      {
        taskId: "t",
        audioId: "a",
        callBackUrl: "https://example.com/cb",
        type,
      },
      { endpoint: "suno/vocal-removal-generate" }
    );

    expect(result.usd).toBeCloseTo(usd, 10);
  });
});

// createTask image families added by the same 2026-08-06 pull (REQ-005).
// Every family gets at least one estimate-level assertion; the blocks below
// additionally pin the three decisions this item had to make — the seedream
// 4.5 id mapping, the string-enum image count, and the two places where an
// omitted field has no documented default to fall back to.
const IMAGE_FAMILY_RATES = [
  // Seedream 5 Pro — quality tiers (basic = the page's 1K/1.5K rows).
  {
    model: "seedream/5-pro-text-to-image",
    input: { quality: "basic" },
    usd: 0.035,
  },
  {
    model: "seedream/5-pro-text-to-image",
    input: { quality: "high" },
    usd: 0.07,
  },
  {
    model: "seedream/5-pro-image-to-image",
    input: {
      quality: "basic",
      image_urls: ["https://example.com/input.png"],
    },
    usd: 0.035,
  },
  {
    model: "seedream/5-pro-image-to-image",
    input: {
      quality: "high",
      image_urls: ["https://example.com/input.png"],
    },
    usd: 0.07,
  },
  // Seedream 4.5 — one published rate for the family.
  { model: "seedream/4.5-text-to-image", input: {}, usd: 0.0325 },
  { model: "seedream/4.5-edit", input: {}, usd: 0.0325 },
  // Nano Banana 2.1 — resolution tiers. Omitted resolution uses the 1K default.
  { model: "nano-banana-2-1", input: {}, usd: 0.02 },
  { model: "nano-banana-2-1", input: { resolution: "1K" }, usd: 0.02 },
  { model: "nano-banana-2-1", input: { resolution: "2K" }, usd: 0.03 },
  { model: "nano-banana-2-1", input: { resolution: "4K" }, usd: 0.045 },
  // Nano Banana 3 — the same tiers plus 8K (re-read 2026-12-11). Omitted
  // resolution uses the 1K default; references, background, video_url,
  // mask_url and output_format add nothing.
  { model: "nano-banana-3", input: {}, usd: 0.02 },
  { model: "nano-banana-3", input: { resolution: "1K" }, usd: 0.02 },
  { model: "nano-banana-3", input: { resolution: "2K" }, usd: 0.03 },
  { model: "nano-banana-3", input: { resolution: "4K" }, usd: 0.045 },
  { model: "nano-banana-3", input: { resolution: "8K" }, usd: 0.09 },
  {
    model: "nano-banana-3",
    input: {
      resolution: "2K",
      background: "transparent",
      output_format: "webp",
      image_input: ["https://example.com/a.png", "https://example.com/b.png"],
      video_url: "https://example.com/ref.mp4",
    },
    usd: 0.03,
  },
  {
    model: "nano-banana-3",
    input: {
      resolution: "4K",
      image_input: ["https://example.com/a.png"],
      mask_url: "https://example.com/mask.png",
      output_format: "png",
    },
    usd: 0.045,
  },
  // Flat single-rate families.
  { model: "nano-banana-2-lite", input: {}, usd: 0.02 },
  { model: "google/nano-banana", input: {}, usd: 0.02 },
  { model: "google/nano-banana-edit", input: {}, usd: 0.02 },
  { model: "google/imagen4", input: {}, usd: 0.04 },
  { model: "google/imagen4-fast", input: {}, usd: 0.02 },
  { model: "google/imagen4-ultra", input: {}, usd: 0.06 },
  { model: "z-image", input: {}, usd: 0.004 },
  { model: "recraft/crisp-upscale", input: {}, usd: 0.0025 },
  { model: "recraft/remove-background", input: {}, usd: 0.005 },
  // GPT Image 1.5 — quality tiers on both modalities.
  {
    model: "gpt-image/1.5-text-to-image",
    input: { quality: "medium" },
    usd: 0.02,
  },
  {
    model: "gpt-image/1.5-text-to-image",
    input: { quality: "high" },
    usd: 0.11,
  },
  {
    model: "gpt-image/1.5-image-to-image",
    input: { quality: "medium" },
    usd: 0.02,
  },
  {
    model: "gpt-image/1.5-image-to-image",
    input: { quality: "high" },
    usd: 0.11,
  },
  // Flux 2 — resolution tiers on the flex and pro ladders.
  {
    model: "flux-2/flex-text-to-image",
    input: { resolution: "1K" },
    usd: 0.07,
  },
  {
    model: "flux-2/flex-text-to-image",
    input: { resolution: "2K" },
    usd: 0.12,
  },
  {
    model: "flux-2/flex-image-to-image",
    input: { resolution: "1K" },
    usd: 0.07,
  },
  {
    model: "flux-2/flex-image-to-image",
    input: { resolution: "2K" },
    usd: 0.12,
  },
  {
    model: "flux-2/pro-text-to-image",
    input: { resolution: "1K" },
    usd: 0.025,
  },
  {
    model: "flux-2/pro-text-to-image",
    input: { resolution: "2K" },
    usd: 0.035,
  },
  {
    model: "flux-2/pro-image-to-image",
    input: { resolution: "1K" },
    usd: 0.025,
  },
  {
    model: "flux-2/pro-image-to-image",
    input: { resolution: "2K" },
    usd: 0.035,
  },
  // Ideogram — the V3 ladder (the Example Mapping case in requirements.md).
  {
    model: "ideogram/v3-text-to-image",
    input: { rendering_speed: "TURBO" },
    usd: 0.0175,
  },
  {
    model: "ideogram/v3-text-to-image",
    input: { rendering_speed: "BALANCED" },
    usd: 0.035,
  },
  {
    model: "ideogram/v3-text-to-image",
    input: { rendering_speed: "QUALITY" },
    usd: 0.05,
  },
  {
    model: "ideogram/v3-edit",
    input: { rendering_speed: "TURBO" },
    usd: 0.0175,
  },
  {
    model: "ideogram/v3-remix",
    input: { rendering_speed: "QUALITY" },
    usd: 0.05,
  },
  // Ideogram — the Character ladder.
  {
    model: "ideogram/character",
    input: { rendering_speed: "TURBO" },
    usd: 0.06,
  },
  {
    model: "ideogram/character",
    input: { rendering_speed: "BALANCED" },
    usd: 0.09,
  },
  {
    model: "ideogram/character",
    input: { rendering_speed: "QUALITY" },
    usd: 0.12,
  },
  {
    model: "ideogram/character-edit",
    input: { rendering_speed: "QUALITY" },
    usd: 0.12,
  },
  {
    model: "ideogram/character-remix",
    input: { rendering_speed: "TURBO" },
    usd: 0.06,
  },
];

describe("kie createTask image families (REQ-005)", () => {
  it.each(IMAGE_FAMILY_RATES)(
    "prices $model $input at $usd per image",
    ({ model, input, usd }) => {
      const result = kieEstimate({ model, input: { prompt: "x", ...input } });

      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.source).toBe("per-unit-table");
      expect(result.breakdown).toEqual({
        units: 1,
        unit: "images",
        perUnitUsd: usd,
      });
    }
  );

  // Documented upstream defaults, applied only where the model's own docs
  // page publishes one.
  it.each([
    { model: "gpt-image/1.5-text-to-image", usd: 0.02, note: "medium" },
    { model: "gpt-image/1.5-image-to-image", usd: 0.02, note: "medium" },
    { model: "flux-2/pro-text-to-image", usd: 0.025, note: "1K" },
    { model: "flux-2/flex-text-to-image", usd: 0.07, note: "1K" },
    { model: "ideogram/v3-edit", usd: 0.035, note: "BALANCED" },
    { model: "ideogram/character", usd: 0.09, note: "BALANCED" },
    { model: "ideogram/character-edit", usd: 0.09, note: "BALANCED" },
    { model: "ideogram/character-remix", usd: 0.09, note: "BALANCED" },
  ])(
    "falls back to the documented $note default for $model",
    ({ model, usd }) => {
      const result = kieEstimate({ model, input: { prompt: "x" } });

      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.warnings).toEqual([]);
    }
  );

  it.each(["seedream/5-pro-text-to-image", "seedream/5-pro-image-to-image"])(
    "fails %s when live createTask quality is omitted",
    (model) => {
      const input =
        model === "seedream/5-pro-image-to-image"
          ? { prompt: "x", image_urls: ["https://example.com/input.png"] }
          : { prompt: "x" };
      const parsed =
        model === "seedream/5-pro-image-to-image"
          ? SeedreamProImageToImageRequestSchema.safeParse({ model, input })
          : SeedreamProTextToImageRequestSchema.safeParse({ model, input });
      expect(parsed.success).toBe(false);

      const result = kieEstimate({ model, input });

      expect(result.usd).toBe(0);
      expect(result.breakdown).toEqual({});
      expect(result.warnings).toEqual([
        `kie '${model}': missing required selector(s): quality`,
      ]);
    }
  );

  it("adds Seedream 5 Pro edit input-image charges exactly", () => {
    const parsed = SeedreamProImageToImageRequestSchema.safeParse({
      model: "seedream/5-pro-image-to-image",
      input: {
        prompt: "edit this image",
        image_urls: [
          "https://example.com/one.png",
          "https://example.com/two.png",
          "https://example.com/three.png",
        ],
        quality: "basic",
      },
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    const result = kieEstimate(parsed.data);

    expect(result.usd).toBeCloseTo(0.04, 10);
    expect(result.breakdown).toEqual({
      units: 1,
      unit: "images",
      perUnitUsd: 0.035,
      extraUsd: 0.005,
    });
    expect(result.warnings).toEqual([]);
  });

  it("fails Seedream 5 Pro edit when the surcharge input list is unknown", () => {
    const result = kieEstimate({
      model: "seedream/5-pro-image-to-image",
      input: { prompt: "edit this image", quality: "basic" },
    });

    expect(result.usd).toBe(0);
    expect(result.breakdown).toEqual({});
    expect(result.warnings).toEqual([
      "kie 'seedream/5-pro-image-to-image': could not derive exact additional charge from payload",
    ]);
  });

  // The other side of that rule: docs.kie.ai publishes NO rendering_speed
  // default for these two, so an omitted field must fail rather than quote
  // the middle tier.
  it.each(["ideogram/v3-text-to-image", "ideogram/v3-remix"])(
    "fails %s when rendering_speed is omitted and upstream documents no default",
    (model) => {
      const result = kieEstimate({ model, input: { prompt: "x" } });

      expect(result.usd).toBe(0);
      expect(result.breakdown).toEqual({});
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toContain("missing required selector(s)");
      expect(result.warnings[0]).toContain("rendering_speed");
    }
  );

  // Plan-review finding 3: ideogram and qwen/image-edit declare `num_images`
  // as a STRING enum, and asNumber rejects strings — reading it through the
  // old imageCount would have priced three images as one.
  it("scales by the string-enum num_images", () => {
    const result = kieEstimate({
      model: "ideogram/character",
      input: {
        prompt: "x",
        reference_image_urls: ["https://example.com/x.jpg"],
        rendering_speed: "TURBO",
        num_images: "3",
      },
    });

    expect(result.usd).toBeCloseTo(0.18, 10);
    expect(result.breakdown).toEqual({
      units: 3,
      unit: "images",
      perUnitUsd: 0.06,
    });
  });

  it("keeps the wan `n` batch field working alongside num_images", () => {
    const result = kieEstimate({
      model: "wan/2-7-image",
      input: { prompt: "x", n: 4 },
    });

    expect(result.breakdown).toMatchObject({ units: 4, unit: "images" });
  });

  // The page bills topaz by output resolution, which upscale_factor cannot
  // express. No nonzero tier is exact, so the estimator fails closed.
  it("fails closed when topaz/image-upscale output resolution is unmappable", () => {
    const result = kieEstimate({
      model: "topaz/image-upscale",
      input: { image_url: "https://example.com/x.jpg", upscale_factor: "4" },
    });

    expect(result.usd).toBe(0);
    expect(result.breakdown).toEqual({});
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("OUTPUT resolution");
    expect(result.warnings[0]).toContain("fails closed");
    expect(PRICING.kie["topaz/image-upscale"]).toMatchObject({
      rates: { "": 0 },
    });
  });
});

// OQ-4: the Qwen Image family is area-billed. Units are ceil(megapixels per
// image) x image count, resolved from the `image_size` preset.
describe("kie qwen per-preset pricing", () => {
  // KIE bills Qwen Image text-to-image and image-edit a fixed credit amount
  // per input.image_size preset, charged at submission (1 credit = $0.005).
  // Every cell is the creditsConsumed of its own 2026-10-16 recording,
  // tests/recordings/kie_2079838932/qwen-<model>-<preset>_* (ac-dgvqms P1 to
  // P3, ac-ul6b3m T1 to T4 and E1 to E5).
  it.each([
    { model: "qwen/text-to-image", image_size: "square", credits: 1 },
    { model: "qwen/text-to-image", image_size: "square_hd", credits: 5 },
    { model: "qwen/text-to-image", image_size: "portrait_4_3", credits: 3 },
    { model: "qwen/text-to-image", image_size: "portrait_16_9", credits: 2 },
    { model: "qwen/text-to-image", image_size: "landscape_4_3", credits: 3 },
    { model: "qwen/text-to-image", image_size: "landscape_16_9", credits: 2 },
    { model: "qwen/image-edit", image_size: "square", credits: 2 },
    { model: "qwen/image-edit", image_size: "square_hd", credits: 7 },
    { model: "qwen/image-edit", image_size: "portrait_4_3", credits: 5 },
    { model: "qwen/image-edit", image_size: "portrait_16_9", credits: 4 },
    { model: "qwen/image-edit", image_size: "landscape_4_3", credits: 5 },
    { model: "qwen/image-edit", image_size: "landscape_16_9", credits: 4 },
  ])(
    "prices $model $image_size at its billed $credits credits",
    ({ model, image_size, credits }) => {
      const result = kieEstimate({
        model,
        input: {
          prompt: "x",
          image_url: "https://example.com/x.jpg",
          image_size,
        },
      });

      expect(result.usd).toBeCloseTo(credits * 0.005, 10);
      expect(result.breakdown).toEqual({
        units: 1,
        unit: "images",
        perUnitUsd: credits * 0.005,
      });
      expect(result.warnings).toEqual([]);
    }
  );

  it("dates both tables to the 2026-10-16 probes on their product pages", () => {
    for (const [model, url] of [
      ["qwen/text-to-image", "https://kie.ai/qwen-image"],
      ["qwen/image-edit", "https://kie.ai/qwen/image-edit"],
    ] as const) {
      expect(PRICING.kie[model].source).toEqual({ url, asOf: "2026-10-16" });
    }
  });

  // image-edit documents landscape_4_3 as its default.
  it("prices qwen/image-edit without image_size as landscape_4_3", () => {
    const result = kieEstimate({
      model: "qwen/image-edit",
      input: { prompt: "x", image_url: "https://example.com/x.jpg" },
    });

    expect(result.usd).toBeCloseTo(0.025, 10);
    expect(result.warnings).toEqual([]);
  });

  // Text-to-image documents no default since upstream dropped square_hd
  // ("Set this field explicitly", docs and live schema read 2026-10-16), so an
  // absent image_size quotes nothing.
  it("fails qwen/text-to-image without image_size, which has no documented default", () => {
    // The shipped SDK schema applies no default either, so the parsed payload
    // reaches the estimator without a preset to price.
    const parsed = QwenTextToImageRequestSchema.parse({
      model: "qwen/text-to-image",
      input: { prompt: "x" },
    });
    expect(parsed.input.image_size).toBeUndefined();
    expect(
      QwenTextToImageRequestSchema.parse({
        model: "qwen/text-to-image",
        input: { prompt: "x", image_size: "landscape_4_3" },
      }).input.image_size
    ).toBe("landscape_4_3");

    const result = kieEstimate(parsed);

    expect(result.usd).toBe(0);
    expect(result.breakdown).toEqual({});
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain(
      "missing required selector(s): image_size"
    );
  });

  // The image-edit README says to multiply per image; no probe billed more
  // than one, so this scaling is page-sourced.
  it("multiplies the image-edit cell by the string-enum num_images", () => {
    const result = kieEstimate({
      model: "qwen/image-edit",
      input: {
        prompt: "x",
        image_url: "https://example.com/x.jpg",
        image_size: "square_hd",
        num_images: "3",
      },
    });

    expect(result.usd).toBeCloseTo(0.105, 10);
    expect(result.breakdown).toEqual({
      units: 3,
      unit: "images",
      perUnitUsd: 0.035,
    });
  });

  it.each(["qwen/text-to-image", "qwen/image-edit"])(
    "warns for %s on an unrecognized image_size preset instead of guessing",
    (model) => {
      const result = kieEstimate({
        model,
        input: {
          prompt: "x",
          image_url: "https://example.com/x.jpg",
          image_size: "ultra_wide_9000",
        },
      });

      expect(result.usd).toBe(0);
      expect(result.breakdown).toEqual({});
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toContain("no rate for variant");
    }
  );

  // qwen/image-to-image bills 4 credits ($0.02) per image: the live feed row,
  // the page's pricingDesc and KIE's /models/{id}/price agree (read 2026-10-16,
  // ac-dgvqms), and every owned probe was charged 4.0 credits at submission
  // before failing upstream and being refunded. The schema has no size or
  // batch field, so one call is one image.
  it("prices qwen/image-to-image per image from the 2026-10-16 page read", () => {
    const entry = PRICING.kie["qwen/image-to-image"];
    expect(entry.kind).toBe("perUnit");
    if (entry.kind !== "perUnit") throw new Error("expected a perUnit entry");
    expect(entry.source).toEqual({
      url: "https://kie.ai/qwen-image",
      asOf: "2026-10-16",
    });

    const result = kieEstimate({
      model: "qwen/image-to-image",
      input: { prompt: "x", image_url: "https://example.com/x.jpg" },
    });
    expect(result.usd).toBeCloseTo(0.02, 10);
    expect(result.breakdown).toEqual({
      units: 1,
      unit: "images",
      perUnitUsd: 0.02,
    });
    expect(result.warnings).toEqual([]);
  });
});

describe("kie Qwen 3 image pricing (REQ-003)", () => {
  it.each([
    {
      model: "qwen3/text-to-image",
      input: { prompt: "a city" },
      usd: 0.024,
    },
    {
      model: "qwen3/image-to-image",
      input: {
        prompt: "a city",
        image_urls: ["https://example.com/a.png", "https://example.com/b.png"],
      },
      usd: 0.029,
    },
    {
      model: "qwen3/pro-text-to-image",
      input: { prompt: "a city", resolution: "1K" },
      usd: 0.032,
    },
    {
      model: "qwen3/pro-text-to-image",
      input: { prompt: "a city", resolution: "2K" },
      usd: 0.06,
    },
    {
      model: "qwen3/pro-image-to-image",
      input: {
        prompt: "a city",
        image_urls: ["https://example.com/a.png"],
        resolution: "1K",
      },
      usd: 0.0345,
    },
    {
      model: "qwen3/pro-image-to-image",
      input: {
        prompt: "a city",
        image_urls: ["https://example.com/a.png", "https://example.com/b.png"],
        resolution: "2K",
      },
      usd: 0.065,
    },
  ])("prices $model at $usd", ({ model, input, usd }) => {
    const result = kieEstimate({ model, input });

    expect(result.usd).toBeCloseTo(usd, 10);
    expect(result.warnings).toEqual([]);
  });

  it("charges every Qwen 3 input image and no invented free allowance", () => {
    const result = kieEstimate({
      model: "qwen3/image-to-image",
      input: {
        prompt: "a city",
        image_urls: ["https://example.com/a.png", "https://example.com/b.png"],
      },
    });

    expect(result.breakdown).toEqual({
      units: 1,
      unit: "images",
      perUnitUsd: 0.024,
      extraUsd: 0.005,
    });
  });

  it("fails closed when Pro text-to-image omits resolution", () => {
    const parsed = Qwen3ProTextToImageRequestSchema.safeParse({
      model: "qwen3/pro-text-to-image",
      input: { prompt: "a city" },
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    const result = kieEstimate(parsed.data);
    expect(result.usd).toBe(0);
    expect(result.warnings[0]).toContain(
      "missing required selector(s): resolution"
    );
  });

  it("uses Pro image-to-image's documented 1K resolution default", () => {
    const parsed = Qwen3ProImageToImageRequestSchema.safeParse({
      model: "qwen3/pro-image-to-image",
      input: {
        prompt: "a city",
        image_urls: ["https://example.com/a.png"],
      },
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.input.resolution).toBe("1K");
    const result = kieEstimate(parsed.data);
    expect(result.usd).toBeCloseTo(0.0345, 10);
    expect(result.warnings).toEqual([]);
  });
});

// One representative payload per per-VIDEO family added by the 2026-08-06
// pull. These bill per generation, so `duration` picks a rate rather than
// scaling one and the expected usd is the published cell itself.
const VIDEO_PER_VIDEO_RATES = [
  {
    model: "kling-2.6/text-to-video",
    input: { sound: false, aspect_ratio: "16:9", duration: "5" },
    usd: 0.315,
  },
  {
    model: "kling-2.6/text-to-video",
    input: { sound: true, aspect_ratio: "16:9", duration: "5" },
    usd: 0.63,
  },
  {
    model: "kling-2.6/text-to-video",
    input: { sound: false, aspect_ratio: "16:9", duration: "10" },
    usd: 0.63,
  },
  {
    model: "kling-2.6/text-to-video",
    input: { sound: true, aspect_ratio: "16:9", duration: "10" },
    usd: 1.26,
  },
  {
    model: "kling-2.6/image-to-video",
    input: {
      image_urls: ["https://example.com/x.jpg"],
      sound: true,
      duration: "10",
    },
    usd: 1.26,
  },
  {
    model: "kling/v2-5-turbo-text-to-video-pro",
    input: { duration: "10" },
    usd: 0.63,
  },
  {
    model: "kling/v2-5-turbo-image-to-video-pro",
    input: { image_url: "https://example.com/x.jpg", duration: "5" },
    usd: 0.315,
  },
  {
    model: "kling/v2-1-standard",
    input: { image_url: "https://example.com/x.jpg", duration: "10" },
    usd: 0.505,
  },
  {
    model: "kling/v2-1-pro",
    input: { image_url: "https://example.com/x.jpg", duration: "10" },
    usd: 0.88,
  },
  {
    model: "kling/v2-1-master-text-to-video",
    input: { duration: "10" },
    usd: 2.52,
  },
  {
    model: "kling/v2-1-master-image-to-video",
    input: { image_url: "https://example.com/x.jpg", duration: "5" },
    usd: 1.26,
  },
];

// Per-SECOND families added by the same pull. `seconds` is what the payload
// (or, for the no-duration-field models, the hint) declares; `perUnitUsd` is
// the published rate.
const VIDEO_PER_SECOND_RATES = [
  {
    label: "Vidu Q4 reference-to-video 540p",
    model: "vidu-q4/reference-to-video",
    input: { resolution: "540p", duration: 3 },
    seconds: 3,
    perUnitUsd: 0.036,
  },
  {
    label: "Vidu Q4 reference-to-video 720p",
    model: "vidu-q4/reference-to-video",
    input: { resolution: "720p", duration: 3 },
    seconds: 3,
    perUnitUsd: 0.076,
  },
  {
    label: "Vidu Q4 reference-to-video 1080p",
    model: "vidu-q4/reference-to-video",
    input: { resolution: "1080p", duration: 3 },
    seconds: 3,
    perUnitUsd: 0.096,
  },
  {
    label: "Vidu Q4 reference-to-video 2k",
    model: "vidu-q4/reference-to-video",
    input: { resolution: "2k", duration: 3 },
    seconds: 3,
    perUnitUsd: 0.152,
  },
  {
    label: "Vidu Q4 reference-to-video 4k",
    model: "vidu-q4/reference-to-video",
    input: { resolution: "4k", duration: 3 },
    seconds: 3,
    perUnitUsd: 0.312,
  },

  {
    label: "Vidu Q4 540p",
    model: "vidu-q4/image-to-video",
    input: { resolution: "540p", duration: 3 },
    seconds: 3,
    perUnitUsd: 0.036,
  },
  {
    label: "Vidu Q4 720p",
    model: "vidu-q4/image-to-video",
    input: { resolution: "720p", duration: 3 },
    seconds: 3,
    perUnitUsd: 0.076,
  },
  {
    label: "Vidu Q4 1080p",
    model: "vidu-q4/image-to-video",
    input: { resolution: "1080p", duration: 3 },
    seconds: 3,
    perUnitUsd: 0.096,
  },
  {
    label: "Vidu Q4 2k",
    model: "vidu-q4/image-to-video",
    input: { resolution: "2k", duration: 3 },
    seconds: 3,
    perUnitUsd: 0.152,
  },
  {
    label: "Vidu Q4 4k",
    model: "vidu-q4/image-to-video",
    input: { resolution: "4k", duration: 3 },
    seconds: 3,
    perUnitUsd: 0.312,
  },
];

describe("kie createTask video families (REQ-005)", () => {
  it.each(VIDEO_PER_VIDEO_RATES)(
    "prices $model $input at $usd per video",
    ({ model, input, usd }) => {
      const result = kieEstimate({ model, input: { prompt: "x", ...input } });

      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.source).toBe("per-unit-table");
      expect(result.breakdown).toEqual({
        units: 1,
        unit: "generations",
        perUnitUsd: usd,
      });
      expect(result.warnings).toEqual([]);
    }
  );

  it.each(VIDEO_PER_SECOND_RATES)(
    "prices $label at $perUnitUsd per second",
    ({ model, input, seconds, perUnitUsd }) => {
      const result = kieEstimate({ model, input: { prompt: "xxx", ...input } });

      expect(result.usd).toBeCloseTo(seconds * perUnitUsd, 10);
      expect(result.source).toBe("per-unit-table");
      expect(result.breakdown).toEqual({
        units: seconds,
        unit: "seconds",
        perUnitUsd,
      });
      expect(result.warnings).toEqual([]);
    }
  );

  // The per-video families ignore the duration channel that the per-second
  // ones live on: a 10s hint must not turn the 5s cell into ten of them.
  it("prices kling 2.1 per video regardless of costHints.durationSeconds", () => {
    const result = kieEstimate(
      {
        model: "kling/v2-1-pro",
        input: {
          prompt: "x",
          image_url: "https://example.com/x.jpg",
          duration: "5",
        },
      },
      { costHints: { durationSeconds: 10 } }
    );

    expect(result.usd).toBeCloseTo(0.44, 10);
    expect(result.breakdown).toEqual({
      units: 1,
      unit: "generations",
      perUnitUsd: 0.44,
    });
  });

  // Documented upstream defaults, applied only where the model's own schema
  // publishes one.
  it.each([
    {
      model: "kling/v2-1-standard",
      input: { image_url: "https://example.com/x.jpg" },
      note: "duration 5",
      usd: 0.2525,
    },
    {
      model: "kling/v2-1-pro",
      input: { image_url: "https://example.com/x.jpg" },
      note: "duration 5",
      usd: 0.44,
    },
    {
      model: "kling/v2-1-master-text-to-video",
      input: {},
      note: "duration 5",
      usd: 1.26,
    },
    {
      model: "kling/v2-5-turbo-text-to-video-pro",
      input: {},
      note: "duration 5",
      usd: 0.315,
    },
  ])(
    "falls back to the documented $note default for $model",
    ({ model, input, usd }) => {
      const result = kieEstimate({ model, input: { prompt: "x", ...input } });

      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.warnings).toEqual([]);
    }
  );

  it("fails closed on retired seedance-1.5-pro instead of quoting its old rate", () => {
    const result = kieEstimate({
      model: "bytedance/seedance-1.5-pro",
      input: { prompt: "xxx", aspect_ratio: "16:9", duration: 6 },
    });

    expect(result.usd).toBe(0);
    expect(result.warnings.join()).toContain("bytedance/seedance-1.5-pro");
  });

  // The no-duration-field models still take their tier from the payload; the
  // hint only supplies the length. Both defaults are the schema's own.
  it.each([
    {
      model: "topaz/video-upscale",
      input: { video_url: "https://example.com/in.mp4" },
      note: 'upscale_factor "2"',
      perUnitUsd: 0.04,
    },
    {
      model: "infinitalk/from-audio",
      input: {
        image_url: "https://example.com/a.png",
        audio_url: "https://example.com/a.mp3",
        prompt: "x",
      },
      note: 'resolution "480p"',
      perUnitUsd: 0.015,
    },
  ])(
    "falls back to the documented $note default for $model",
    ({ model, input, perUnitUsd }) => {
      const result = kieEstimate(
        { model, input },
        { costHints: { durationSeconds: 10 } }
      );

      expect(result.usd).toBeCloseTo(10 * perUnitUsd, 10);
      expect(result.warnings).toEqual([]);
    }
  );

  // The other side of that rule: kling 2.6 requires `duration` and documents
  // no default, so an omitted one must fail rather than quote the 5s tier.
  it.each(["kling-2.6/text-to-video", "kling-2.6/image-to-video"])(
    "fails %s when duration is omitted and upstream documents no default",
    (model) => {
      const result = kieEstimate({
        model,
        input: { prompt: "x", sound: false },
      });

      expect(result.usd).toBe(0);
      expect(result.breakdown).toEqual({});
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toContain("missing required selector(s)");
      expect(result.warnings[0]).toContain("duration");
    }
  );
});

// WP5.5: kie publishes these per 1000 characters; the table stores the
// per-character rate, so units are the raw character count.
describe("kie ElevenLabs TTS per-character pricing (REQ-005)", () => {
  it.each([
    {
      model: "elevenlabs/text-to-speech-multilingual-v2",
      perUnitUsd: 0.00006,
    },
    { model: "elevenlabs/text-to-speech-turbo-2-5", perUnitUsd: 0.00003 },
  ])("bills $model by input.text length", ({ model, perUnitUsd }) => {
    const text = "a".repeat(1000);
    const result = kieEstimate({ model, input: { text, voice: "Rachel" } });

    expect(result.usd).toBeCloseTo(1000 * perUnitUsd, 10);
    expect(result.source).toBe("per-unit-table");
    expect(result.breakdown).toEqual({
      units: 1000,
      unit: "characters",
      perUnitUsd,
    });
    expect(result.warnings).toEqual([]);
  });

  // The published rate is per 1000 characters; a partial thousand bills
  // pro rata, so the per-character rate must not round up to a block.
  it("bills a partial thousand characters pro rata", () => {
    const result = kieEstimate({
      model: "elevenlabs/text-to-speech-multilingual-v2",
      input: { text: "hello world", voice: "Rachel" },
    });

    expect(result.breakdown.units).toBe(11);
    expect(result.usd).toBeCloseTo(11 * 0.00006, 10);
  });

  it("sums every dialogue turn for text-to-dialogue-v3", () => {
    const result = kieEstimate({
      model: "elevenlabs/text-to-dialogue-v3",
      input: {
        dialogue: [
          { text: "a".repeat(400), voice: "Rachel" },
          { text: "b".repeat(600), voice: "Adam" },
        ],
      },
    });

    expect(result.usd).toBeCloseTo(1000 * 0.00007, 10);
    expect(result.breakdown).toEqual({
      units: 1000,
      unit: "characters",
      perUnitUsd: 0.00007,
    });
    expect(result.warnings).toEqual([]);
  });

  // A turn with no usable text means the request cannot be sized; failing is
  // the fail-safe, since summing the rest would under-bill it.
  it.each([
    { label: "a malformed turn", dialogue: [{ voice: "Rachel" }] },
    { label: "an empty array", dialogue: [] },
  ])("fails text-to-dialogue-v3 on $label", ({ dialogue }) => {
    const result = kieEstimate({
      model: "elevenlabs/text-to-dialogue-v3",
      input: { dialogue },
    });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("could not derive units");
  });

  // Eleven v4: 11.2 credits ($0.056) per 1,000 characters, billed by actual
  // count. Units follow KIE's own choice of form: the dialogue when it is sent
  // (KIE then ignores text), else the single text.
  it("bills Eleven v4 single-speaker text at $0.056 per 1,000 characters", () => {
    const result = kieEstimate({
      model: "elevenlabs/text-to-speech-v4",
      input: { text: "Hello.", voice: "TX3LPaxmHKxFdv7VOQHJ" },
    });

    expect(result.source).toBe("per-unit-table");
    expect(result.breakdown).toEqual({
      units: 6,
      unit: "characters",
      perUnitUsd: 0.000056,
    });
    expect(result.usd).toBeCloseTo(6 * 0.000056, 12);
    expect(result.warnings).toEqual([]);
  });

  it("bills Eleven v4 dialogue on every segment and ignores text", () => {
    const result = kieEstimate({
      model: "elevenlabs/text-to-speech-v4",
      input: {
        text: "c".repeat(5000),
        dialogue: [
          { text: "a".repeat(400), voice: "Liam" },
          { text: "b".repeat(600), voice: "Jessica" },
        ],
      },
    });

    expect(result.breakdown.units).toBe(1000);
    expect(result.usd).toBeCloseTo(0.056, 10);
    expect(result.warnings).toEqual([]);
  });

  it("fails Eleven v4 on a dialogue it cannot size", () => {
    const result = kieEstimate({
      model: "elevenlabs/text-to-speech-v4",
      input: { text: "Hello.", dialogue: [{ voice: "Liam" }] },
    });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("could not derive units");
  });

  // Eleven v4 Turbo: 5.6 credits ($0.028) per 1,000 characters, billed by
  // actual count. Units follow KIE's own choice of form: the dialogue when it
  // is sent (KIE then ignores text), else the single text.
  it("bills Eleven v4 Turbo single-speaker text at $0.028 per 1,000 characters", () => {
    const result = kieEstimate({
      model: "elevenlabs/text-to-speech-v4-turbo",
      input: { text: "Hello.", voice: "TX3LPaxmHKxFdv7VOQHJ" },
    });

    expect(result.source).toBe("per-unit-table");
    expect(result.breakdown).toEqual({
      units: 6,
      unit: "characters",
      perUnitUsd: 0.000028,
    });
    expect(result.usd).toBeCloseTo(6 * 0.000028, 12);
    expect(result.warnings).toEqual([]);
  });

  it("bills Eleven v4 Turbo dialogue on every segment and ignores text", () => {
    const result = kieEstimate({
      model: "elevenlabs/text-to-speech-v4-turbo",
      input: {
        text: "c".repeat(5000),
        dialogue: [
          { text: "a".repeat(400), voice: "Liam" },
          { text: "b".repeat(600), voice: "Jessica" },
        ],
      },
    });

    expect(result.breakdown.units).toBe(1000);
    expect(result.usd).toBeCloseTo(0.028, 10);
    expect(result.warnings).toEqual([]);
  });

  it("fails Eleven v4 Turbo on a dialogue it cannot size", () => {
    const result = kieEstimate({
      model: "elevenlabs/text-to-speech-v4-turbo",
      input: { text: "Hello.", dialogue: [{ voice: "Liam" }] },
    });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("could not derive units");
  });

  // Cross-route parity: the same two models are priced by the elevenlabs
  // provider itself. kie resells at its own rate, but both tables must agree
  // on the unit, or a caller comparing routes compares different things.
  it.each([
    {
      kieModel: "elevenlabs/text-to-speech-multilingual-v2",
      directModel: "eleven_multilingual_v2",
    },
    {
      kieModel: "elevenlabs/text-to-speech-turbo-2-5",
      directModel: "eleven_turbo_v2_5",
    },
    {
      kieModel: "elevenlabs/text-to-speech-v4",
      directModel: "eleven_v4",
    },
    {
      kieModel: "elevenlabs/text-to-speech-v4-turbo",
      directModel: "eleven_v4_turbo",
    },
  ])(
    "prices $kieModel in the same unit as elevenlabs' own entry",
    ({ kieModel, directModel }) => {
      const kieEntry = PRICING.kie[kieModel];
      const directEntry = PRICING.elevenlabs[directModel];

      expect(kieEntry.kind).toBe("perUnit");
      expect(directEntry.kind).toBe("perUnit");
      if (kieEntry.kind !== "perUnit" || directEntry.kind !== "perUnit") return;
      expect(kieEntry.unit).toBe(directEntry.unit);
    }
  );
});

describe("kie 2026-08-06 pricing pull provenance", () => {
  it("stamps every entry added or refreshed by this pull", () => {
    const refreshedOnAugustEleven = new Set([
      "suno/vocal-removal-generate",
      "elevenlabs/text-to-dialogue-v3",
      "seedream/5-pro-image-to-image",
      "seedream/5-pro-layer-decomposition",
    ]);
    for (const model of [
      "veo3_lite",
      "veo/extend",
      "veo/get-1080p-video",
      "veo/get-4k-video",
      "runway/generate",
      "runway/extend",
      "gpt4o-image/generate",
      "flux-kontext-pro",
      "flux-kontext-max",
      "suno/timestamped-lyrics",
      "suno/cover-generate",
      "suno/persona-generate",
      "suno/midi-generate",
      "suno/vocal-removal-generate",
      "seedream/5-pro-text-to-image",
      "seedream/5-pro-image-to-image",
      "seedream/5-pro-layer-decomposition",
      "seedream/4.5-text-to-image",
      "seedream/4.5-edit",
      "nano-banana-2-lite",
      "gpt-image/1.5-text-to-image",
      "gpt-image/1.5-image-to-image",
      "google/imagen4",
      "google/imagen4-fast",
      "google/imagen4-ultra",
      "google/nano-banana",
      "google/nano-banana-edit",
      "z-image",
      "flux-2/flex-text-to-image",
      "flux-2/flex-image-to-image",
      "flux-2/pro-text-to-image",
      "flux-2/pro-image-to-image",
      "ideogram/v3-text-to-image",
      "ideogram/v3-edit",
      "ideogram/v3-remix",
      "ideogram/character",
      "ideogram/character-edit",
      "ideogram/character-remix",
      "recraft/crisp-upscale",
      "recraft/remove-background",
      "topaz/image-upscale",
      "topaz/video-upscale",
      "infinitalk/from-audio",
      "elevenlabs/text-to-speech-multilingual-v2",
      "elevenlabs/text-to-speech-turbo-2-5",
      "elevenlabs/text-to-dialogue-v3",
      "hailuo/02-text-to-video-pro",
      "hailuo/02-image-to-video-pro",
      "hailuo/02-text-to-video-standard",
      "hailuo/02-image-to-video-standard",
      "hailuo/2-3-image-to-video-standard",
      "hailuo/2-3-image-to-video-pro",
      "happyhorse/text-to-video",
      "happyhorse/image-to-video",
      "happyhorse/reference-to-video",
      "happyhorse/video-edit",
      "happyhorse-1-1/text-to-video",
      "happyhorse-1-1/image-to-video",
      "happyhorse-1-1/reference-to-video",
      "wan/2-7-text-to-video",
      "wan/2-7-image-to-video",
      "wan/2-7-r2v",
      "wan/2-7-videoedit",
      "grok-imagine/text-to-video",
      "grok-imagine/image-to-video",
      "grok-imagine/extend",
      "bytedance/seedance-2",
    ]) {
      const entry = PRICING.kie[model];
      expect(entry, model).toBeDefined();
      expect(entry.source.url, `${model} url`).toMatch(
        /^https:\/\/(docs\.)?kie\.ai\//
      );
      expect(entry.source.asOf, `${model} asOf`).toBe(
        refreshedOnAugustEleven.has(model) ? "2026-08-11" : "2026-08-06"
      );
    }
  });
});

// REQ-002 / REQ-003 (AC-2). Hailuo 02 and 2.3 bill per video: `duration` picks
// a rate row, it never multiplies one, and only cells kie publishes have a
// rate at all.
describe("kie Hailuo 02 / 2.3 per-video pricing (REQ-002/003)", () => {
  it.each([
    {
      label: "02 t2v pro (single published cell)",
      model: "hailuo/02-text-to-video-pro",
      input: {},
      usd: 0.285,
    },
    {
      label: "02 i2v pro (single published cell)",
      model: "hailuo/02-image-to-video-pro",
      input: { image_url: "https://example.com/x.jpg" },
      usd: 0.285,
    },
    {
      label: "02 t2v standard 6s",
      model: "hailuo/02-text-to-video-standard",
      input: { duration: "6" },
      usd: 0.15,
    },
    {
      label: "02 t2v standard 10s",
      model: "hailuo/02-text-to-video-standard",
      input: { duration: "10" },
      usd: 0.25,
    },
    {
      label: "02 i2v standard 6s 512P",
      model: "hailuo/02-image-to-video-standard",
      input: {
        image_url: "https://example.com/x.jpg",
        duration: "6",
        resolution: "512P",
      },
      usd: 0.06,
    },
    {
      label: "02 i2v standard 10s 512P",
      model: "hailuo/02-image-to-video-standard",
      input: {
        image_url: "https://example.com/x.jpg",
        duration: "10",
        resolution: "512P",
      },
      usd: 0.1,
    },
    {
      label: "02 i2v standard 6s 768P",
      model: "hailuo/02-image-to-video-standard",
      input: {
        image_url: "https://example.com/x.jpg",
        duration: "6",
        resolution: "768P",
      },
      usd: 0.15,
    },
    {
      label: "02 i2v standard 10s 768P",
      model: "hailuo/02-image-to-video-standard",
      input: {
        image_url: "https://example.com/x.jpg",
        duration: "10",
        resolution: "768P",
      },
      usd: 0.25,
    },
    {
      label: "2.3 i2v standard 6s 768P",
      model: "hailuo/2-3-image-to-video-standard",
      input: {
        image_url: "https://example.com/x.jpg",
        duration: "6",
        resolution: "768P",
      },
      usd: 0.15,
    },
    {
      label: "2.3 i2v standard 10s 768P",
      model: "hailuo/2-3-image-to-video-standard",
      input: {
        image_url: "https://example.com/x.jpg",
        duration: "10",
        resolution: "768P",
      },
      usd: 0.25,
    },
    {
      label: "2.3 i2v standard 6s 1080P",
      model: "hailuo/2-3-image-to-video-standard",
      input: {
        image_url: "https://example.com/x.jpg",
        duration: "6",
        resolution: "1080P",
      },
      usd: 0.25,
    },
    {
      label: "2.3 i2v pro 6s 768P",
      model: "hailuo/2-3-image-to-video-pro",
      input: {
        image_url: "https://example.com/x.jpg",
        duration: "6",
        resolution: "768P",
      },
      usd: 0.225,
    },
    {
      label: "2.3 i2v pro 10s 768P",
      model: "hailuo/2-3-image-to-video-pro",
      input: {
        image_url: "https://example.com/x.jpg",
        duration: "10",
        resolution: "768P",
      },
      usd: 0.45,
    },
    {
      label: "2.3 i2v pro 6s 1080P",
      model: "hailuo/2-3-image-to-video-pro",
      input: {
        image_url: "https://example.com/x.jpg",
        duration: "6",
        resolution: "1080P",
      },
      usd: 0.4,
    },
  ])("prices hailuo $label at $usd per video", ({ model, input, usd }) => {
    const result = kieEstimate({ model, input: { prompt: "x", ...input } });

    expect(result.usd).toBeCloseTo(usd, 10);
    expect(result.source).toBe("per-unit-table");
    expect(result.breakdown).toEqual({
      units: 1,
      unit: "generations",
      perUnitUsd: usd,
    });
    expect(result.warnings).toEqual([]);
  });

  // Documented schema defaults, applied only where the model publishes one.
  // Note the 02 image-to-video default duration is "10", not "6".
  it.each([
    {
      model: "hailuo/02-text-to-video-standard",
      note: 'duration "6"',
      input: {},
      usd: 0.15,
    },
    {
      model: "hailuo/02-image-to-video-standard",
      note: 'duration "10" x resolution "768P"',
      input: { image_url: "https://example.com/x.jpg" },
      usd: 0.25,
    },
    {
      model: "hailuo/2-3-image-to-video-pro",
      note: 'duration "6" x resolution "768P"',
      input: { image_url: "https://example.com/x.jpg" },
      usd: 0.225,
    },
    {
      model: "hailuo/2-3-image-to-video-standard",
      note: 'duration "6" x resolution "768P"',
      input: { image_url: "https://example.com/x.jpg" },
      usd: 0.15,
    },
  ])(
    "prices $model off its documented default ($note)",
    ({ model, input, usd }) => {
      const result = kieEstimate({ model, input: { prompt: "x", ...input } });

      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.warnings).toEqual([]);
    }
  );

  // AC-2's other half: kie publishes no 10s row at 1080P (upstream documents
  // it as unsupported), so the estimate must fail rather than invent a cell.
  it.each([
    "hailuo/2-3-image-to-video-pro",
    "hailuo/2-3-image-to-video-standard",
  ])("does not price %s at the unpublished 10s/1080P combination", (model) => {
    const result = kieEstimate({
      model,
      input: {
        prompt: "x",
        image_url: "https://example.com/x.jpg",
        duration: "10",
        resolution: "1080P",
      },
    });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("no rate for variant '10|1080P'");
  });

  // Per-video means per video: a duration hint selects nothing and scales
  // nothing, the same pin the veo and Kling per-video families carry.
  it("ignores costHints.durationSeconds for a per-video hailuo cell", () => {
    const result = kieEstimate(
      {
        model: "hailuo/2-3-image-to-video-pro",
        input: {
          prompt: "x",
          image_url: "https://example.com/x.jpg",
          duration: "6",
          resolution: "768P",
        },
      },
      { costHints: { durationSeconds: 10 } }
    );

    expect(result.usd).toBeCloseTo(0.225, 10);
    expect(result.breakdown.units).toBe(1);
  });
});

// REQ-004 (AC-3). Every family the 2026-08-06 pull moved, including the two
// that changed SHAPE and not just price.
describe("kie stale-family refresh (REQ-004)", () => {
  // wan 2.7 went from a flat $0.10/s to resolution tiers. The requirements'
  // worked example: 5s at 720p is $0.40 where the old table said $0.50.
  it.each([
    "wan/2-7-text-to-video",
    "wan/2-7-image-to-video",
    "wan/2-7-r2v",
    "wan/2-7-videoedit",
  ])("prices %s by resolution instead of one flat rate", (model) => {
    const at720 = kieEstimate({
      model,
      input: { prompt: "x", duration: 5, resolution: "720p" },
    });
    const at1080 = kieEstimate({
      model,
      input: { prompt: "x", duration: 5, resolution: "1080p" },
    });

    expect(at720.usd).toBeCloseTo(0.4, 10); // 5 * 0.08, was 5 * 0.10
    expect(at720.breakdown.perUnitUsd).toBe(0.08);
    expect(at1080.usd).toBeCloseTo(0.6, 10); // 5 * 0.12
    expect(at1080.breakdown.perUnitUsd).toBe(0.12);
  });

  it("prices wan 2.7 off its documented 1080p default", () => {
    const result = kieEstimate({
      model: "wan/2-7-text-to-video",
      input: { prompt: "x", duration: 5 },
    });

    expect(result.usd).toBeCloseTo(0.6, 10);
    expect(result.warnings).toEqual([]);
  });

  // gemini-omni and gemini-omni-flash-1-1 bill per second of output by
  // resolution since KIE's 2026-12-09 reprice (9 / 10 / 22 credits per
  // second at 720p / 1080p / 4k, and 4 at 360p on Flash 1.1). Text and image
  // requests bill the selected duration.
  it.each([
    { resolution: "720p", duration: 4, usd: 0.18 },
    { resolution: "720p", duration: 6, usd: 0.27 },
    { resolution: "720p", duration: 8, usd: 0.36 },
    { resolution: "720p", duration: 10, usd: 0.45 },
    { resolution: "1080p", duration: 4, usd: 0.2 },
    { resolution: "1080p", duration: 10, usd: 0.5 },
    { resolution: "4k", duration: 4, usd: 0.44 },
    { resolution: "4k", duration: 6, usd: 0.66 },
    { resolution: "4k", duration: 8, usd: 0.88 },
    { resolution: "4k", duration: 10, usd: 1.1 },
  ])(
    "prices gemini-omni t2v $duration s at $resolution as $usd",
    ({ resolution, duration, usd }) => {
      const result = kieEstimate({
        model: "gemini-omni-video",
        input: { prompt: "x", duration: String(duration), resolution },
      });

      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.breakdown.units).toBe(duration);
      expect(result.breakdown.unit).toBe("seconds");
    }
  );

  // gemini-omni v2v: upstream ignores `duration` once a clip is supplied and
  // bills the input video's length, which the caller declares as
  // costHints.durationSeconds; `duration` no longer moves the price at all.
  it.each([
    { resolution: "720p", perSecond: 0.045 },
    { resolution: "1080p", perSecond: 0.05 },
    { resolution: "4k", perSecond: 0.11 },
  ])(
    "prices gemini-omni v2v at $resolution by the input video's declared length",
    ({ resolution, perSecond }) => {
      for (const duration of ["4", "6", "8", "10"]) {
        const result = kieEstimate(
          {
            model: "gemini-omni-video",
            input: {
              prompt: "x",
              duration,
              resolution,
              video_list: [
                { url: "https://example.com/in.mp4", start: 0, ends: 5 },
              ],
            },
          },
          { costHints: { durationSeconds: 5 } }
        );

        expect(result.usd, `${resolution} @ ${duration}s`).toBeCloseTo(
          5 * perSecond,
          10
        );
        expect(result.breakdown).toEqual({
          units: 5,
          unit: "seconds",
          perUnitUsd: perSecond,
        });
      }
    }
  );

  it("prices gemini-omni v2v off the documented 720p default", () => {
    const result = kieEstimate(
      {
        model: "gemini-omni-video",
        input: {
          prompt: "x",
          duration: "8",
          video_list: [
            { url: "https://example.com/in.mp4", start: 0, ends: 5 },
          ],
        },
      },
      { costHints: { durationSeconds: 5 } }
    );

    expect(result.usd).toBeCloseTo(0.225, 10);
    expect(result.warnings).toEqual([]);
  });

  it.each(["gemini-omni-video", "google/gemini-omni-flash-1-1"])(
    "fails %s v2v closed without the input video's length",
    (model) => {
      const result = kieEstimate({
        model,
        input: {
          prompt: "x",
          duration: "8",
          video_list: [
            { url: "https://example.com/in.mp4", start: 0, ends: 5 },
          ],
        },
      });

      expect(result.usd).toBe(0);
      expect(result.warnings).toEqual([
        `kie '${model}': video edit ignores duration and bills the input video's length; declare it as costHints.durationSeconds`,
      ]);
    }
  );

  // GPT Image 2.5 (flare / sunburst): per image by input.resolution,
  // default 1K, observed 2026-09-11 (plans/ac-1m1js4 REQ-009: the probe
  // rendered at the explicit-1K control's size and billed the same 6
  // credits).
  it.each([
    "gpt-image-2-5-flare-text-to-image",
    "gpt-image-2-5-flare-image-to-image",
    "gpt-image-2-5-sunburst-text-to-image",
    "gpt-image-2-5-sunburst-image-to-image",
  ])("prices %s at $0.03/$0.05/$0.08 by resolution", (model) => {
    for (const [resolution, usd] of [
      ["1K", 0.03],
      ["2K", 0.05],
      ["4K", 0.08],
    ] as const) {
      const result = kieEstimate({ model, input: { prompt: "x", resolution } });

      expect(result.usd, `${model} @ ${resolution}`).toBeCloseTo(usd, 10);
      expect(result.breakdown.units).toBe(1);
      expect(result.breakdown.unit).toBe("images");
      expect(result.warnings).toEqual([]);
    }
  });

  it.each([
    "gpt-image-2-5-flare-text-to-image",
    "gpt-image-2-5-flare-image-to-image",
    "gpt-image-2-5-sunburst-text-to-image",
    "gpt-image-2-5-sunburst-image-to-image",
  ])(
    "prices %s at $0.03 when resolution is omitted (observed 1K default)",
    (model) => {
      const result = kieEstimate({ model, input: { prompt: "x" } });

      expect(result.usd).toBeCloseTo(0.03, 10);
      expect(result.breakdown.units).toBe(1);
      expect(result.warnings).toEqual([]);
    }
  );

  // google/gemini-omni-flash-1-1: gemini-omni-video's per-second rates plus
  // a 360p column (4 credits per second).
  it.each([
    { resolution: "360p", duration: 4, usd: 0.08 },
    { resolution: "360p", duration: 6, usd: 0.12 },
    { resolution: "360p", duration: 8, usd: 0.16 },
    { resolution: "360p", duration: 10, usd: 0.2 },
    { resolution: "720p", duration: 4, usd: 0.18 },
    { resolution: "720p", duration: 10, usd: 0.45 },
    { resolution: "1080p", duration: 4, usd: 0.2 },
    { resolution: "1080p", duration: 10, usd: 0.5 },
    { resolution: "4k", duration: 4, usd: 0.44 },
    { resolution: "4k", duration: 6, usd: 0.66 },
    { resolution: "4k", duration: 8, usd: 0.88 },
    { resolution: "4k", duration: 10, usd: 1.1 },
  ])(
    "prices google/gemini-omni-flash-1-1 t2v $duration s at $resolution as $usd",
    ({ resolution, duration, usd }) => {
      const result = kieEstimate({
        model: "google/gemini-omni-flash-1-1",
        input: { prompt: "x", duration: String(duration), resolution },
      });

      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.breakdown.units).toBe(duration);
      expect(result.breakdown.unit).toBe("seconds");
    }
  );

  it.each([
    { resolution: "360p", perSecond: 0.02 },
    { resolution: "720p", perSecond: 0.045 },
    { resolution: "1080p", perSecond: 0.05 },
    { resolution: "4k", perSecond: 0.11 },
  ])(
    "prices google/gemini-omni-flash-1-1 v2v at $resolution by the input video's declared length",
    ({ resolution, perSecond }) => {
      const result = kieEstimate(
        {
          model: "google/gemini-omni-flash-1-1",
          input: {
            prompt: "x",
            duration: "8",
            resolution,
            video_list: [
              { url: "https://example.com/in.mp4", start: 0, ends: 5 },
            ],
          },
        },
        { costHints: { durationSeconds: 5 } }
      );

      expect(result.usd).toBeCloseTo(5 * perSecond, 10);
      expect(result.breakdown).toEqual({
        units: 5,
        unit: "seconds",
        perUnitUsd: perSecond,
      });
    }
  );

  it("prices google/gemini-omni-flash-1-1 off its documented 720p default", () => {
    const result = kieEstimate({
      model: "google/gemini-omni-flash-1-1",
      input: { prompt: "x", duration: "4" },
    });

    expect(result.usd).toBeCloseTo(0.18, 10);
    expect(result.warnings).toEqual([]);
  });

  it.each([
    ["gemini-omni-video", "https://kie.ai/gemini-omni"],
    ["google/gemini-omni-flash-1-1", "https://kie.ai/gemini-omni-1-1-flash"],
  ])("stamps %s with the 2026-12-09 per-second reprice", (model, url) => {
    const entry = PRICING.kie[model];
    expect(entry.source).toEqual({ url, asOf: "2026-12-09" });
  });

  // W1 evidence stamp: the five new pricing keys were all pulled fresh on
  // 2026-09-11 against kie.ai pages. google/gemini-omni-flash-1-1, the fifth,
  // has carried the 2026-12-09 per-second reprice since (stamped above).
  it.each([
    "gpt-image-2-5-flare-text-to-image",
    "gpt-image-2-5-flare-image-to-image",
    "gpt-image-2-5-sunburst-text-to-image",
    "gpt-image-2-5-sunburst-image-to-image",
  ])("stamps %s with the 2026-09-11 kie.ai evidence pull", (model) => {
    const entry = PRICING.kie[model];
    expect(entry.source.asOf, model).toBe("2026-09-11");
    expect(entry.source.url, model).toMatch(/^https:\/\/kie\.ai\//);
  });

  // AC-4 paper trail: the two OTP pay-gated Gemini Omni routes that are NOT
  // the video generator publish no rate in the 2026-08-06 pull (0 of 404
  // rows), so they are intentionally unpriced rather than silently skipped.
  // No published rate for this operation — no entry,
  // fail-safe `prohibitive`, and an estimate that fails loudly instead of
  // quoting a guessed rate. Delete this pin only when a page row appears.
  it.each(["api.v1.omni.audio.create", "api.v1.omni.character.create"])(
    "leaves %s pay-gated but unpriced — no published page row",
    (dotPath) => {
      expect(lookupPaidEndpoint("kie", "POST", dotPath)).toBeDefined();
      expect(PRICING.kie[dotPath]).toBeUndefined();

      const result = kieEstimate({ prompt: "x" }, { endpoint: dotPath });

      expect(result.usd).toBe(0);
      expect(result.warnings[0]).toContain("not found in pricing table");
    }
  );

  // Gemini TTS is the one KIE family billed purely per token (ac-6lg2s0).
  // Both ids carry the same published rates, taken verbatim from the
  // 2026-08-22 catalog pull: $0.70 per million input tokens and $14 per
  // million audio-output tokens.
  //
  //   tests/fixtures/kie-pricing-evidence/
  //     kie-pricing-snapshot-2026-08-22T08-03-40-316Z.json
  //   "Gemini 2.5 Pro TTS, Text to Speech, Audio Output"   usdPrice "14"
  //   "Gemini 2.5 Pro TTS, Text to Speech, Input"          usdPrice "0.7"
  //   "Gemini 3.1 Flash TTS, Text to Speech, Audio Output" usdPrice "14"
  //   "Gemini 3.1 Flash TTS, Text to Speech, input"        usdPrice "0.7"
  //   creditUnit "per million tokens" on all four.
  const GEMINI_TTS_IDS = [
    "google/gemini-2-5-pro-tts",
    "google/gemini-3-1-flash-tts",
  ] as const;

  it.each(GEMINI_TTS_IDS)("prices %s from declared token counts", (model) => {
    const entry = PRICING.kie[model];
    expect(entry, model).toBeDefined();
    expect(entry.kind).toBe("tokens");
    if (entry.kind !== "tokens") throw new Error("expected a token entry");
    expect(entry.rate.input).toBe(0.7);
    expect(entry.rate.output).toBe(14);
    expect(entry.source.asOf).toBe("2026-08-22");

    // One million of each is exactly one input rate plus one output rate.
    const round = kieEstimate(
      { model, input: { text: "hello" } },
      {
        endpoint: model,
        costHints: { inputTokens: 1_000_000, outputTokens: 1_000_000 },
      }
    );
    expect(round.usd).toBeCloseTo(14.7, 10);
    expect(round.source).toBe("declared-tokens+table");
    expect(round.warnings).toEqual([]);
    expect(round.breakdown?.unit).toBe("tokens");
    expect(round.breakdown?.inputUsdPerMillion).toBe(0.7);
    expect(round.breakdown?.outputUsdPerMillion).toBe(14);
    expect(round.rateAsOf).toBe("2026-08-22");

    // A realistic short clip: 120 input tokens, 4,000 audio-output tokens.
    const clip = kieEstimate(
      { model, input: { text: "hello" } },
      {
        endpoint: model,
        costHints: { inputTokens: 120, outputTokens: 4_000 },
      }
    );
    expect(clip.usd).toBeCloseTo((120 * 0.7 + 4_000 * 14) / 1_000_000, 12);
  });

  // The whole point of the contract: absent counts must fail closed. Output is
  // twenty times the input rate, so treating a missing output count as zero
  // would under-quote by that factor.
  it.each(GEMINI_TTS_IDS)(
    "fails closed on %s without token counts",
    (model) => {
      for (const costHints of [
        undefined,
        {},
        { inputTokens: 100 },
        { outputTokens: 4_000 },
      ]) {
        const result = kieEstimate(
          { model, input: { text: "hello" } },
          { endpoint: model, ...(costHints ? { costHints } : {}) }
        );
        expect(result.usd, `${model} ${JSON.stringify(costHints)}`).toBe(0);
        expect(result.source).toBe("declared-tokens+table");
        expect(result.warnings.join(" ")).toContain("billed per token");
        expect(result.warnings.join(" ")).toContain("Characters are not");
      }
    }
  );

  it.each([
    ["NaN", Number.NaN],
    ["negative", -1],
    ["fractional", 1.5],
    ["non-number", "100" as unknown as number],
  ])(
    "fails closed on a %s declared input token count",
    (_label, inputTokens) => {
      const model = "google/gemini-2-5-pro-tts";
      const result = kieEstimate(
        { model, input: { text: "hello" } },
        {
          endpoint: model,
          costHints: { inputTokens, outputTokens: 1_000 },
        }
      );
      expect(result.usd).toBe(0);
      expect(result.breakdown.inputUsdPerMillion).toBeUndefined();
      expect(result.breakdown.outputUsdPerMillion).toBeUndefined();
      expect(result.warnings.join(" ")).toContain(
        "costHints.inputTokens must be a non-negative integer"
      );
      expect(classifyEstimate(result)).toBe("prohibitive");
    }
  );

  it("fails closed on a negative declared output token count", () => {
    const model = "google/gemini-3-1-flash-tts";
    const result = kieEstimate(
      { model },
      {
        endpoint: model,
        costHints: { inputTokens: 120, outputTokens: -1 },
      }
    );
    expect(result.usd).toBe(0);
    expect(result.breakdown.outputUsdPerMillion).toBeUndefined();
    expect(result.warnings.join(" ")).toContain(
      "costHints.outputTokens must be a non-negative integer"
    );
    expect(classifyEstimate(result)).toBe("prohibitive");
  });

  it("prices a zero declared token count at the published rates", () => {
    const model = "google/gemini-2-5-pro-tts";
    const result = kieEstimate(
      { model },
      { endpoint: model, costHints: { inputTokens: 0, outputTokens: 0 } }
    );
    expect(result.usd).toBe(0);
    expect(result.warnings).toEqual([]);
    expect(result.source).toBe("declared-tokens+table");
    expect(result.breakdown.inputTokens).toBe(0);
    expect(result.breakdown.outputTokens).toBe(0);
    expect(result.breakdown.inputUsdPerMillion).toBe(0.7);
    expect(result.breakdown.outputUsdPerMillion).toBe(14);
  });

  it("names only the missing half of the token contract", () => {
    const model = "google/gemini-2-5-pro-tts";
    const noOutput = kieEstimate(
      { model },
      { endpoint: model, costHints: { inputTokens: 100 } }
    );
    expect(noOutput.warnings[0]).toContain("costHints.outputTokens");
    expect(noOutput.warnings[0]).not.toContain("costHints.inputTokens and");

    const neither = kieEstimate({ model }, { endpoint: model });
    expect(neither.warnings[0]).toContain(
      "costHints.inputTokens and costHints.outputTokens"
    );
  });

  // Page cards read 2026-10-22. USD is credits × $0.005, which matches the
  // card's own dollar figures. gpt-6-1-sol publishes cache rates, so those
  // counts are required and are subsets of inputTokens. claude-haiku-5-5
  // publishes input and output only. High-tier top-up bonuses are not priced.
  it("prices gpt-6-1-sol from declared token counts", () => {
    const model = "gpt-6-1-sol";
    expect(PRICING.kie[model]).toEqual({
      kind: "tokens",
      rate: { input: 0.6, output: 3, cacheRead: 0.03, cacheWrite: 0.75 },
      source: { url: "https://kie.ai/gpt-6-1-sol", asOf: "2026-10-22" },
    });

    const priced = kieEstimate(
      { model, input: "ping" },
      {
        costHints: {
          inputTokens: 1_000_000,
          cacheReadInputTokens: 100_000,
          cacheWriteInputTokens: 50_000,
          outputTokens: 1_000_000,
        },
      }
    );
    // 850k uncached × $0.60 + 100k cached × $0.03 + 50k writes × $0.75
    // + 1M output × $3.00
    expect(priced.usd).toBeCloseTo(
      0.85 * 0.6 + 0.1 * 0.03 + 0.05 * 0.75 + 3,
      10
    );
    expect(priced.source).toBe("declared-tokens+table");
    expect(priced.warnings).toEqual([]);
    expect(priced.breakdown.cacheReadInputTokens).toBe(100_000);
    expect(priced.breakdown.cacheWriteInputTokens).toBe(50_000);
    expect(priced.breakdown.cacheReadUsdPerMillion).toBe(0.03);
    expect(priced.breakdown.cacheWriteUsdPerMillion).toBe(0.75);
    expect(priced.rateAsOf).toBe("2026-10-22");
  });

  it("prices claude-haiku-5-5 from declared input and output tokens", () => {
    const model = "claude-haiku-5-5";
    expect(PRICING.kie[model]).toEqual({
      kind: "tokens",
      rate: { input: 0.06, output: 0.3 },
      source: { url: "https://kie.ai/claude-haiku-5-5", asOf: "2026-10-22" },
    });
    const priced = kieEstimate(
      { model },
      { costHints: { inputTokens: 1_000_000, outputTokens: 1_000_000 } }
    );
    expect(priced.usd).toBeCloseTo(0.36, 10);
    expect(priced.warnings).toEqual([]);
    expect(priced.breakdown.cacheReadInputTokens).toBeUndefined();
    expect(priced.source).toBe("declared-tokens+table");
  });

  it("fails closed on gpt-6-1-sol without cache counts", () => {
    const model = "gpt-6-1-sol";
    const result = kieEstimate(
      { model },
      { costHints: { inputTokens: 100, outputTokens: 20 } }
    );
    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.cacheReadInputTokens"
    );
    expect(result.warnings.join(" ")).toContain(
      "costHints.cacheWriteInputTokens"
    );
    expect(result.breakdown.inputUsdPerMillion).toBeUndefined();
  });

  it("fails closed when gpt-6-1-sol cache counts exceed input tokens", () => {
    const model = "gpt-6-1-sol";
    const result = kieEstimate(
      { model },
      {
        costHints: {
          inputTokens: 10,
          cacheReadInputTokens: 8,
          cacheWriteInputTokens: 8,
          outputTokens: 1,
        },
      }
    );
    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain("exceed");
    expect(result.breakdown.inputUsdPerMillion).toBeUndefined();
  });

  // Public pricing feed read 2026-12-13 (archived in chat-models-2026-12-13.json).
  // Input 480 ($2.40), Cached Input 24 ($0.12), Cache Writes 600 ($3.00),
  // Output 2,400 ($12.00) credits / 1M tokens.
  it("prices gpt-6-3-astra from declared token counts", () => {
    const model = "gpt-6-3-astra";
    expect(PRICING.kie[model]).toEqual({
      kind: "tokens",
      rate: { input: 2.4, output: 12, cacheRead: 0.12, cacheWrite: 3 },
      source: { url: "https://kie.ai/gpt-6-3-astra", asOf: "2026-12-13" },
    });

    const priced = kieEstimate(
      { model, input: "ping" },
      {
        costHints: {
          inputTokens: 1_000_000,
          cacheReadInputTokens: 100_000,
          cacheWriteInputTokens: 50_000,
          outputTokens: 1_000_000,
        },
      }
    );
    // 850k uncached × $2.40 + 100k cached × $0.12 + 50k writes × $3.00
    // + 1M output × $12.00
    expect(priced.usd).toBeCloseTo(0.85 * 2.4 + 0.1 * 0.12 + 0.05 * 3 + 12, 10);
    expect(priced.source).toBe("declared-tokens+table");
    expect(priced.warnings).toEqual([]);
    expect(priced.breakdown.cacheReadInputTokens).toBe(100_000);
    expect(priced.breakdown.cacheWriteInputTokens).toBe(50_000);
    expect(priced.breakdown.cacheReadUsdPerMillion).toBe(0.12);
    expect(priced.breakdown.cacheWriteUsdPerMillion).toBe(3);
    expect(priced.rateAsOf).toBe("2026-12-13");
  });

  it("fails closed on gpt-6-3-astra without cache counts", () => {
    const model = "gpt-6-3-astra";
    const result = kieEstimate(
      { model },
      { costHints: { inputTokens: 100, outputTokens: 20 } }
    );
    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.cacheReadInputTokens"
    );
    expect(result.warnings.join(" ")).toContain(
      "costHints.cacheWriteInputTokens"
    );
    expect(result.breakdown.inputUsdPerMillion).toBeUndefined();
  });

  it("fails closed when gpt-6-3-astra cache counts exceed input tokens", () => {
    const model = "gpt-6-3-astra";
    const result = kieEstimate(
      { model },
      {
        costHints: {
          inputTokens: 10,
          cacheReadInputTokens: 8,
          cacheWriteInputTokens: 8,
          outputTokens: 1,
        },
      }
    );
    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain("exceed");
    expect(result.breakdown.inputUsdPerMillion).toBeUndefined();
  });

  // Public pricing feed read 2026-12-13 (archived in gemini-4-neon-2026-12-13.json).
  // Input 240 ($1.20) and Output 1,200 ($6.00) credits / 1M tokens. Like
  // gemini-4-argon-openai, the OpenAI-compat response reports no cached token
  // count in `usage`, so `cacheRead` is omitted and declared cached counts fail closed.
  it("prices gemini-4-neon-openai from declared token counts", () => {
    const model = "gemini-4-neon-openai";
    expect(PRICING.kie[model]).toEqual({
      kind: "tokens",
      rate: { input: 1.2, output: 6 },
      source: { url: "https://kie.ai/gemini-4-neon", asOf: "2026-12-13" },
    });

    const priced = kieEstimate(
      {},
      {
        endpoint: model,
        costHints: { inputTokens: 1_000_000, outputTokens: 1_000_000 },
      }
    );
    expect(priced.usd).toBeCloseTo(7.2, 10);
    expect(priced.source).toBe("declared-tokens+table");
    expect(priced.warnings).toEqual([]);
    expect(priced.rateAsOf).toBe("2026-12-13");

    const liveSample = kieEstimate(
      {},
      {
        endpoint: model,
        costHints: { inputTokens: 41, outputTokens: 33 },
      }
    );
    // 41 * $1.20/1M + 33 * $6.00/1M = $0.0002472 (0.04944 credits, billed 0.05).
    expect(liveSample.usd).toBeCloseTo((41 * 1.2 + 33 * 6) / 1_000_000, 10);
    expect(liveSample.warnings).toEqual([]);

    const withCacheRead = kieEstimate(
      {},
      {
        endpoint: model,
        costHints: {
          inputTokens: 100,
          cacheReadInputTokens: 50,
          outputTokens: 10,
        },
      }
    );
    expect(withCacheRead.usd).toBe(0);
    expect(withCacheRead.warnings.length).toBeGreaterThan(0);
  });

  it("never derives Gemini TTS tokens from the request text", () => {
    // A very long text must not change the estimate: the payload is not a
    // token source for these models, by design.
    const model = "google/gemini-3-1-flash-tts";
    const long = kieEstimate(
      { model, input: { text: "x".repeat(100_000) } },
      { endpoint: model }
    );
    expect(long.usd).toBe(0);
    expect(long.warnings.length).toBeGreaterThan(0);
  });

  it("leaves every other kie model on the per-unit path", () => {
    // Routing on the entry's own `kind` must not disturb the media models.
    const veo = kieEstimate({
      model: "veo3_lite",
      prompt: "a sunset",
      resolution: "1080p",
    });
    expect(veo.source).toBe("per-unit-table");
    expect(veo.usd).toBeCloseTo(0.175, 10);
  });

  // seedance-2 rate columns. Two links are pinned here at once, both through
  // the same parse-then-estimate route:
  //
  //   1. schema member <-> rate key (ac-8cfo6r) — the 4K tier is
  //      schema-reachable and its key is the case-sensitive lowercase "4k", so
  //      a drift to "4K" on either side fails here instead of silently quoting
  //      $0. The seedance-2 4k rows in scripts/compare-video-cost.mjs guard
  //      the schema half of that link at lint time.
  //   2. selector <-> column (ac-4jaqty) — the column is chosen by
  //      input.reference_video_urls (the family's actual "video input", shared
  //      with seedance-2-mini), NOT by the first_frame_url image seed.
  //
  // The 4k first-frame row is the observed-billing anchor: the committed
  // fixture tests/recordings/kie_2079838932/bytedance-seedance-2-4k_1424029474
  // sends exactly this shape (first_frame_url, no reference video, "4k", 4 s)
  // and was billed 832 credits = $4.16 at $0.005/credit = 4 x $1.04, the
  // "no video input" column. Keying off first_frame_url priced it at $2.56.
  //
  // Reference-video rows omit first/last frame URLs because the request
  // schema's refine rejects combining them.
  it.each([
    {
      label: "4k first-frame -> 4k|no-video (the 832-credit anchor)",
      input: {
        prompt: "xxx",
        duration: 4,
        resolution: "4k",
        first_frame_url: "https://example.com/x.jpg",
      },
      seconds: 4,
      perUnitUsd: 1.04,
    },
    {
      // EX-9 (ac-u8y5xg): the video column bills (input video duration +
      // output video duration) x rate, so 4 s of output + 3 s of clips.
      label: "4k reference-video -> 4k|video",
      input: {
        prompt: "xxx",
        duration: 4,
        resolution: "4k",
        reference_video_urls: ["https://example.com/ref.mp4"],
      },
      costHints: { inputDurationSeconds: 3 },
      seconds: 4,
      units: 7,
      perUnitUsd: 0.64,
    },
    {
      label: "720p first-frame -> 720p|no-video",
      input: {
        prompt: "xxx",
        duration: 5,
        resolution: "720p",
        first_frame_url: "https://example.com/x.jpg",
      },
      seconds: 5,
      perUnitUsd: 0.205,
    },
    {
      // EX-7: 5 s of output + 10 s of clips.
      label: "720p reference-video -> 720p|video",
      input: {
        prompt: "xxx",
        duration: 5,
        resolution: "720p",
        reference_video_urls: ["https://example.com/ref.mp4"],
      },
      costHints: { inputDurationSeconds: 10 },
      seconds: 5,
      units: 15,
      perUnitUsd: 0.125,
    },
    {
      label: "480p prompt-only -> 480p|no-video",
      input: { prompt: "xxx", duration: 5, resolution: "480p" },
      seconds: 5,
      perUnitUsd: 0.095,
    },
    {
      label: "720p prompt-only -> 720p|no-video",
      input: { prompt: "xxx", duration: 5, resolution: "720p" },
      seconds: 5,
      perUnitUsd: 0.205,
    },
    {
      label: "1080p prompt-only -> 1080p|no-video",
      input: { prompt: "xxx", duration: 5, resolution: "1080p" },
      seconds: 5,
      perUnitUsd: 0.51,
    },
    {
      label: "4k prompt-only -> 4k|no-video",
      input: { prompt: "xxx", duration: 5, resolution: "4k" },
      seconds: 5,
      perUnitUsd: 1.04,
    },
  ])(
    "prices seedance-2 $label",
    ({ input, costHints, seconds, perUnitUsd, units = seconds }) => {
      // Parse first, then estimate the PARSED payload. Feeding the raw literal
      // would only prove the rate table has a matching row; routing it through
      // the shipped schema proves a payload the SDK actually accepts reaches
      // that row.
      const parsed = Seedance2RequestSchema.safeParse({
        model: "bytedance/seedance-2",
        input,
      });

      expect(parsed.success).toBe(true);
      if (!parsed.success) return;

      // Defaults the schema applied — evidence this is the parsed output and
      // not the literal above. The estimator ignores fields it does not select.
      expect(parsed.data.input.nsfw_checker).toBe(false);

      const result = kieEstimate(parsed.data, costHints ? { costHints } : {});

      expect(result.usd).toBeCloseTo(units * perUnitUsd, 10);
      expect(result.breakdown).toEqual({
        units,
        unit: "seconds",
        perUnitUsd,
      });
      expect(
        result.warnings.some((warning) =>
          warning.includes("not found in pricing table")
        )
      ).toBe(false);
    }
  );

  // seedance-2-fast shares the page and the column semantics, so it shares the
  // reference-video discriminator and the (input + output) rule. No
  // creditsConsumed observation exists for this model — these pins hold the
  // mapping and the unchanged prompt-only values rather than an observed bill.
  it.each([
    {
      // EX-10: 5 s of output + 5 s of clips.
      label: "720p reference-video -> 720p|video",
      input: {
        prompt: "xxx",
        duration: 5,
        resolution: "720p",
        reference_video_urls: ["https://example.com/ref.mp4"],
      },
      costHints: { inputDurationSeconds: 5 },
      seconds: 5,
      units: 10,
      perUnitUsd: 0.075,
    },
    {
      label: "480p first-frame -> 480p|no-video",
      input: {
        prompt: "xxx",
        duration: 5,
        resolution: "480p",
        first_frame_url: "https://example.com/x.jpg",
      },
      seconds: 5,
      perUnitUsd: 0.059,
    },
    {
      label: "480p prompt-only -> 480p|no-video",
      input: { prompt: "xxx", duration: 5, resolution: "480p" },
      seconds: 5,
      perUnitUsd: 0.059,
    },
    {
      label: "720p prompt-only -> 720p|no-video",
      input: { prompt: "xxx", duration: 5, resolution: "720p" },
      seconds: 5,
      perUnitUsd: 0.124,
    },
  ])(
    "prices seedance-2-fast $label",
    ({ input, costHints, seconds, perUnitUsd, units = seconds }) => {
      const parsed = Seedance2FastRequestSchema.safeParse({
        model: "bytedance/seedance-2-fast",
        input,
      });

      expect(parsed.success).toBe(true);
      if (!parsed.success) return;

      expect(parsed.data.input.nsfw_checker).toBe(false);

      const result = kieEstimate(parsed.data, costHints ? { costHints } : {});

      expect(result.usd).toBeCloseTo(units * perUnitUsd, 10);
      expect(result.breakdown).toEqual({
        units,
        unit: "seconds",
        perUnitUsd,
      });
      expect(
        result.warnings.some((warning) =>
          warning.includes("not found in pricing table")
        )
      ).toBe(false);
    }
  );

  it("uses Seedance 2 Fast's documented 720p fallback when omitted", () => {
    const parsed = Seedance2FastRequestSchema.safeParse({
      model: "bytedance/seedance-2-fast",
      input: { prompt: "xxx", duration: 5 },
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.input.resolution).toBeUndefined();

    const result = kieEstimate(parsed.data);
    expect(result.usd).toBeCloseTo(5 * 0.124, 10);
    expect(result.breakdown).toEqual({
      units: 5,
      unit: "seconds",
      perUnitUsd: 0.124,
    });
    expect(result.warnings).toEqual([]);
  });

  // Seedance 2.5's columns are keyed on video input, not on generate_audio
  // (ac-u8y5xg; the entry comment lists the four readings): a no-video
  // request prices in the "no video" cell whatever the audio flag says, and
  // a reference-video request prices in the "with video" cell on (input
  // video duration + output video duration) once the clips' length is
  // declared as costHints.inputDurationSeconds.
  it.each([
    { resolution: "480p", generate_audio: false, rate: 0.14 },
    { resolution: "480p", generate_audio: true, rate: 0.14 },
    { resolution: "720p", generate_audio: false, rate: 0.315 },
    { resolution: "720p", generate_audio: true, rate: 0.315 },
    { resolution: "1080p", generate_audio: true, rate: 0.79 },
    { resolution: "1080p", generate_audio: false, rate: 0.79 },
    { resolution: "4k", generate_audio: true, rate: 1.255 },
    { resolution: "4k", generate_audio: false, rate: 1.255 },
  ])(
    "prices Seedance 2.5 $resolution generate_audio=$generate_audio (no video) at $rate/s",
    ({ resolution, generate_audio, rate }) => {
      const parsed = Seedance25RequestSchema.safeParse({
        model: "bytedance/seedance-2-5",
        input: {
          prompt: "a city skyline",
          duration: 6,
          resolution,
          generate_audio,
        },
      });

      expect(parsed.success).toBe(true);
      if (!parsed.success) return;

      const result = kieEstimate(parsed.data);
      expect(result.usd).toBeCloseTo(6 * rate, 10);
      expect(result.breakdown).toEqual({
        units: 6,
        unit: "seconds",
        perUnitUsd: rate,
      });
      expect(result.warnings).toEqual([]);
    }
  );

  it.each([
    { resolution: "480p", rate: 0.085 },
    { resolution: "720p", rate: 0.19 },
    { resolution: "1080p", rate: 0.475 },
    { resolution: "4k", rate: 0.775 },
  ])(
    "prices Seedance 2.5 $resolution with video at $rate/s on input + output seconds",
    ({ resolution, rate }) => {
      const parsed = Seedance25RequestSchema.safeParse({
        model: "bytedance/seedance-2-5",
        input: {
          prompt: "a city skyline",
          duration: 6,
          resolution,
          reference_video_urls: ["https://example.com/clip.mp4"],
        },
      });

      expect(parsed.success).toBe(true);
      if (!parsed.success) return;
      // The schema default (audio off since 0.19.0) rides along and selects
      // nothing.
      expect(parsed.data.input.generate_audio).toBe(false);

      expectInputRuleFailure(
        kieEstimate(parsed.data),
        "bytedance/seedance-2-5"
      );

      const result = kieEstimate(parsed.data, {
        costHints: { inputDurationSeconds: 6 },
      });
      expect(result.usd).toBeCloseTo(12 * rate, 10);
      expect(result.breakdown).toEqual({
        units: 12,
        unit: "seconds",
        perUnitUsd: rate,
      });
      expect(result.warnings).toEqual([]);
    }
  );

  it("pins Seedance 2.5's eight published pricing cells", () => {
    const entry = PRICING.kie["bytedance/seedance-2-5"];
    expect(entry.kind).toBe("perUnit");
    if (entry.kind !== "perUnit") return;

    expect(Object.keys(entry.rates).sort()).toEqual([
      "1080p|no-video",
      "1080p|video",
      "480p|no-video",
      "480p|video",
      "4k|no-video",
      "4k|video",
      "720p|no-video",
      "720p|video",
    ]);
  });

  it("uses Seedance 2.5 schema defaults and fresh provenance", () => {
    const parsed = Seedance25RequestSchema.safeParse({
      model: "bytedance/seedance-2-5",
      input: {},
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.input.duration).toBe(5);
    expect(parsed.data.input.resolution).toBe("720p");
    expect(parsed.data.input.generate_audio).toBe(false);

    // EX-19: the parsed defaults (720p, 5 s, audio off, no video) are the
    // page's "no video" cell — $0.315/s, not the cheaper video column the
    // audio-keyed selector used to pick. Audio selects no rate.
    const result = kieEstimate(parsed.data);
    expect(result.usd).toBeCloseTo(1.575, 10);
    expect(result.breakdown).toEqual({
      units: 5,
      unit: "seconds",
      perUnitUsd: 0.315,
    });
    expect(PRICING.kie["bytedance/seedance-2-5"].source).toEqual({
      url: "https://kie.ai/seedance-2-5",
      asOf: "2026-11-19",
    });
  });

  it("restamps the unchanged Grok Image 2.0 pricing evidence", () => {
    for (const [model, rate] of [
      ["grok-imagine-image-2-0/text-to-image", 0.02],
      ["grok-imagine-image-2-0/segment-map", 0],
    ] as const) {
      expect(PRICING.kie[model]).toMatchObject({
        kind: "perUnit",
        unit: "generations",
        rates: { "": rate },
        source: { asOf: "2026-08-22" },
      });
    }
    // image-edit was re-pointed to image_urls (ac-sb6m5h); the 2026-11-19
    // feed row still prints 4 credits per image.
    expect(PRICING.kie["grok-imagine-image-2-0/image-edit"]).toMatchObject({
      kind: "perUnit",
      unit: "generations",
      rates: { "": 0.02 },
      source: {
        url: "https://kie.ai/grok-imagine-image-2?model=grok-imagine-image-2-0%2Fimage-edit",
        asOf: "2026-11-19",
      },
    });
  });

  it("prices Grok Image 2.0 segment-edit from its recorded credit charge", () => {
    // Live billing evidence, not a catalog row: the 2026-08-22 KIE pricing
    // catalog lists no segment-edit, and Kie serves no .../segment-edit doc
    // page, so the rate comes from the recording's terminal recordInfo
    // (creditsConsumed 4.0 = the family's 4 credits = $0.02/image).
    expect(PRICING.kie["grok-imagine-image-2-0/segment-edit"]).toMatchObject({
      kind: "perUnit",
      unit: "generations",
      rates: { "": 0.02 },
      source: {
        url: "https://docs.kie.ai/market/grok-imagine-image-2-0/image-edit",
        asOf: "2026-08-28",
      },
    });
  });

  it("does not price Seedance 2.5's -1 duration sentinel without a hint", () => {
    const request = {
      model: "bytedance/seedance-2-5",
      input: { resolution: "720p", generate_audio: true, duration: -1 },
    };

    const failed = kieEstimate(request);
    expect(failed.usd).toBe(0);
    expect(failed.warnings[0]).toContain("could not derive units");

    // EX-20: no video input, so the "no video" cell whatever generate_audio
    // says.
    const hinted = kieEstimate(request, { costHints: { durationSeconds: 6 } });
    expect(hinted.usd).toBeCloseTo(1.89, 10);
    expect(hinted.breakdown.perUnitUsd).toBe(0.315);
  });

  // Seedance 2.0 Mini takes the same sentinel (docs re-read 2026-11-20,
  // ac-6n1pli). Before it, the generic resolver priced -1 as -1 second: a
  // negative quote with no warning.
  it("does not price Seedance 2.0 Mini's -1 duration sentinel without a hint", () => {
    const request = {
      model: "bytedance/seedance-2-mini",
      input: { prompt: "x", resolution: "720p", duration: -1 },
    };

    const failed = kieEstimate(request);
    expect(failed.usd).toBe(0);
    expect(failed.warnings).toHaveLength(1);
    expect(failed.warnings[0]).toContain("could not derive units");

    // No video input, so the 720p "no video" cell: 6 s x $0.041.
    const hinted = kieEstimate(request, { costHints: { durationSeconds: 6 } });
    expect(hinted.usd).toBeCloseTo(0.246, 10);
    expect(hinted.breakdown).toEqual({
      units: 6,
      unit: "seconds",
      perUnitUsd: 0.041,
    });
    expect(hinted.warnings).toEqual([]);

    // A positive wire duration still wins over the hint, and an omitted one
    // keeps reading the hint, then failing closed, as before.
    expect(
      kieEstimate(
        { ...request, input: { ...request.input, duration: 4 } },
        { costHints: { durationSeconds: 6 } }
      ).breakdown.units
    ).toBe(4);
    const omitted = kieEstimate({
      model: "bytedance/seedance-2-mini",
      input: { prompt: "x", resolution: "720p" },
    });
    expect(omitted.usd).toBe(0);
    expect(omitted.warnings[0]).toContain("could not derive units");
  });

  it.each([
    { size: "1K", rate: 0.035 },
    { size: "1.5K", rate: 0.035 },
    { size: "2K", rate: 0.07 },
  ])(
    "prices callable Seedream layer decomposition at $size",
    ({ size, rate }) => {
      const parsed = SeedreamProLayerDecompositionRequestSchema.safeParse({
        model: "seedream/5-pro-layer-decomposition",
        input: { image_url: "https://example.com/image.png", size },
      });

      expect(parsed.success).toBe(true);
      if (!parsed.success) return;
      // The schema has no image count. One returned image is an explicit hint.
      const result = kieEstimate(parsed.data, {
        costHints: { outputImages: 1 },
      });
      expect(result.usd).toBeCloseTo(rate, 10);
      expect(result.breakdown).toEqual({
        units: 1,
        unit: "images",
        perUnitUsd: rate,
      });
    }
  );

  it.each([
    {
      imageCount: 1,
      resolution: "768P",
      duration: 5,
      usd: 0.2,
      extraUsd: undefined,
    },
    {
      imageCount: 5,
      resolution: "768P",
      duration: 5,
      usd: 0.2,
      extraUsd: undefined,
    },
    {
      imageCount: 6,
      resolution: "768P",
      duration: 5,
      usd: 0.22,
      extraUsd: 0.02,
    },
    {
      imageCount: 9,
      resolution: "768P",
      duration: 5,
      usd: 0.28,
      extraUsd: 0.08,
    },
    {
      imageCount: 3,
      resolution: "2K",
      duration: 4,
      usd: 0.26,
      extraUsd: undefined,
    },
    {
      imageCount: 9,
      resolution: "2K",
      duration: 15,
      usd: 1.055,
      extraUsd: 0.08,
    },
  ])(
    "prices MiniMax H3 reference images beyond the first five free ($imageCount at $resolution)",
    ({ imageCount, resolution, duration, usd, extraUsd }) => {
      const parsed = MiniMaxH3ReferenceToVideoRequestSchema.safeParse({
        model: "minimax-h3/reference-to-video",
        input: {
          prompt: "make a cinematic scene",
          reference_image_urls: Array.from(
            { length: imageCount },
            (_, index) => `https://example.com/ref-${index}.png`
          ),
          duration,
          resolution,
        },
      });

      expect(parsed.success).toBe(true);
      if (!parsed.success) return;
      const result = kieEstimate(parsed.data);

      expect(result.usd).toBeCloseTo(usd, 10);
      if (extraUsd === undefined) {
        expect(result.breakdown.extraUsd).toBeUndefined();
      } else {
        expect(result.breakdown.extraUsd).toBeCloseTo(extraUsd, 10);
      }
      expect(result.warnings).toEqual([]);
    }
  );

  it.each([
    {
      label: "first_frame_url",
      input: { first_frame_url: "https://example.com/first.png" },
    },
    {
      label: "first_frame_url and last_frame_url",
      input: {
        first_frame_url: "https://example.com/first.png",
        last_frame_url: "https://example.com/last.png",
      },
    },
  ])(
    "prices MiniMax H3 image-to-video $label without an input-image surcharge",
    ({ input }) => {
      const parsed = MiniMaxH3ImageToVideoRequestSchema.safeParse({
        model: "minimax-h3/image-to-video",
        input: {
          prompt: "animate the supplied frames",
          duration: 5,
          resolution: "768P",
          ...input,
        },
      });

      expect(parsed.success).toBe(true);
      if (!parsed.success) return;
      const result = kieEstimate(parsed.data);

      expect(result.usd).toBeCloseTo(0.2, 10);
      expect(result.breakdown).toEqual({
        units: 5,
        unit: "seconds",
        perUnitUsd: 0.04,
      });
      expect(result.warnings).toEqual([]);
    }
  );

  // EX-21 / EX-22 (ac-u8y5xg): the page bills (input video duration + output
  // video duration) x rate on reference clips, so a reference-video request
  // fails closed until the clips' length is declared, then prices both sides.
  it("fails a MiniMax H3 reference-video request closed without the input hint", () => {
    const parsed = MiniMaxH3ReferenceToVideoRequestSchema.safeParse({
      model: "minimax-h3/reference-to-video",
      input: {
        prompt: "use the reference motion",
        reference_video_urls: ["https://example.com/ref.mp4"],
        duration: 5,
        resolution: "768P",
      },
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expectInputRuleFailure(
      kieEstimate(parsed.data),
      "minimax-h3/reference-to-video"
    );

    const hinted = kieEstimate(parsed.data, {
      costHints: { inputDurationSeconds: 4 },
    });
    expect(hinted.usd).toBeCloseTo(9 * 0.04, 10);
    expect(hinted.breakdown).toEqual({
      units: 9,
      unit: "seconds",
      perUnitUsd: 0.04,
    });
    expect(hinted.warnings).toEqual([]);
  });

  // grok-imagine video: both existing tiers rose and 1080p is new. The 1080p
  // rate is credits-derived (8 credits/s x $0.005) because the page's
  // image-to-video USD cell prints a malformed "$0.004".
  it.each([
    { model: "grok-imagine/text-to-video", resolution: "480p", rate: 0.012 },
    { model: "grok-imagine/text-to-video", resolution: "720p", rate: 0.0225 },
    { model: "grok-imagine/text-to-video", resolution: "1080p", rate: 0.04 },
    { model: "grok-imagine/image-to-video", resolution: "480p", rate: 0.012 },
    { model: "grok-imagine/image-to-video", resolution: "720p", rate: 0.0225 },
    { model: "grok-imagine/image-to-video", resolution: "1080p", rate: 0.04 },
    {
      model: "grok-imagine-video-1-5-preview",
      resolution: "480p",
      rate: 0.012,
    },
    {
      model: "grok-imagine-video-1-5-preview",
      resolution: "720p",
      rate: 0.0225,
    },
    {
      model: "grok-imagine-video-1-5-preview",
      resolution: "1080p",
      rate: 0.04,
    },
  ])(
    "prices $model at $resolution as $rate/s",
    ({ model, resolution, rate }) => {
      const result = kieEstimate({
        model,
        input: { prompt: "x", duration: 6, resolution },
      });

      expect(result.breakdown.perUnitUsd).toBe(rate);
      expect(result.usd).toBeCloseTo(6 * rate, 10);
    }
  );

  // The preview model's feed rows stop at 720p. Its 1080p cell is the page
  // pricingDesc's mislabeled third tier (8 credits/s), which a 1 s 1080p
  // recording billed (8 credits) on 2026-10-25.
  it("dates the grok-imagine-video-1-5-preview 1080p tier to its 2026-10-25 probe", () => {
    expect(PRICING.kie["grok-imagine-video-1-5-preview"].source).toEqual({
      url: "https://kie.ai/grok-imagine-video-1.5",
      asOf: "2026-10-25",
    });
  });

  it.each([
    { extendTimes: "6", resolution: "480p", usd: 0.072 },
    { extendTimes: "6", resolution: "720p", usd: 0.135 },
    { extendTimes: "10", resolution: "480p", usd: 0.12 },
    { extendTimes: "10", resolution: "720p", usd: 0.225 },
  ])(
    "prices grok-imagine/extend $extendTimes s at $resolution as $usd",
    ({ extendTimes, resolution, usd }) => {
      const result = kieEstimate({
        model: "grok-imagine/extend",
        resolution,
        input: {
          task_id: "abc",
          prompt: "more",
          extend_at: 2,
          extend_times: extendTimes,
        },
      });

      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.breakdown.perUnitUsd).toBe(usd);
    }
  );

  // ac-xnzcl4: the upscale request names its target in input.resolution
  // (720p by default, or 1080p), and the source video's resolution travels as
  // costHints.inputResolution. KIE prices each source-to-target pair (feed
  // rows and models pricingDesc, 2026-11-19). Without the source, or on a
  // pair KIE does not price, the estimate fails closed.
  it.each([
    { source: "480p", resolution: undefined, usd: 0.05 },
    { source: "480p", resolution: "720p", usd: 0.05 },
    { source: "480p", resolution: "1080p", usd: 0.15 },
    { source: "720p", resolution: "1080p", usd: 0.1 },
  ])(
    "prices grok-imagine/upscale $source to $resolution as $usd",
    ({ source, resolution, usd }) => {
      const result = kieEstimate(
        {
          model: "grok-imagine/upscale",
          input: { task_id: "abc", ...(resolution ? { resolution } : {}) },
        },
        { costHints: { inputResolution: source } }
      );

      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.breakdown).toMatchObject({
        units: 1,
        unit: "generations",
        perUnitUsd: usd,
      });
      expect(result.warnings).toEqual([]);
      expect(result.rateAsOf).toBe("2026-11-19");
    }
  );

  it.each([
    {
      name: "no source hint",
      input: { task_id: "abc", resolution: "1080p" },
      hint: undefined,
      warning: "declare costHints.inputResolution (480p or 720p)",
    },
    {
      name: "a source with no tier",
      input: { task_id: "abc", resolution: "1080p" },
      hint: "1080p",
      warning: "declare costHints.inputResolution (480p or 720p)",
    },
    {
      name: "a 720p source at the 720p default",
      input: { task_id: "abc" },
      hint: "720p",
      warning: "KIE publishes no 720p→720p tier",
    },
    {
      name: "an undocumented target",
      input: { task_id: "abc", resolution: "4k" },
      hint: "480p",
      warning: "input.resolution must be 720p or 1080p",
    },
  ])(
    "fails grok-imagine/upscale closed on $name",
    ({ input, hint, warning }) => {
      const result = kieEstimate(
        { model: "grok-imagine/upscale", input },
        hint ? { costHints: { inputResolution: hint } } : {}
      );

      expect(result.usd).toBe(0);
      expect(result.breakdown).toEqual({});
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toContain(warning);
      expect(result.warnings[0]).toContain("fails closed");
    }
  );

  it.each([
    { model: "happyhorse/text-to-video", resolution: "720p", rate: 0.14 },
    { model: "happyhorse/text-to-video", resolution: "1080p", rate: 0.24 },
    { model: "happyhorse/image-to-video", resolution: "720p", rate: 0.14 },
    { model: "happyhorse/image-to-video", resolution: "1080p", rate: 0.24 },
    { model: "happyhorse/reference-to-video", resolution: "720p", rate: 0.14 },
    {
      model: "happyhorse/reference-to-video",
      resolution: "1080p",
      rate: 0.24,
    },
    // video-edit bills (input video duration + output video duration) x
    // rate (ac-u8y5xg): its 5 s clip counts twice, so `units` is 10.
    {
      model: "happyhorse/video-edit",
      resolution: "720p",
      rate: 0.14,
      units: 10,
    },
    {
      model: "happyhorse/video-edit",
      resolution: "1080p",
      rate: 0.24,
      units: 10,
    },
    {
      model: "happyhorse-1-1/text-to-video",
      resolution: "720p",
      rate: 0.1125,
    },
    {
      model: "happyhorse-1-1/text-to-video",
      resolution: "1080p",
      rate: 0.145,
    },
    {
      model: "happyhorse-1-1/image-to-video",
      resolution: "720p",
      rate: 0.1125,
    },
    {
      model: "happyhorse-1-1/image-to-video",
      resolution: "1080p",
      rate: 0.145,
    },
    {
      model: "happyhorse-1-1/reference-to-video",
      resolution: "720p",
      rate: 0.1125,
    },
    {
      model: "happyhorse-1-1/reference-to-video",
      resolution: "1080p",
      rate: 0.145,
    },
  ])(
    "prices $model at $resolution as $rate/s",
    ({ model, resolution, rate, units = 5 }) => {
      const result = kieEstimate({
        model,
        input: { prompt: "x", duration: 5, resolution },
      });

      expect(result.breakdown.perUnitUsd).toBe(rate);
      expect(result.usd).toBeCloseTo(units * rate, 10);
    }
  );
});

// REQ-004 (AC-4). The seven wan 2.2 / 2.5 createTask models kie prices but the
// cost table did not cover. Rates re-checked live against
// `POST https://api.kie.ai/client/v1/model-pricing/page` on 2026-08-07: all 23
// wan rows are identical to the 2026-08-06 pull (the only diff in the whole
// 408-row table is four new bytedance/seedance-2-5 rows), so every entry keeps
// the `pricePage()` 2026-08-06 stamp rather than a fresh `asOf`.
//
// Every estimate below runs on the OUTPUT of the shipped kie request schema,
// not on a hand-written literal — the seedance-2 precedent above. That is what
// makes the schema defaults (720p turbo, 480p speech/animate) load-bearing
// evidence instead of a restatement of the rate table.
describe("kie wan 2.2 / 2.5 per-model pricing (REQ-004)", () => {
  const WAN_MODELS = [
    "wan/2-2-a14b-text-to-video-turbo",
    "wan/2-2-a14b-image-to-video-turbo",
    "wan/2-2-a14b-speech-to-video-turbo",
    "wan/2-2-animate-move",
    "wan/2-2-animate-replace",
    "wan/2-5-text-to-video",
    "wan/2-5-image-to-video",
  ];

  it.each(WAN_MODELS)("stamps %s with the 2026-08-06 pull provenance", (m) => {
    const entry = PRICING.kie[m];
    expect(entry, m).toBeDefined();
    expect(entry.source.url, `${m} url`).toMatch(/^https:\/\/kie\.ai\//);
    expect(entry.source.asOf, `${m} asOf`).toBe(
      m === "wan/2-2-a14b-speech-to-video-turbo" ||
        m === "wan/2-2-animate-move" ||
        m === "wan/2-2-animate-replace"
        ? "2026-08-11"
        : "2026-08-06"
    );
  });

  it("prices the A14B turbo pair per video by resolution", () => {
    for (const model of [
      "wan/2-2-a14b-text-to-video-turbo",
      "wan/2-2-a14b-image-to-video-turbo",
    ]) {
      expect(PRICING.kie[model], model).toMatchObject({
        kind: "perUnit",
        unit: "generations",
        rates: { "480p": 0.2, "720p": 0.4 },
      });
      expect(PRICING.kie[model].source.url).toContain(
        "https://kie.ai/wan/v2-2?model=wan%2F2-2-a14b-"
      );
    }
  });

  it("prices speech-to-video and the animate pair per second by resolution", () => {
    expect(PRICING.kie["wan/2-2-a14b-speech-to-video-turbo"]).toMatchObject({
      kind: "perUnit",
      unit: "seconds",
      rates: { "480p": 0.06, "580p": 0.09, "720p": 0.12 },
      source: { url: "https://kie.ai/wan-speech-to-video-turbo" },
    });

    for (const model of ["wan/2-2-animate-move", "wan/2-2-animate-replace"]) {
      expect(PRICING.kie[model], model).toMatchObject({
        kind: "perUnit",
        unit: "seconds",
        rates: { "480p": 0.03, "580p": 0.0475, "720p": 0.0625 },
        source: { url: "https://kie.ai/wan-animate" },
      });
    }
  });

  it("prices the wan 2.5 pair per video across all four published cells", () => {
    for (const model of ["wan/2-5-text-to-video", "wan/2-5-image-to-video"]) {
      expect(PRICING.kie[model], model).toMatchObject({
        kind: "perUnit",
        unit: "generations",
        rates: { "5|720p": 0.3, "5|1080p": 0.5, "10|720p": 0.6, "10|1080p": 1 },
      });
      expect(PRICING.kie[model].source.url).toContain(
        "https://kie.ai/wan-2-5?model=wan%2F2-5-"
      );
    }
  });

  // Separate from the WAN_MODELS block above on purpose: the wan 2.6 table was
  // last re-read on 2026-11-04, when its 1080p cells moved, not at the shared
  // 2026-08-06 pull those entries are stamped with.
  const WAN_26_PRICED = [
    "wan/2-6-text-to-video",
    "wan/2-6-image-to-video",
    "wan/2-6-video-to-video",
  ];

  it.each(WAN_26_PRICED)("stamps %s with the date it was re-read", (m) => {
    const entry = PRICING.kie[m];
    expect(entry, m).toBeDefined();
    expect(entry.source.url, `${m} url`).toContain(
      "https://kie.ai/wan-2-6?model=wan%2F2-6-"
    );
    expect(entry.source.asOf, `${m} asOf`).toBe("2026-11-04");
  });

  it("prices the wan 2.6 text/image pair across all six published cells", () => {
    for (const model of ["wan/2-6-text-to-video", "wan/2-6-image-to-video"]) {
      expect(PRICING.kie[model], model).toMatchObject({
        kind: "perUnit",
        unit: "generations",
        rates: {
          "5|720p": 0.35,
          "5|1080p": 0.525,
          "10|720p": 0.7,
          "10|1080p": 1.05,
          "15|720p": 1.05,
          "15|1080p": 1.575,
        },
      });
    }
  });

  // Wan26VideoDurationSchema stops at "10" while the text- and image-input
  // siblings accept "15", so this entry publishes four cells, not six. The kie
  // page prints 15s rows across the family; pricing one here would quote a
  // video video-to-video's own guard rejects.
  it("gives wan 2.6 video-to-video four cells with no 15s row", () => {
    const entry = PRICING.kie["wan/2-6-video-to-video"];
    expect(entry.kind).toBe("perUnit");
    if (entry.kind !== "perUnit") return;

    expect(entry.unit).toBe("generations");
    expect(entry.rates).toEqual({
      "5|720p": 0.35,
      "5|1080p": 0.525,
      "10|720p": 0.7,
      "10|1080p": 1.05,
    });
  });

  // Both Wan 3.0 entries cite the family's live feed anchors; the `?model=`
  // page URLs they used to cite answered HTTP 404 on 2026-09-11. Pinning the
  // whole `source` object makes a `?model=` regression and an unintended
  // `asOf` drift both fail here (ac-8zpa7l).
  it("cites the live wan 3.0 feed anchors on both entries", () => {
    expect(PRICING.kie["wan/3-0-video"].source).toEqual({
      url: "https://kie.ai/wan3.0-video",
      asOf: "2026-09-11",
    });
    expect(PRICING.kie["wan/3-0-video-prime"].source).toEqual({
      url: "https://kie.ai/wan3.0-video-prime",
      asOf: "2026-08-25",
    });
  });

  // Liveness sweep of every PRICING.kie source.url on 2026-09-16 (ac-c2n4pa):
  // all 83 `?model=` source URLs answered HTTP 200 with a pricingDesc on the
  // page, so the wan 2.2 / 2.5 / 2.6 / 2.7 deep links below are pinned as they
  // are; the two Gemini TTS slugs answered HTTP 404 and now cite the
  // 2026-09-11 feed anchors. Pinning the whole `source` object makes a
  // dead-slug regression, a `?model=` regression and an unintended `asOf`
  // drift all fail here, as the Wan 3.0 pin above does (ac-8zpa7l).
  it.each([
    {
      model: "wan/2-2-a14b-text-to-video-turbo",
      url: "https://kie.ai/wan/v2-2?model=wan%2F2-2-a14b-text-to-video-turbo",
      asOf: "2026-08-06",
    },
    {
      model: "wan/2-2-a14b-image-to-video-turbo",
      url: "https://kie.ai/wan/v2-2?model=wan%2F2-2-a14b-image-to-video-turbo",
      asOf: "2026-08-06",
    },
    {
      model: "wan/2-5-text-to-video",
      url: "https://kie.ai/wan-2-5?model=wan%2F2-5-text-to-video",
      asOf: "2026-08-06",
    },
    {
      model: "wan/2-5-image-to-video",
      url: "https://kie.ai/wan-2-5?model=wan%2F2-5-image-to-video",
      asOf: "2026-08-06",
    },
    {
      model: "wan/2-6-text-to-video",
      url: "https://kie.ai/wan-2-6?model=wan%2F2-6-text-to-video",
      asOf: "2026-11-04",
    },
    {
      model: "wan/2-6-image-to-video",
      url: "https://kie.ai/wan-2-6?model=wan%2F2-6-image-to-video",
      asOf: "2026-11-04",
    },
    {
      model: "wan/2-6-video-to-video",
      url: "https://kie.ai/wan-2-6?model=wan%2F2-6-video-to-video",
      asOf: "2026-11-04",
    },
    {
      model: "wan/2-7-text-to-video",
      url: "https://kie.ai/wan-2-7-video?model=wan%2F2-7-text-to-video",
      asOf: "2026-08-06",
    },
    {
      model: "wan/2-7-image-to-video",
      url: "https://kie.ai/wan-2-7-video?model=wan%2F2-7-image-to-video",
      asOf: "2026-08-06",
    },
    {
      model: "wan/2-7-r2v",
      url: "https://kie.ai/wan-2-7-video?model=wan%2F2-7-r2v",
      asOf: "2026-08-06",
    },
    {
      model: "wan/2-7-videoedit",
      url: "https://kie.ai/wan-2-7-video?model=wan%2F2-7-videoedit",
      asOf: "2026-08-06",
    },
    {
      model: "google/gemini-2-5-pro-tts",
      url: "https://kie.ai/gemini-2.5-pro-preview-tts",
      asOf: "2026-08-22",
    },
    {
      model: "google/gemini-3-1-flash-tts",
      url: "https://kie.ai/gemini-3.1-flash-tts",
      asOf: "2026-08-22",
    },
  ])("pins the swept source citation of $model", ({ model, url, asOf }) => {
    expect(PRICING.kie[model].source).toEqual({ url, asOf });
  });

  // The remaining entries that cited kie.ai/market/<slug> gallery URLs (HTTP 200 for
  // any path, no model content: the soft 404 the 2026-09-16 sweep counted,
  // ac-c2n4pa) now cite the 2026-09-11 feed anchors, or the page's own tab
  // where the feed anchor is a docs.kie.ai page that prints no price
  // (suno/lyrics, suno/replace-music-section-generate), ac-48rps2. Pinning the
  // whole `source` object makes a gallery regression and an asOf drift both fail
  // here.
  it.each([
    {
      model: "qwen2/text-to-image",
      url: "https://kie.ai/qwen-image-2?model=qwen2%2Ftext-to-image",
    },
    { model: "qwen2/image-edit", url: "https://kie.ai/qwen-image-2" },
    { model: "wan/2-7-image", url: "https://kie.ai/wan-2-7-image" },
    {
      model: "wan/2-7-image-pro",
      url: "https://kie.ai/wan-2-7-image?model=wan%2F2-7-image-pro",
    },
    {
      model: "seedream/5-lite-text-to-image",
      url: "https://kie.ai/seedream5-0-lite?model=seedream%2F5-lite-text-to-image",
    },
    {
      model: "seedream/5-lite-image-to-image",
      url: "https://kie.ai/seedream5-0-lite?model=seedream%2F5-lite-image-to-image",
    },
    { model: "nano-banana-2", url: "https://kie.ai/nano-banana-2" },
    { model: "nano-banana-pro", url: "https://kie.ai/nano-banana-pro" },
    { model: "kling-3.0/video", url: "https://kie.ai/kling-3-0" },
    {
      model: "kling-3.0/motion-control",
      url: "https://kie.ai/kling-3-motion-control",
    },
    {
      model: "gpt-image-2-text-to-image",
      url: "https://kie.ai/gpt-image-2?model=gpt-image-2-text-to-image",
    },
    {
      model: "gpt-image-2-image-to-image",
      url: "https://kie.ai/gpt-image-2?model=gpt-image-2-image-to-image",
    },
    {
      model: "suno/generate",
      url: "https://kie.ai/suno-api?model=ai-music-api%2Fgenerate",
    },
    {
      model: "suno/upload-extend",
      url: "https://kie.ai/suno-api?model=ai-music-api%2Fextend",
    },
    {
      model: "suno/wav-generate",
      url: "https://kie.ai/suno-api?model=ai-music-api%2Fconvert-to-wav-format",
    },
    {
      model: "suno/mp4-generate",
      url: "https://kie.ai/suno-api?model=ai-music-api%2Fcreate-music-video",
    },
    {
      model: "suno/lyrics",
      url: "https://kie.ai/suno-api?model=ai-music-api%2Fgenerate-lyrics",
    },
    {
      model: "suno/style-generate",
      url: "https://kie.ai/suno-api?model=ai-music-api%2Fboost-music-style",
    },
    {
      model: "suno/sounds-generate",
      url: "https://kie.ai/suno-api?model=ai-music-api%2Fsounds",
    },
    {
      model: "grok-imagine/text-to-image",
      url: "https://kie.ai/grok-imagine?model=grok-imagine%2Ftext-to-image",
    },
    {
      model: "grok-imagine/image-to-image",
      url: "https://kie.ai/grok-imagine?model=grok-imagine%2Fimage-to-image",
    },
  ])("pins the product-page citation of $model", ({ model, url }) => {
    // Each agreed with the feed read on this date (ac-xk7p41).
    expect(PRICING.kie[model].source).toEqual({ url, asOf: "2026-11-05" });
  });

  // KIE published a Max Mode row at double the base rate on 2026-12-14.
  // The empty variant stays the base cell; max_mode true selects the double.
  it.each([
    {
      model: "suno/extend",
      url: "https://kie.ai/suno-api",
      base: 0.06,
      max: 0.12,
    },
    {
      model: "suno/upload-cover",
      url: "https://kie.ai/suno-api?model=ai-music-api%2Fupload-and-cover-audio",
      base: 0.06,
      max: 0.12,
    },
    {
      model: "suno/mashup-generate",
      url: "https://kie.ai/suno-api?model=ai-music-api%2Fmashup",
      base: 0.06,
      max: 0.12,
    },
    {
      model: "suno/replace-music-section-generate",
      url: "https://kie.ai/suno-api?model=ai-music-api%2Freplace-section",
      base: 0.025,
      max: 0.05,
    },
    {
      model: "suno/add-instrumental-generate",
      url: "https://kie.ai/suno-api?model=ai-music-api%2Fadd-instrumental",
      base: 0.06,
      max: 0.12,
    },
    {
      model: "suno/add-vocals-generate",
      url: "https://kie.ai/suno-api",
      base: 0.06,
      max: 0.12,
    },
  ])(
    "prices $model at the 2026-12-14 Max Mode double",
    ({ model, url, base, max }) => {
      const entry = PRICING.kie[model];
      expect(entry.source).toEqual({ url, asOf: "2026-12-14" });
      if (entry.kind !== "perUnit") throw new Error(model);
      expect(entry.rates).toEqual({ "": base, max });
      const plain = computeEstimate({
        provider: "kie",
        endpoint: model,
        payload: {},
      });
      const flagged = computeEstimate({
        provider: "kie",
        endpoint: model,
        payload: { max_mode: true },
      });
      expect(plain.usd).toBeCloseTo(base, 12);
      expect(flagged.usd).toBeCloseTo(max, 12);
      expect(flagged.rateAsOf).toBe("2026-12-14");
    }
  );

  // Wan 3.0 bills (input video duration + output video duration) × the
  // per-second rate (https://kie.ai/wan3.0-video and
  // https://kie.ai/wan3.0-video-prime, confirmed 2026-09-16, ac-ge9l10). The
  // reference clips are URLs with no duration in the request, so the caller
  // declares their total length as costHints.inputDurationSeconds; a
  // reference-video request without it fails closed instead of quoting the
  // output-only figure the page says is wrong.
  describe("kie wan 3.0 input-plus-output duration billing", () => {
    const clip = ["https://example.com/clip.mp4"];

    it("fails a reference-video request closed without the input hint (EX-2)", () => {
      const result = kieEstimate({
        model: "wan/3-0-video",
        input: {
          prompt: "x",
          resolution: "720P",
          duration: 5,
          reference_video_urls: clip,
        },
      });
      expectInputRuleFailure(result, "wan/3-0-video");
    });

    it.each([
      {
        label: "EX-3 standard 720P, 5 s output + 10 s of clips",
        model: "wan/3-0-video",
        input: { resolution: "720P", duration: 5, reference_video_urls: clip },
        costHints: { inputDurationSeconds: 10 },
        units: 15,
        perUnitUsd: 0.08,
        rateAsOf: "2026-09-11",
      },
      {
        label: "EX-4 prime 1080P, 10 s output + 15 s of clips",
        model: "wan/3-0-video-prime",
        input: {
          resolution: "1080P",
          duration: 10,
          reference_video_urls: [...clip, ...clip],
        },
        costHints: { inputDurationSeconds: 15 },
        units: 25,
        perUnitUsd: 0.252,
        rateAsOf: "2026-08-25",
      },
      {
        label: "EX-8 the -1 sentinel with both hints",
        model: "wan/3-0-video",
        input: { resolution: "720P", duration: -1, reference_video_urls: clip },
        costHints: { durationSeconds: 8, inputDurationSeconds: 4 },
        units: 12,
        perUnitUsd: 0.08,
        rateAsOf: "2026-09-11",
      },
      {
        label: "EX-14 the 1080P default, 5 s output + 3 s of clips",
        model: "wan/3-0-video",
        input: { duration: 5, reference_video_urls: clip },
        costHints: { inputDurationSeconds: 3 },
        units: 8,
        perUnitUsd: 0.16,
        rateAsOf: "2026-09-11",
      },
    ])(
      "prices $label as (output + input) seconds × rate",
      ({ model, input, costHints, units, perUnitUsd, rateAsOf }) => {
        const result = kieEstimate(
          { model, input: { prompt: "x", ...input } },
          { costHints }
        );
        expect(result.usd).toBeCloseTo(units * perUnitUsd, 10);
        expect(result.breakdown).toEqual({
          units,
          unit: "seconds",
          perUnitUsd,
        });
        expect(result.rateAsOf).toBe(rateAsOf);
        expect(result.warnings).toEqual([]);
      }
    );

    it.each([
      {
        label: "EX-7 the -1 sentinel with only the output hint",
        input: { resolution: "720P", duration: -1, reference_video_urls: clip },
        costHints: { durationSeconds: 8 } as CostHints | undefined,
      },
      {
        label: "EX-12 a reference_video_urls that is not an array",
        input: {
          resolution: "720P",
          duration: 5,
          reference_video_urls: "https://example.com/clip.mp4",
        },
        costHints: undefined,
      },
      {
        label: "EX-13 a zero input hint",
        input: { resolution: "720P", duration: 5, reference_video_urls: clip },
        costHints: { inputDurationSeconds: 0 },
      },
      {
        label: "EX-13 a negative input hint",
        input: { resolution: "720P", duration: 5, reference_video_urls: clip },
        costHints: { inputDurationSeconds: -3 },
      },
      {
        label: "EX-13 a non-numeric input hint",
        input: { resolution: "720P", duration: 5, reference_video_urls: clip },
        costHints: { inputDurationSeconds: "4" } as unknown as CostHints,
      },
    ])(
      "fails $label closed with the input-duration warning",
      ({ input, costHints }) => {
        const result = kieEstimate(
          { model: "wan/3-0-video", input: { prompt: "x", ...input } },
          costHints ? { costHints } : {}
        );
        expectInputRuleFailure(result, "wan/3-0-video");
      }
    );

    it.each([
      {
        label: "EX-1 a text-only request",
        input: { resolution: "720P", duration: 5 },
        costHints: undefined as CostHints | undefined,
        units: 5,
        perUnitUsd: 0.08,
      },
      {
        label: "EX-6 the -1 sentinel with durationSeconds and no clips",
        input: { resolution: "720P", duration: -1 },
        costHints: { durationSeconds: 8 },
        units: 8,
        perUnitUsd: 0.08,
      },
      {
        label: "EX-9 a document input (reference_file_urls is not video)",
        input: {
          resolution: "480P",
          duration: 2,
          reference_file_urls: ["https://example.com/brief.pdf"],
        },
        costHints: undefined,
        units: 2,
        perUnitUsd: 0.04,
      },
      {
        label: "EX-10 an input hint with no video input",
        input: { resolution: "720P", duration: 5 },
        costHints: { inputDurationSeconds: 10 },
        units: 5,
        perUnitUsd: 0.08,
      },
      {
        label: "EX-11 an empty reference_video_urls",
        input: { resolution: "720P", duration: 5, reference_video_urls: [] },
        costHints: undefined,
        units: 5,
        perUnitUsd: 0.08,
      },
      {
        label: "a null reference_video_urls",
        input: { resolution: "720P", duration: 5, reference_video_urls: null },
        costHints: undefined,
        units: 5,
        perUnitUsd: 0.08,
      },
    ])(
      "leaves $label at the output-only figure with no warning",
      ({ input, costHints, units, perUnitUsd }) => {
        const result = kieEstimate(
          { model: "wan/3-0-video", input: { prompt: "x", ...input } },
          costHints ? { costHints } : {}
        );
        expect(result.usd).toBeCloseTo(units * perUnitUsd, 10);
        expect(result.breakdown).toEqual({
          units,
          unit: "seconds",
          perUnitUsd,
        });
        expect(result.rateAsOf).toBe("2026-09-11");
        expect(result.warnings).toEqual([]);
      }
    );

    it.each([
      {
        label: "EX-5 the -1 sentinel with no hint and no clips",
        input: { resolution: "720P", duration: -1 },
        costHints: undefined as CostHints | undefined,
      },
      {
        label: "the -1 sentinel with clips and only the input hint",
        input: { resolution: "720P", duration: -1, reference_video_urls: clip },
        costHints: { inputDurationSeconds: 4 },
      },
      {
        label: "an omitted duration with clips and the input hint",
        input: { resolution: "720P", reference_video_urls: clip },
        costHints: { inputDurationSeconds: 4 },
      },
    ])(
      "keeps the generic could-not-derive-units warning for $label",
      ({ input, costHints }) => {
        const result = kieEstimate(
          { model: "wan/3-0-video", input: { prompt: "x", ...input } },
          costHints ? { costHints } : {}
        );
        expect(result.usd).toBe(0);
        expect(result.breakdown).toEqual({});
        expect(result.warnings).toHaveLength(1);
        expect(result.warnings[0]).toContain("could not derive units");
        expect(result.warnings[0]).toContain("costHints.durationSeconds");
        expect(result.warnings[0]).not.toContain("inputDurationSeconds");
      }
    );

    // EX-15: the five representative payloads the committed pricing manifest
    // reconciles carry no clips, so the guard's figures cannot move.
    it.each([
      {
        model: "wan/3-0-video",
        resolution: "480P",
        perUnitUsd: 0.04,
        rateAsOf: "2026-09-11",
      },
      {
        model: "wan/3-0-video",
        resolution: "1080P",
        perUnitUsd: 0.16,
        rateAsOf: "2026-09-11",
      },
      {
        model: "wan/3-0-video-prime",
        resolution: "480P",
        perUnitUsd: 0.0612,
        rateAsOf: "2026-08-25",
      },
      {
        model: "wan/3-0-video-prime",
        resolution: "720P",
        perUnitUsd: 0.126,
        rateAsOf: "2026-08-25",
      },
      {
        model: "wan/3-0-video-prime",
        resolution: "1080P",
        perUnitUsd: 0.252,
        rateAsOf: "2026-08-25",
      },
    ])(
      "prices the manifest's $model $resolution audit payload as before",
      ({ model, resolution, perUnitUsd, rateAsOf }) => {
        const result = kieEstimate({
          model,
          input: { resolution, duration: 5, prompt: "audit" },
        });
        expect(result.usd).toBeCloseTo(5 * perUnitUsd, 10);
        expect(result.breakdown).toEqual({
          units: 5,
          unit: "seconds",
          perUnitUsd,
        });
        expect(result.rateAsOf).toBe(rateAsOf);
        expect(result.warnings).toEqual([]);
      }
    );
  });

  // The same rule for the families whose page tabs print it beside the Wan
  // 3.0 pair (ac-u8y5xg; pages re-read 2026-09-17): the Seedance 2 trio and
  // Seedance 2.5 on reference_video_urls, MiniMax H3 reference-to-video on
  // reference_video_urls plus its image surcharge, happyhorse/video-edit on
  // its required source clip. Kling 3.0 Omni is pinned as NOT modelled. The
  // EX ids are the requirements' Example Mapping.
  describe("kie input-plus-output duration billing for the other video families", () => {
    const clip = ["https://example.com/clip.mp4"];
    const sevenImages = Array.from(
      { length: 7 },
      (_, index) => `https://example.com/r${index}.png`
    );

    it.each([
      {
        label: "EX-6 seedance-2 720p",
        model: "bytedance/seedance-2",
        input: { resolution: "720p", duration: 5, reference_video_urls: clip },
      },
      {
        label: "EX-10 seedance-2-fast 720p",
        model: "bytedance/seedance-2-fast",
        input: { resolution: "720p", duration: 5, reference_video_urls: clip },
      },
      {
        label: "EX-11 seedance-2-mini 480p",
        model: "bytedance/seedance-2-mini",
        input: { resolution: "480p", duration: 4, reference_video_urls: clip },
      },
      {
        label: "EX-16 seedance-2-5 720p, audio on",
        model: "bytedance/seedance-2-5",
        input: {
          resolution: "720p",
          duration: 6,
          generate_audio: true,
          reference_video_urls: clip,
        },
      },
      {
        label: "EX-21 minimax-h3/reference-to-video 768P",
        model: "minimax-h3/reference-to-video",
        input: { resolution: "768P", duration: 5, reference_video_urls: clip },
      },
    ])("fails $label closed without the input hint", ({ model, input }) => {
      const result = kieEstimate({ model, input: { prompt: "x", ...input } });
      expectInputRuleFailure(result, model);
    });

    it.each([
      {
        label: "EX-7 seedance-2 720p, 5 s output + 10 s of clips",
        model: "bytedance/seedance-2",
        input: { resolution: "720p", duration: 5, reference_video_urls: clip },
        costHints: { inputDurationSeconds: 10 },
        usd: 1.875,
        units: 15,
        perUnitUsd: 0.125,
        rateAsOf: "2026-08-06",
      },
      {
        label: "EX-9 seedance-2 4k, 4 s output + 3 s of clips",
        model: "bytedance/seedance-2",
        input: { resolution: "4k", duration: 4, reference_video_urls: clip },
        costHints: { inputDurationSeconds: 3 },
        usd: 4.48,
        units: 7,
        perUnitUsd: 0.64,
        rateAsOf: "2026-08-06",
      },
      {
        label: "EX-10 seedance-2-fast 720p, 5 s output + 5 s of clips",
        model: "bytedance/seedance-2-fast",
        input: { resolution: "720p", duration: 5, reference_video_urls: clip },
        costHints: { inputDurationSeconds: 5 },
        usd: 0.75,
        units: 10,
        perUnitUsd: 0.075,
        rateAsOf: "2026-08-11",
      },
      {
        label: "EX-11 seedance-2-mini 480p, 4 s output + 4 s of clips",
        model: "bytedance/seedance-2-mini",
        input: { resolution: "480p", duration: 4, reference_video_urls: clip },
        costHints: { inputDurationSeconds: 4 },
        usd: 0.096,
        units: 8,
        perUnitUsd: 0.012,
        rateAsOf: "2026-08-11",
      },
      {
        label: "EX-17 seedance-2-5 720p, 6 s output + 6 s of clips, audio on",
        model: "bytedance/seedance-2-5",
        input: {
          resolution: "720p",
          duration: 6,
          generate_audio: true,
          reference_video_urls: clip,
        },
        costHints: { inputDurationSeconds: 6 },
        usd: 2.28,
        units: 12,
        perUnitUsd: 0.19,
        rateAsOf: "2026-11-19",
      },
      {
        label:
          "EX-22 minimax-h3/reference-to-video 2K, 6 s output + 4 s of clips",
        model: "minimax-h3/reference-to-video",
        input: { resolution: "2K", duration: 6, reference_video_urls: clip },
        costHints: { inputDurationSeconds: 4 },
        usd: 0.65,
        units: 10,
        perUnitUsd: 0.065,
        rateAsOf: "2026-09-11",
      },
    ])(
      "prices $label",
      ({ model, input, costHints, usd, units, perUnitUsd, rateAsOf }) => {
        const result = kieEstimate(
          { model, input: { prompt: "x", ...input } },
          { costHints }
        );
        expect(result.usd).toBeCloseTo(usd, 10);
        expect(result.breakdown).toEqual({
          units,
          unit: "seconds",
          perUnitUsd,
        });
        expect(result.rateAsOf).toBe(rateAsOf);
        expect(result.warnings).toEqual([]);
      }
    );

    // EX-23: the MiniMax image surcharge still applies beside a hinted clip.
    it("adds the MiniMax H3 image surcharge beside a hinted reference clip (EX-23)", () => {
      const result = kieEstimate(
        {
          model: "minimax-h3/reference-to-video",
          input: {
            prompt: "x",
            resolution: "2K",
            duration: 6,
            reference_video_urls: clip,
            reference_image_urls: sevenImages,
          },
        },
        { costHints: { inputDurationSeconds: 4 } }
      );
      expect(result.usd).toBeCloseTo(0.69, 10);
      expect(result.breakdown).toEqual({
        units: 10,
        unit: "seconds",
        perUnitUsd: 0.065,
        extraUsd: 0.04,
      });
      expect(result.warnings).toEqual([]);
    });

    // EX-12 / EX-25: a reference_video_urls that is not an array fails closed
    // naming the field and the hint instead of pricing the no-video column
    // (seedance-2) or the generic extra-charge warning (MiniMax H3).
    it.each([
      {
        model: "bytedance/seedance-2",
        input: {
          resolution: "720p",
          duration: 5,
          reference_video_urls: "https://example.com/clip.mp4",
        },
      },
      {
        model: "minimax-h3/reference-to-video",
        input: { resolution: "768P", duration: 5, reference_video_urls: "x" },
      },
    ])(
      "fails a $model request closed when reference_video_urls is not an array",
      ({ model, input }) => {
        const result = kieEstimate({ model, input: { prompt: "x", ...input } });
        expectInputRuleFailure(result, model);
        expect(result.warnings[0]).toContain("is not an array");
      }
    );

    // EX-8, EX-13, EX-14, EX-15, EX-18, EX-24: no video input, so the estimate
    // is byte-identical with and without the hint — including Seedance 2.5's
    // audio flag, which selects no rate on the video-input axis, and its
    // recorded 480p shape (112 credits = 4 s x $0.14).
    it.each([
      {
        label: "EX-8 seedance-2 720p first-frame",
        model: "bytedance/seedance-2",
        input: {
          resolution: "720p",
          duration: 5,
          first_frame_url: "https://example.com/x.jpg",
        },
        usd: 1.025,
        units: 5,
        perUnitUsd: 0.205,
      },
      {
        label: "EX-13 seedance-2 720p, empty reference_video_urls",
        model: "bytedance/seedance-2",
        input: { resolution: "720p", duration: 5, reference_video_urls: [] },
        usd: 1.025,
        units: 5,
        perUnitUsd: 0.205,
      },
      {
        label: "EX-14 seedance-2-5 720p, generate_audio omitted",
        model: "bytedance/seedance-2-5",
        input: { resolution: "720p", duration: 6 },
        usd: 1.89,
        units: 6,
        perUnitUsd: 0.315,
      },
      {
        label: "EX-15 seedance-2-5 720p, generate_audio false",
        model: "bytedance/seedance-2-5",
        input: { resolution: "720p", duration: 6, generate_audio: false },
        usd: 1.89,
        units: 6,
        perUnitUsd: 0.315,
      },
      {
        label: "EX-18 seedance-2-5 480p, 4 s, audio off (the recorded shape)",
        model: "bytedance/seedance-2-5",
        input: { resolution: "480p", duration: 4, generate_audio: false },
        usd: 0.56,
        units: 4,
        perUnitUsd: 0.14,
      },
      {
        label: "EX-24 minimax-h3/reference-to-video 2K, seven images, no video",
        model: "minimax-h3/reference-to-video",
        input: {
          resolution: "2K",
          duration: 6,
          reference_image_urls: sevenImages,
        },
        usd: 0.43,
        units: 6,
        perUnitUsd: 0.065,
        extraUsd: 0.04,
      },
    ])(
      "keeps $label unchanged with and without the hint",
      ({ model, input, usd, units, perUnitUsd, extraUsd }) => {
        for (const extra of [{}, { costHints: { inputDurationSeconds: 10 } }]) {
          const result = kieEstimate(
            { model, input: { prompt: "x", ...input } },
            extra
          );
          expect(result.usd).toBeCloseTo(usd, 10);
          expect(result.breakdown).toEqual({
            units,
            unit: "seconds",
            perUnitUsd,
            ...(extraUsd === undefined ? {} : { extraUsd }),
          });
          expect(result.warnings).toEqual([]);
        }
      }
    );

    // Seedance 2.5's -1 sentinel with clips needs both hints, like Wan's EX-8.
    it("prices Seedance 2.5's -1 sentinel with clips only from both hints", () => {
      const request = {
        model: "bytedance/seedance-2-5",
        input: {
          prompt: "x",
          resolution: "720p",
          duration: -1,
          reference_video_urls: clip,
        },
      };

      const noOutput = kieEstimate(request, {
        costHints: { inputDurationSeconds: 4 },
      });
      expect(noOutput.usd).toBe(0);
      expect(noOutput.warnings).toHaveLength(1);
      expect(noOutput.warnings[0]).toContain("could not derive units");
      expect(noOutput.warnings[0]).not.toContain("inputDurationSeconds");

      expectInputRuleFailure(
        kieEstimate(request, { costHints: { durationSeconds: 6 } }),
        "bytedance/seedance-2-5"
      );

      const both = kieEstimate(request, {
        costHints: { durationSeconds: 6, inputDurationSeconds: 4 },
      });
      expect(both.usd).toBeCloseTo(10 * 0.19, 10);
      expect(both.breakdown).toEqual({
        units: 10,
        unit: "seconds",
        perUnitUsd: 0.19,
      });
      expect(both.warnings).toEqual([]);
    });

    // Seedance 2.0 Mini's -1 with clips: the page bills (total
    // reference-video duration + output duration) at the lower video rate,
    // and with -1 only the output side comes from costHints.durationSeconds.
    it("prices Seedance 2.0 Mini's -1 sentinel with clips only from both hints", () => {
      const request = {
        model: "bytedance/seedance-2-mini",
        input: {
          prompt: "x",
          resolution: "480p",
          duration: -1,
          reference_video_urls: clip,
        },
      };

      const noOutput = kieEstimate(request, {
        costHints: { inputDurationSeconds: 4 },
      });
      expect(noOutput.usd).toBe(0);
      expect(noOutput.warnings).toHaveLength(1);
      expect(noOutput.warnings[0]).toContain("could not derive units");
      expect(noOutput.warnings[0]).not.toContain("inputDurationSeconds");

      expectInputRuleFailure(
        kieEstimate(request, { costHints: { durationSeconds: 6 } }),
        "bytedance/seedance-2-mini"
      );

      const both = kieEstimate(request, {
        costHints: { durationSeconds: 6, inputDurationSeconds: 4 },
      });
      expect(both.usd).toBeCloseTo(10 * 0.012, 10);
      expect(both.breakdown).toEqual({
        units: 10,
        unit: "seconds",
        perUnitUsd: 0.012,
      });
      expect(both.warnings).toEqual([]);
    });

    // Hint validity, pinned on one array-field family: zero, negative and
    // non-numeric values count as absent, so the request fails closed.
    it.each([{ hint: 0 }, { hint: -3 }, { hint: "10" }])(
      "treats an inputDurationSeconds of $hint as absent for seedance-2",
      ({ hint }) => {
        const result = kieEstimate(
          {
            model: "bytedance/seedance-2",
            input: {
              prompt: "x",
              resolution: "720p",
              duration: 5,
              reference_video_urls: clip,
            },
          },
          { costHints: { inputDurationSeconds: hint } as unknown as CostHints }
        );
        expectInputRuleFailure(result, "bytedance/seedance-2");
      }
    );

    // happyhorse/video-edit bills the full input plus up to 15 s of output.
    // inputDurationSeconds overrides only the input side.
    it.each([
      {
        label: "EX-1 720p, durationSeconds 6",
        input: { resolution: "720p" },
        costHints: { durationSeconds: 6 },
        usd: 1.68,
        units: 12,
        perUnitUsd: 0.14,
      },
      {
        label: "EX-2 1080p, deprecated top-level duration 8",
        input: { resolution: "1080p" },
        topLevel: { duration: 8 },
        usd: 3.84,
        units: 16,
        perUnitUsd: 0.24,
      },
      {
        label: "EX-3 720p, durationSeconds 6 + inputDurationSeconds 10",
        input: { resolution: "720p" },
        costHints: { durationSeconds: 6, inputDurationSeconds: 10 },
        usd: 2.24,
        units: 16,
        perUnitUsd: 0.14,
      },
      {
        label: "720p, 15 s at the edit limit",
        input: { resolution: "720p" },
        costHints: { durationSeconds: 15 },
        usd: 4.2,
        units: 30,
        perUnitUsd: 0.14,
      },
      {
        label: "720p, 16 s just above the edit limit",
        input: { resolution: "720p" },
        costHints: { durationSeconds: 16 },
        usd: 4.34,
        units: 31,
        perUnitUsd: 0.14,
      },
      {
        label: "720p, 60 s source",
        input: { resolution: "720p" },
        costHints: { durationSeconds: 60 },
        usd: 10.5,
        units: 75,
        perUnitUsd: 0.14,
      },
      {
        label: "1080p, 60 s source",
        input: { resolution: "1080p" },
        costHints: { durationSeconds: 60 },
        usd: 18,
        units: 75,
        perUnitUsd: 0.24,
      },
      {
        label: "720p, durationSeconds 60 + inputDurationSeconds 30",
        input: { resolution: "720p" },
        costHints: { durationSeconds: 60, inputDurationSeconds: 30 },
        usd: 6.3,
        units: 45,
        perUnitUsd: 0.14,
      },
    ])(
      "prices happyhorse/video-edit $label on input + output seconds",
      ({ input, costHints, topLevel, usd, units, perUnitUsd }) => {
        const result = kieEstimate(
          {
            model: "happyhorse/video-edit",
            input: {
              prompt: "x",
              video_url: "https://example.com/in.mp4",
              ...input,
            },
            ...(topLevel ?? {}),
          },
          costHints ? { costHints } : {}
        );
        expect(result.usd).toBeCloseTo(usd, 10);
        expect(result.breakdown).toEqual({
          units,
          unit: "seconds",
          perUnitUsd,
        });
        expect(result.rateAsOf).toBe("2026-08-06");
        expect(result.warnings).toEqual([]);
      }
    );

    // EX-4 / EX-5: with no output length the generic warning stays, whether
    // or not an input hint is present.
    it.each([
      { label: "EX-4 no hint", costHints: undefined },
      {
        label: "EX-5 inputDurationSeconds only",
        costHints: { inputDurationSeconds: 6 },
      },
    ])(
      "keeps happyhorse/video-edit's generic warning for $label",
      ({ costHints }) => {
        const result = kieEstimate(
          {
            model: "happyhorse/video-edit",
            input: {
              prompt: "x",
              video_url: "https://example.com/in.mp4",
              resolution: "720p",
            },
          },
          costHints ? { costHints } : {}
        );
        expect(result.usd).toBe(0);
        expect(result.breakdown).toEqual({});
        expect(result.warnings).toHaveLength(1);
        expect(result.warnings[0]).toContain("could not derive units");
        expect(result.warnings[0]).toContain("costHints.durationSeconds");
        expect(result.warnings[0]).not.toContain("inputDurationSeconds");
      }
    );

    // REQ-005: the sibling MiniMax keys share the builder but their schemas
    // carry no reference_video_urls, so every parsed payload is unchanged.
    it.each([
      {
        model: "minimax-h3/text-to-video",
        schema: MiniMaxH3TextToVideoRequestSchema,
        input: {
          prompt: "x",
          aspect_ratio: "16:9",
          duration: 5,
          resolution: "768P",
        },
        perUnitUsd: 0.04,
      },
      {
        model: "minimax-h3/image-to-video",
        schema: MiniMaxH3ImageToVideoRequestSchema,
        input: {
          prompt: "x",
          first_frame_url: "https://example.com/a.png",
          duration: 5,
          resolution: "2K",
        },
        perUnitUsd: 0.065,
      },
    ])(
      "leaves $model on output seconds with or without the hint",
      ({ model, schema, input, perUnitUsd }) => {
        const parsed = schema.safeParse({ model, input });
        expect(parsed.success).toBe(true);
        if (!parsed.success) return;
        for (const extra of [{}, { costHints: { inputDurationSeconds: 5 } }]) {
          const result = kieEstimate(parsed.data, extra);
          expect(result.usd).toBeCloseTo(5 * perUnitUsd, 10);
          expect(result.breakdown).toEqual({
            units: 5,
            unit: "seconds",
            perUnitUsd,
          });
          expect(result.warnings).toEqual([]);
        }
      }
    );

    // REQ-006 / EX-26 / EX-27: Kling 3.0 Omni is not modelled. Its page tabs
    // print no input-duration rule, and the committed transformation
    // recording (kling-30-omni-transformation_2355785254) billed 100 credits
    // = 5 s x 20 credits/s for a 5-second source clip, where the rule would
    // bill 200; the text-to-video fixture that produced that clip billed 70 =
    // 5 s x 14. Those are the rates before the 2026-11-05 reprice; the shape is
    // what this pins. A later change here is a deliberate one.
    it.each([
      {
        model: "kling-3.0-omni/reference-to-video",
        input: {
          resolution: "720p",
          duration: 5,
          video_urls: clip,
          audio: false,
        },
      },
      {
        model: "kling-3.0-omni/transformation",
        input: { resolution: "720p", duration: 5, video_urls: clip },
      },
    ])(
      "leaves kling-3.0-omni unmodelled: $model bills output seconds at the video-input tier and ignores inputDurationSeconds",
      ({ model, input }) => {
        for (const extra of [{}, { costHints: { inputDurationSeconds: 5 } }]) {
          const result = kieEstimate(
            { model, input: { prompt: "x", ...input } },
            extra
          );
          expect(result.usd).toBeCloseTo(0.5675, 10);
          expect(result.breakdown).toEqual({
            units: 5,
            unit: "seconds",
            perUnitUsd: 0.1135,
          });
          expect(result.rateAsOf).toBe("2026-11-05");
          expect(result.warnings).toEqual([]);
        }
      }
    );

    // EX-28: the recorded transformation shape (duration omitted) keeps the
    // generic warning; the input hint neither prices it nor renames it.
    it("keeps kling-3.0-omni/transformation's omitted duration on the generic warning (EX-28)", () => {
      const result = kieEstimate(
        {
          model: "kling-3.0-omni/transformation",
          input: { prompt: "x", resolution: "720p", video_urls: clip },
        },
        { costHints: { inputDurationSeconds: 5 } }
      );
      expect(result.usd).toBe(0);
      expect(result.breakdown).toEqual({});
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toContain("could not derive units");
      expect(result.warnings[0]).not.toContain("inputDurationSeconds");
    });

    // REQ-007: no rate, asOf or source URL moved on the six modelled keys.
    it.each([
      {
        model: "bytedance/seedance-2",
        rates: {
          "480p|video": 0.0575,
          "480p|no-video": 0.095,
          "720p|video": 0.125,
          "720p|no-video": 0.205,
          "1080p|video": 0.31,
          "1080p|no-video": 0.51,
          "4k|video": 0.64,
          "4k|no-video": 1.04,
        },
        source: {
          url: "https://kie.ai/seedance-2-0?model=bytedance%2Fseedance-2",
          asOf: "2026-08-06",
        },
      },
      {
        model: "bytedance/seedance-2-fast",
        rates: {
          "480p|video": 0.034,
          "480p|no-video": 0.059,
          "720p|video": 0.075,
          "720p|no-video": 0.124,
        },
        source: {
          url: "https://kie.ai/seedance-2-0?model=bytedance%2Fseedance-2-fast",
          asOf: "2026-08-11",
        },
      },
      {
        model: "bytedance/seedance-2-mini",
        rates: {
          "480p|video": 0.012,
          "480p|no-video": 0.019,
          "720p|video": 0.025,
          "720p|no-video": 0.041,
        },
        source: { url: "https://kie.ai/seedance-2-0-mini", asOf: "2026-08-11" },
      },
      {
        model: "bytedance/seedance-2-5",
        rates: {
          "480p|video": 0.085,
          "480p|no-video": 0.14,
          "720p|video": 0.19,
          "720p|no-video": 0.315,
          "1080p|video": 0.475,
          "1080p|no-video": 0.79,
          "4k|video": 0.775,
          "4k|no-video": 1.255,
        },
        source: { url: "https://kie.ai/seedance-2-5", asOf: "2026-11-19" },
      },
      {
        model: "minimax-h3/reference-to-video",
        rates: { "768P": 0.04, "2K": 0.065 },
        source: {
          url: "https://kie.ai/minimax-h3?model=minimax-h3%2Freference-to-video",
          asOf: "2026-09-11",
        },
      },
      {
        model: "happyhorse/video-edit",
        rates: { "720p": 0.14, "1080p": 0.24 },
        source: {
          url: "https://kie.ai/happyhorse-1-0?model=happyhorse%2Fvideo-edit",
          asOf: "2026-08-06",
        },
      },
    ])(
      "keeps $model's rates and source unchanged",
      ({ model, rates, source }) => {
        const entry = PRICING.kie[model];
        expect(entry.kind).toBe("perUnit");
        if (entry.kind !== "perUnit") return;
        expect(entry.rates).toEqual(rates);
        expect(entry.source).toEqual(source);
      }
    );
  });

  // One representative payload per priced model, each routed through the
  // shipped schema first so the USD figure is evidence about the SDK's own
  // output rather than about a literal written to match the table.
  it("prices a text-to-video turbo clip off the schema's 720p default", () => {
    const parsed = Wan22A14bTextToVideoTurboRequestSchema.safeParse({
      model: "wan/2-2-a14b-text-to-video-turbo",
      input: { prompt: "a hot air balloon over the ice fields" },
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.input.resolution).toBe("720p");

    const result = kieEstimate(parsed.data);

    expect(result.usd).toBeCloseTo(0.4, 10);
    expect(result.breakdown).toEqual({
      units: 1,
      unit: "generations",
      perUnitUsd: 0.4,
    });
    expect(result.warnings).toEqual([]);
  });

  it("prices an image-to-video turbo clip at the 480p cell", () => {
    const parsed = Wan22A14bImageToVideoTurboRequestSchema.safeParse({
      model: "wan/2-2-a14b-image-to-video-turbo",
      input: {
        image_url: "https://example.com/still.png",
        prompt: "the camera pushes in",
        resolution: "480p",
      },
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const result = kieEstimate(parsed.data);

    expect(result.usd).toBeCloseTo(0.2, 10);
    expect(result.breakdown.perUnitUsd).toBe(0.2);
    expect(result.warnings).toEqual([]);
  });

  // The per-video basis, pinned the way veo's is: these two bill one fixed ~5s
  // clip, so a declared length must not scale the price no matter its value.
  it.each([undefined, 3, 5, 30])(
    "keeps the turbo pair at one generation with costHints.durationSeconds=%s",
    (durationSeconds) => {
      const result = kieEstimate(
        {
          model: "wan/2-2-a14b-text-to-video-turbo",
          input: { prompt: "x", resolution: "720p" },
        },
        durationSeconds === undefined
          ? {}
          : { costHints: { durationSeconds } as CostHints }
      );

      expect(result.usd).toBeCloseTo(0.4, 10);
      expect(result.breakdown.units).toBe(1);
    }
  );

  // kie publishes a 580p turbo cell at $0.30 per video, and it is deliberately
  // absent from the table: the docs fragment and the shipped schema both
  // enumerate `resolution` as 480p|720p, so no payload the SDK accepts can
  // reach that row. Both halves are pinned so a future enum widening trips
  // here rather than silently pricing at the 720p cell.
  it("leaves the unreachable 580p turbo cell unpriced", () => {
    expect(
      Wan22A14bTextToVideoTurboRequestSchema.safeParse({
        model: "wan/2-2-a14b-text-to-video-turbo",
        input: { prompt: "x", resolution: "580p" },
      }).success
    ).toBe(false);

    for (const model of [
      "wan/2-2-a14b-text-to-video-turbo",
      "wan/2-2-a14b-image-to-video-turbo",
    ]) {
      const entry = PRICING.kie[model];
      expect(entry.kind, model).toBe("perUnit");
      if (entry.kind !== "perUnit") return;

      expect(Object.keys(entry.rates).sort(), model).toEqual(["480p", "720p"]);
    }
  });

  it("prices speech-to-video per second off the schema's 480p default", () => {
    const parsed = Wan22A14bSpeechToVideoTurboRequestSchema.safeParse({
      model: "wan/2-2-a14b-speech-to-video-turbo",
      input: {
        prompt: "a newsreader delivers the segment",
        image_url: "https://example.com/anchor.png",
        audio_url: "https://example.com/vo.mp3",
      },
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.input.resolution).toBe("480p");
    // 80 frames / 16 fps = 5s of output. The estimator derives this directly
    // from the parsed wire payload; no cost hint is needed.
    expect(parsed.data.input.num_frames).toBe(80);
    expect(parsed.data.input.frames_per_second).toBe(16);

    const result = kieEstimate(parsed.data);

    expect(result.usd).toBeCloseTo(0.3, 10); // 5 * 0.06
    expect(result.breakdown).toEqual({
      units: 5,
      unit: "seconds",
      perUnitUsd: 0.06,
    });
    expect(result.warnings).toEqual([]);
  });

  it("prices speech-to-video at the 720p cell", () => {
    const result = kieEstimate({
      model: "wan/2-2-a14b-speech-to-video-turbo",
      input: {
        prompt: "x",
        image_url: "https://example.com/a.png",
        audio_url: "https://example.com/a.mp3",
        num_frames: 120,
        frames_per_second: 20,
        resolution: "720p",
      },
    });

    expect(result.usd).toBeCloseTo(0.72, 10); // 120 / 20 * 0.12
    expect(result.breakdown).toEqual({
      units: 6,
      unit: "seconds",
      perUnitUsd: 0.12,
    });
  });

  it("derives speech-to-video duration from non-default frames and FPS", () => {
    const result = kieEstimate({
      model: "wan/2-2-a14b-speech-to-video-turbo",
      input: {
        prompt: "x",
        image_url: "https://example.com/a.png",
        audio_url: "https://example.com/a.mp3",
        num_frames: 90,
        frames_per_second: 30,
        resolution: "580p",
      },
    });

    expect(result.usd).toBeCloseTo(0.27, 10); // 90 / 30 * 0.09
    expect(result.breakdown).toEqual({
      units: 3,
      unit: "seconds",
      perUnitUsd: 0.09,
    });
  });

  it("prices animate-move per second off the schema's 480p default", () => {
    const parsed = Wan22AnimateMoveRequestSchema.safeParse({
      model: "wan/2-2-animate-move",
      input: {
        video_url: "https://example.com/drive.mp4",
        image_url: "https://example.com/subject.png",
      },
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.input.resolution).toBe("480p");

    const result = kieEstimate(parsed.data, {
      costHints: { durationSeconds: 8 },
    });

    expect(result.usd).toBeCloseTo(0.24, 10); // 8 * 0.03
    expect(result.breakdown.unit).toBe("seconds");
    expect(result.warnings).toEqual([]);
  });

  it("prices animate-replace at the 580p and 720p cells", () => {
    const parsed = Wan22AnimateReplaceRequestSchema.safeParse({
      model: "wan/2-2-animate-replace",
      input: {
        video_url: "https://example.com/drive.mp4",
        image_url: "https://example.com/subject.png",
        resolution: "580p",
      },
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const at580 = kieEstimate(parsed.data, {
      costHints: { durationSeconds: 8 },
    });
    expect(at580.usd).toBeCloseTo(0.38, 10); // 8 * 0.0475

    const at720 = kieEstimate(
      {
        ...parsed.data,
        input: { ...parsed.data.input, resolution: "720p" },
      },
      { costHints: { durationSeconds: 8 } }
    );
    expect(at720.usd).toBeCloseTo(0.5, 10); // 8 * 0.0625
  });

  // Animate inherits its driving-video length and still requires the hint.
  it.each(["wan/2-2-animate-move", "wan/2-2-animate-replace"])(
    "fails %s when no duration is declared",
    (model) => {
      const result = kieEstimate({ model, input: { resolution: "480p" } });

      expect(result.usd).toBe(0);
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toContain("costHints.durationSeconds");
    }
  );

  it.each([
    { duration: "5", resolution: "720p", usd: 0.3 },
    { duration: "5", resolution: "1080p", usd: 0.5 },
    { duration: "10", resolution: "720p", usd: 0.6 },
    { duration: "10", resolution: "1080p", usd: 1 },
  ])(
    "prices wan 2.5 text-to-video $duration s at $resolution as $usd",
    ({ duration, resolution, usd }) => {
      const parsed = Wan25TextToVideoRequestSchema.safeParse({
        model: "wan/2-5-text-to-video",
        input: { prompt: "a kite over the harbour", duration, resolution },
      });

      expect(parsed.success).toBe(true);
      if (!parsed.success) return;

      const result = kieEstimate(parsed.data);

      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.breakdown).toEqual({
        units: 1,
        unit: "generations",
        perUnitUsd: usd,
      });
      expect(result.warnings).toEqual([]);
    }
  );

  it("prices wan 2.5 image-to-video off its own published cells", () => {
    const parsed = Wan25ImageToVideoRequestSchema.safeParse({
      model: "wan/2-5-image-to-video",
      input: {
        prompt: "the sails fill",
        image_url: "https://example.com/boat.png",
        duration: "10",
        resolution: "1080p",
      },
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const result = kieEstimate(parsed.data);

    expect(result.usd).toBeCloseTo(1, 10);
    expect(result.breakdown.perUnitUsd).toBe(1);
    expect(result.warnings).toEqual([]);
  });

  // The wan 2.5 duration is a per-video SELECTOR, not a multiplier: 10s costs
  // twice 5s because kie publishes it that way, and units stay at one video.
  it("selects a wan 2.5 rate with duration instead of scaling one", () => {
    const at5 = kieEstimate({
      model: "wan/2-5-text-to-video",
      input: { prompt: "x", duration: "5", resolution: "720p" },
    });

    expect(at5.breakdown.units).toBe(1);
    expect(at5.breakdown.unit).toBe("generations");
    expect(at5.breakdown.perUnitUsd).toBe(0.3);
  });

  // Neither wan 2.5 axis has a documented default — the docs fragments give
  // `resolution` an enum and an *example* of 1080p but no `default:` key, and
  // `duration` is required — so an omitted field must fail loudly rather than
  // quote a tier upstream never named (the kling-2.6 / grok-imagine rule).
  it.each([
    {
      label: "resolution omitted",
      input: { prompt: "x", duration: "5" },
    },
    {
      label: "duration omitted",
      input: { prompt: "x", resolution: "720p" },
    },
    { label: "both omitted", input: { prompt: "x" } },
  ])("fails wan 2.5 with $label", ({ input }) => {
    const result = kieEstimate({ model: "wan/2-5-text-to-video", input });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("missing required selector(s)");
  });

  // Both resolutions and all three durations, each routed through the shipped
  // schema first so the USD figure is evidence about the SDK's own output.
  // 1080p is not a fixed multiple of 720p here — 5s is 1.493x and 15s is 1.5x —
  // which is why every cell is listed rather than derived from a tier.
  it.each([
    { duration: "5", resolution: "720p", usd: 0.35 },
    { duration: "5", resolution: "1080p", usd: 0.525 },
    { duration: "10", resolution: "720p", usd: 0.7 },
    { duration: "10", resolution: "1080p", usd: 1.05 },
    { duration: "15", resolution: "720p", usd: 1.05 },
    { duration: "15", resolution: "1080p", usd: 1.575 },
  ])(
    "prices wan 2.6 text-to-video $duration s at $resolution as $usd",
    ({ duration, resolution, usd }) => {
      const parsed = Wan26TextToVideoRequestSchema.safeParse({
        model: "wan/2-6-text-to-video",
        input: { prompt: "a kite over the harbour", duration, resolution },
      });

      expect(parsed.success).toBe(true);
      if (!parsed.success) return;

      const result = kieEstimate(parsed.data);

      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.breakdown).toEqual({
        units: 1,
        unit: "generations",
        perUnitUsd: usd,
      });
      expect(result.warnings).toEqual([]);
    }
  );

  it("prices wan 2.6 image-to-video at its top 15s/1080p cell", () => {
    const parsed = Wan26ImageToVideoRequestSchema.safeParse({
      model: "wan/2-6-image-to-video",
      input: {
        prompt: "the sails fill",
        image_urls: ["https://example.com/boat.png"],
        duration: "15",
        resolution: "1080p",
      },
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const result = kieEstimate(parsed.data);

    expect(result.usd).toBeCloseTo(1.575, 10);
    expect(result.breakdown.perUnitUsd).toBe(1.575);
    expect(result.warnings).toEqual([]);
  });

  // The opposite of the wan 2.5 rule directly above: all five wan 2.6 schemas
  // document `duration` default "5" and `resolution` default "1080p", so an
  // omitted field prices the documented row instead of failing. The schema
  // fills both in, and the pricing entry's own defaults keep a raw payload —
  // one that never went through the schema — landing on the same cell.
  it.each([
    { label: "the schema's applied defaults", viaSchema: true },
    { label: "a raw payload naming neither field", viaSchema: false },
  ])("prices wan 2.6 5s/1080p from $label", ({ viaSchema }) => {
    const input = { prompt: "a still lake at dawn" };
    const parsed = Wan26TextToVideoRequestSchema.safeParse({
      model: "wan/2-6-text-to-video",
      input,
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.input.duration).toBe("5");
    expect(parsed.data.input.resolution).toBe("1080p");

    const result = kieEstimate(
      viaSchema ? parsed.data : { model: "wan/2-6-text-to-video", input }
    );

    expect(result.usd).toBeCloseTo(0.525, 10);
    expect(result.breakdown.perUnitUsd).toBe(0.525);
    expect(result.warnings).toEqual([]);
  });

  // The duration asymmetry, from both ends: the schema rejects 15s for
  // video-to-video, and even if a raw payload smuggles it past the SDK the
  // table has no cell to price it with.
  it("has no wan 2.6 video-to-video rate at a duration its schema rejects", () => {
    expect(
      Wan26VideoToVideoRequestSchema.safeParse({
        model: "wan/2-6-video-to-video",
        input: {
          prompt: "restyle the clip as neon noir",
          video_urls: ["https://example.com/source.mp4"],
          duration: "15",
        },
      }).success
    ).toBe(false);

    const result = kieEstimate({
      model: "wan/2-6-video-to-video",
      input: {
        prompt: "restyle the clip as neon noir",
        video_urls: ["https://example.com/source.mp4"],
        duration: "15",
        resolution: "1080p",
      },
    });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("no rate for variant '15|1080p'");
  });
});

describe("kie Kling reprice of 2026-11-05 (ac-6jp17g)", () => {
  it.each([
    "kling-3.0/video",
    "kling-3.0/motion-control",
    "kling-3.0-omni/text-to-video",
    "kling-3.0-omni/image-to-video",
    "kling-3.0-omni/reference-to-video",
    "kling-3.0-omni/transformation",
    "kling/v3-turbo-image-to-video",
    "kling/v3-turbo-text-to-video",
    "kling-2.6/text-to-video",
    "kling-2.6/image-to-video",
    "kling-2.6/motion-control",
    "kling/ai-avatar-standard",
    "kling/ai-avatar-pro",
    "kling/v2-5-turbo-text-to-video-pro",
    "kling/v2-5-turbo-image-to-video-pro",
    "kling/v2-1-standard",
    "kling/v2-1-pro",
    "kling/v2-1-master-text-to-video",
    "kling/v2-1-master-image-to-video",
  ])("stamps %s with the date KIE repriced it", (model) => {
    expect(PRICING.kie[model].source?.asOf).toBe("2026-11-05");
  });
});

describe("kie Kling 3.0 Omni pricing (REQ-010)", () => {
  it.each([
    {
      model: "kling-3.0-omni/text-to-video",
      resolution: "720p",
      audio: false,
      rate: 0.0755,
    },
    {
      model: "kling-3.0-omni/text-to-video",
      resolution: "720p",
      audio: true,
      rate: 0.101,
    },
    {
      model: "kling-3.0-omni/text-to-video",
      resolution: "1080p",
      audio: false,
      rate: 0.101,
    },
    {
      model: "kling-3.0-omni/text-to-video",
      resolution: "1080p",
      audio: true,
      rate: 0.126,
    },
    {
      model: "kling-3.0-omni/text-to-video",
      resolution: "4k",
      audio: false,
      rate: 0.3775,
    },
    {
      model: "kling-3.0-omni/text-to-video",
      resolution: "4k",
      audio: true,
      rate: 0.3775,
    },
    {
      model: "kling-3.0-omni/image-to-video",
      resolution: "720p",
      audio: false,
      rate: 0.0755,
    },
    {
      model: "kling-3.0-omni/image-to-video",
      resolution: "720p",
      audio: true,
      rate: 0.101,
    },
    {
      model: "kling-3.0-omni/image-to-video",
      resolution: "1080p",
      audio: false,
      rate: 0.101,
    },
    {
      model: "kling-3.0-omni/image-to-video",
      resolution: "1080p",
      audio: true,
      rate: 0.126,
    },
    {
      model: "kling-3.0-omni/image-to-video",
      resolution: "4k",
      audio: false,
      rate: 0.3775,
    },
    {
      model: "kling-3.0-omni/image-to-video",
      resolution: "4k",
      audio: true,
      rate: 0.3775,
    },
  ])(
    "prices $model at $resolution with audio=$audio",
    ({ model, resolution, audio, rate }) => {
      const result = kieEstimate({
        model,
        input: { prompt: "x", duration: 5, resolution, audio },
      });

      expect(result.breakdown).toEqual({
        units: 5,
        unit: "seconds",
        perUnitUsd: rate,
      });
      expect(result.usd).toBeCloseTo(rate * 5, 10);
      expect(result.warnings).toEqual([]);
    }
  );

  it.each([
    { resolution: "720p", mode: "silent", rate: 0.0755 },
    { resolution: "720p", mode: "audio", rate: 0.101 },
    { resolution: "720p", mode: "video", rate: 0.1135 },
    { resolution: "1080p", mode: "silent", rate: 0.101 },
    { resolution: "1080p", mode: "audio", rate: 0.126 },
    { resolution: "1080p", mode: "video", rate: 0.151 },
    { resolution: "4k", mode: "silent", rate: 0.3775 },
    { resolution: "4k", mode: "audio", rate: 0.3775 },
    { resolution: "4k", mode: "video", rate: 0.3775 },
  ])(
    "prices reference-to-video at $resolution in $mode mode",
    ({ resolution, mode, rate }) => {
      const result = kieEstimate({
        model: "kling-3.0-omni/reference-to-video",
        input: {
          prompt: "x",
          duration: 5,
          resolution,
          audio: mode === "audio",
          ...(mode === "video"
            ? { video_urls: ["https://example.com/reference.mp4"] }
            : {}),
        },
      });

      expect(result.breakdown.perUnitUsd).toBe(rate);
      expect(result.usd).toBeCloseTo(rate * 5, 10);
      expect(result.warnings).toEqual([]);
    }
  );

  it.each([
    { resolution: "720p", rate: 0.1135 },
    { resolution: "1080p", rate: 0.151 },
    { resolution: "4k", rate: 0.3775 },
  ])("prices transformation at $resolution", ({ resolution, rate }) => {
    const result = kieEstimate({
      model: "kling-3.0-omni/transformation",
      input: {
        prompt: "x",
        video_urls: ["https://example.com/source.mp4"],
        duration: 5,
        resolution,
      },
    });

    expect(result.breakdown.perUnitUsd).toBe(rate);
    expect(result.usd).toBeCloseTo(rate * 5, 10);
    expect(result.warnings).toEqual([]);
  });

  it.each([
    {
      model: "kling-3.0-omni/text-to-video",
      cells: ["1080p", "1080p|audio", "4k", "4k|audio", "720p", "720p|audio"],
    },
    {
      model: "kling-3.0-omni/image-to-video",
      cells: ["1080p", "1080p|audio", "4k", "4k|audio", "720p", "720p|audio"],
    },
    {
      model: "kling-3.0-omni/reference-to-video",
      cells: [
        "1080p",
        "1080p|audio",
        "1080p|video",
        "4k",
        "4k|audio",
        "4k|video",
        "720p",
        "720p|audio",
        "720p|video",
      ],
    },
    {
      model: "kling-3.0-omni/transformation",
      cells: ["1080p", "4k", "720p"],
    },
  ])("pins $model's published cells", ({ model, cells }) => {
    const entry = PRICING.kie[model];
    expect(entry.kind).toBe("perUnit");
    if (entry.kind !== "perUnit") return;

    expect(Object.keys(entry.rates).sort()).toEqual(cells);
    expect(entry.source).toEqual({
      url: `https://kie.ai/kling-o3?model=${encodeURIComponent(model)}`,
      asOf: "2026-11-05",
    });
  });

  it.each([
    {
      model: "kling-3.0-omni/text-to-video",
      input: { prompt: "x", duration: 5, audio: false },
      rate: 0.0755,
    },
    {
      model: "kling-3.0-omni/image-to-video",
      input: { prompt: "x", duration: 5, audio: true },
      rate: 0.101,
    },
    {
      model: "kling-3.0-omni/reference-to-video",
      input: {
        prompt: "x",
        duration: 5,
        video_urls: ["https://example.com/reference.mp4"],
        audio: false,
      },
      rate: 0.1135,
    },
    {
      model: "kling-3.0-omni/transformation",
      input: {
        prompt: "x",
        duration: 5,
        video_urls: ["https://example.com/source.mp4"],
      },
      rate: 0.1135,
    },
  ])("uses $model's documented 720p fallback", ({ model, input, rate }) => {
    const result = kieEstimate({ model, input });

    expect(result.breakdown.perUnitUsd).toBe(rate);
    expect(result.usd).toBeCloseTo(rate * 5, 10);
    expect(result.warnings).toEqual([]);
  });
});

describe("kie PixVerse V6 pricing", () => {
  const sharedRates = {
    "360p|no-audio": 0.02,
    "360p|audio": 0.028,
    "540p|no-audio": 0.028,
    "540p|audio": 0.036,
    "720p|no-audio": 0.036,
    "720p|audio": 0.048,
    "1080p|no-audio": 0.072,
    "1080p|audio": 0.092,
  };

  // `sharedRates` above is the feed-anchored 2026-08-22 ladder that
  // text-to-video, image-to-video and extend legitimately share, because one
  // feed row set prices all three. Transition has no feed row in any snapshot:
  // its whole authority is the archived 2026-09-22 product-page read
  // (ac-4v9ck1), so its eight cells are written out here rather than aliased to
  // `sharedRates`. The two ladders are equal today by evidence, not by
  // construction, and a feed refresh that moves the shared ladder must fail
  // these pins instead of silently repricing a page that was never re-read.
  const transitionPageRates = {
    "360p|no-audio": 0.02,
    "360p|audio": 0.028,
    "540p|no-audio": 0.028,
    "540p|audio": 0.036,
    "720p|no-audio": 0.036,
    "720p|audio": 0.048,
    "1080p|no-audio": 0.072,
    "1080p|audio": 0.092,
  };

  it.each([
    {
      schema: PixverseV6TextToVideoRequestSchema,
      payload: {
        model: "pixverse-v6/text-to-video" as const,
        input: {
          prompt: "a paper boat crosses a moonlit harbor",
          aspect_ratio: "16:9" as const,
          quality: "720p" as const,
          duration: 5,
          generate_audio_switch: true,
        },
      },
      seconds: 5,
      rate: 0.048,
    },
    {
      schema: PixverseV6ImageToVideoRequestSchema,
      payload: {
        model: "pixverse-v6/image-to-video" as const,
        input: {
          prompt: "the camera follows the cyclist",
          image_urls: ["https://example.com/still.png"],
          quality: "1080p" as const,
          duration: 4,
          generate_audio_switch: false,
        },
      },
      seconds: 4,
      rate: 0.072,
    },
    {
      schema: PixverseV6ExtendRequestSchema,
      payload: {
        model: "pixverse-v6/extend" as const,
        input: {
          prompt: "continue through the tunnel",
          taskId: "parent-task",
          quality: "540p" as const,
          duration: 3,
          generate_audio_switch: true,
        },
      },
      seconds: 3,
      rate: 0.036,
    },
    {
      schema: PixverseV6ReferenceToVideoRequestSchema,
      payload: {
        model: "pixverse-v6/reference-to-video" as const,
        input: {
          prompt: "@hero walks through the garden",
          image_references: [
            {
              image_url: "https://example.com/hero.png",
              ref_name: "hero",
            },
          ],
          aspect_ratio: "16:9" as const,
          quality: "360p" as const,
          duration: 6,
          generate_audio_switch: true,
        },
      },
      seconds: 6,
      rate: 0.028,
    },
    {
      schema: PixverseV6TransitionRequestSchema,
      payload: {
        model: "pixverse-v6/transition" as const,
        input: {
          prompt: "the lantern dissolves into the moon",
          first_frame_image_url: "https://example.com/first.png",
          last_frame_image_url: "https://example.com/last.png",
          quality: "1080p" as const,
          duration: 15,
          generate_audio_switch: true,
        },
      },
      seconds: 15,
      rate: 0.092,
    },
  ])(
    "prices $payload.model from its parsed quality/audio fields",
    ({ schema, payload, seconds, rate }) => {
      const parsed = schema.safeParse(payload);
      expect(parsed.success).toBe(true);
      if (!parsed.success) return;

      const result = kieEstimate(parsed.data);
      expect(result.breakdown).toEqual({
        units: seconds,
        unit: "seconds",
        perUnitUsd: rate,
      });
      expect(result.usd).toBeCloseTo(seconds * rate, 10);
      expect(result.warnings).toEqual([]);
    }
  );

  it("pins every catalog cell and the five priced metadata registrations", () => {
    const expected = {
      "pixverse-v6/text-to-video": {
        rates: sharedRates,
        display: "PixVerse V6",
      },
      "pixverse-v6/image-to-video": {
        rates: sharedRates,
        display: "PixVerse V6",
      },
      "pixverse-v6/extend": {
        rates: sharedRates,
        display: "PixVerse V6 Extend",
      },
      "pixverse-v6/reference-to-video": {
        rates: {
          "360p|no-audio": 0.02,
          "360p|audio": 0.028,
          "540p|no-audio": 0.028,
          "540p|audio": 0.036,
          "720p|no-audio": 0.036,
          "720p|audio": 0.048,
          "1080p|no-audio": 0.072,
          "1080p|audio": 0.092,
        },
        display: "PixVerse V6 Reference",
      },
      "pixverse-v6/transition": {
        rates: transitionPageRates,
        display: "PixVerse V6 Transition",
      },
    };

    for (const [model, { rates, display }] of Object.entries(expected)) {
      expect(PRICING.kie[model]).toMatchObject({
        kind: "perUnit",
        unit: "seconds",
        rates,
      });
      expect((MODEL_SLUGS.kie as Record<string, string>)[model]).toBe("pixv6");
      expect((MODEL_DISPLAY.kie as Record<string, string>)[model]).toBe(
        display
      );
    }
  });

  // The four entries cite the 2026-09-11 feed anchors on the PixVerse V6
  // product page (ac-8a8b42); text-to-video shares image-to-video's deep link
  // because the feed prices both directions on one "Text /Image to Video" row
  // set. Pinning the whole `source` object makes a regression to the POST-only
  // feed endpoint, a wrong tab and an `asOf` drift all fail here. Transition
  // is absent from this block on purpose: it has no feed anchor; its
  // page-sourced citation is pinned separately below (ac-4v9ck1).
  it.each([
    {
      model: "pixverse-v6/text-to-video",
      url: "https://kie.ai/pixverse-v6?model=pixverse-v6%2Fimage-to-video",
      asOf: "2026-08-22",
    },
    {
      model: "pixverse-v6/image-to-video",
      url: "https://kie.ai/pixverse-v6?model=pixverse-v6%2Fimage-to-video",
      asOf: "2026-08-22",
    },
    {
      model: "pixverse-v6/extend",
      url: "https://kie.ai/pixverse-v6?model=pixverse-v6%2Fextend",
      asOf: "2026-08-22",
    },
    {
      model: "pixverse-v6/reference-to-video",
      url: "https://kie.ai/pixverse-v6?model=pixverse-v6%2Freference-to-video",
      asOf: "2026-11-04",
    },
  ])("pins the feed-anchor citation of $model", ({ model, url, asOf }) => {
    expect(PRICING.kie[model].source).toEqual({ url, asOf });
  });

  it("fails closed without a billable duration or required audio selector", () => {
    const template = kieEstimate({
      model: "pixverse-v6/image-to-video",
      input: {
        prompt: "x",
        image_urls: ["https://example.com/still.png"],
        quality: "720p",
        template_id: "effect-1",
      },
    });
    expect(template.usd).toBe(0);
    expect(template.warnings).toHaveLength(1);

    const missingExtendAudio = kieEstimate({
      model: "pixverse-v6/extend",
      input: {
        prompt: "x",
        taskId: "parent-task",
        quality: "720p",
        duration: 5,
      },
    });
    expect(missingExtendAudio.usd).toBe(0);
    expect(missingExtendAudio.warnings).toHaveLength(1);
  });

  // Page-sourced (ac-4v9ck1): no feed row in any snapshot, so the citation is
  // the transition tab itself and `asOf` is the day the implementation stage
  // read the page. `toEqual` over the eight cells and the whole `source`
  // object makes a borrowed extend cell, a wrong tab and an `asOf` drift all
  // fail here. The cells come from `transitionPageRates`, the independent page
  // read, and not from the feed-anchored `sharedRates` they happen to equal, so
  // a feed refresh that moves the shared ladder fails here as well.
  it("prices transition from its page tab under the page-evidence rule", () => {
    const entry = PRICING.kie["pixverse-v6/transition"];
    if (entry.kind !== "perUnit") throw new Error("expected a perUnit entry");
    expect(entry.unit).toBe("seconds");
    expect(entry.rates).toEqual(transitionPageRates);
    expect(entry.source).toEqual({
      url: "https://kie.ai/pixverse-v6?model=pixverse-v6%2Ftransition",
      asOf: "2026-09-22",
    });
  });

  it("fails closed for transition without a quality", () => {
    const result = kieEstimate({
      model: "pixverse-v6/transition",
      input: {
        prompt: "x",
        first_frame_image_url: "https://example.com/first.png",
        last_frame_image_url: "https://example.com/last.png",
        duration: 5,
      },
    });
    expect(result.usd).toBe(0);
    expect(result.breakdown).toEqual({});
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("missing required selector(s)");
    expect(result.warnings[0]).toContain("quality");
  });
});

// ---------------------------------------------------------------------------
// ByteDance Seedream 3.0 / 4.0 and Seedance 1.0, priced from their kie.ai
// product pages (ac-egs1ww). None of the eight ids has a row in any feed
// snapshot; each entry comes from the pricingDesc its page declares, under the
// page-evidence rule in the pricing/kie.ts header, as read on 2026-09-26. OQ-3
// still holds: the "seedream 4.5" page rate keys only the two seedream/4.5-*
// ids, and these ByteDance ids (Seedream 3.0 / 4.0 per docs.kie.ai) never
// borrow it. Every cell is written out here from that page read rather than
// aliased to a feed-anchored ladder (compare `transitionPageRates`), so a
// change on either side fails these pins.
// ---------------------------------------------------------------------------

describe("kie ByteDance page-sourced pricing (ac-egs1ww)", () => {
  const pageRead = "2026-09-26";
  const seedanceProRepriced = "2026-12-25";
  const seedreamV3Rates = { "": 0.0175 };
  const seedreamV4Rates = { "": 0.025 };
  const seedanceLiteRates = { "480p": 0.01, "720p": 0.0225, "1080p": 0.05 };
  const seedanceProRates = { "480p": 0.0231, "720p": 0.0513, "1080p": 0.1163 };
  const seedanceProFastRates = {
    "5|720p": 0.1026,
    "10|720p": 0.2052,
    "5|1080p": 0.23255,
    "10|1080p": 0.4651,
  };
  const still = "https://example.com/still.png";

  it.each([
    {
      model: "bytedance/seedream",
      unit: "images",
      selectors: [],
      rates: seedreamV3Rates,
      url: "https://kie.ai/seedream",
      slug: "sd3",
      display: "Seedream 3",
    },
    {
      model: "bytedance/seedream-v4-edit",
      unit: "images",
      selectors: [],
      rates: seedreamV4Rates,
      url: "https://kie.ai/seedream-api?model=bytedance%2Fseedream-v4-edit",
      slug: "sd4",
      display: "Seedream 4 Edit",
    },
    {
      model: "bytedance/seedream-v4-text-to-image",
      unit: "images",
      selectors: [],
      rates: seedreamV4Rates,
      url: "https://kie.ai/seedream-api?model=bytedance%2Fseedream-v4-text-to-image",
      slug: "sd4",
      display: "Seedream 4",
    },
    {
      model: "bytedance/v1-lite-image-to-video",
      unit: "seconds",
      selectors: ["resolution"],
      rates: seedanceLiteRates,
      url: "https://kie.ai/bytedance/seedance-v1?model=bytedance%2Fv1-lite-image-to-video",
      slug: "sd1l",
      display: "Seedance 1 Lite",
    },
    {
      model: "bytedance/v1-lite-text-to-video",
      unit: "seconds",
      selectors: ["resolution"],
      rates: seedanceLiteRates,
      url: "https://kie.ai/bytedance/seedance-v1?model=bytedance%2Fv1-lite-text-to-video",
      slug: "sd1l",
      display: "Seedance 1 Lite",
    },
    {
      model: "bytedance/v1-pro-image-to-video",
      unit: "seconds",
      selectors: ["resolution"],
      rates: seedanceProRates,
      url: "https://kie.ai/bytedance/seedance-v1?model=bytedance%2Fv1-pro-image-to-video",
      asOf: seedanceProRepriced,
      slug: "sd1p",
      display: "Seedance 1 Pro",
    },
    {
      model: "bytedance/v1-pro-text-to-video",
      unit: "seconds",
      selectors: ["resolution"],
      rates: seedanceProRates,
      url: "https://kie.ai/bytedance/seedance-v1?model=bytedance%2Fv1-pro-text-to-video",
      asOf: seedanceProRepriced,
      slug: "sd1p",
      display: "Seedance 1 Pro",
    },
    {
      model: "bytedance/v1-pro-fast-image-to-video",
      unit: "generations",
      selectors: ["duration", "resolution"],
      rates: seedanceProFastRates,
      url: "https://kie.ai/bytedance/seedance-v1?model=bytedance%2Fv1-pro-fast-image-to-video",
      asOf: seedanceProRepriced,
      slug: "sd1pf",
      display: "Seedance 1 Pro Fast",
    },
  ])(
    "pins every $model cell, its page citation and its registrations",
    ({ model, unit, selectors, rates, url, asOf, slug, display }) => {
      const entry = PRICING.kie[model];
      if (entry?.kind !== "perUnit") {
        throw new Error(`expected a perUnit entry for ${model}`);
      }
      expect(entry.unit).toBe(unit);
      expect(entry.select.map((selector) => selector.name)).toEqual(selectors);
      expect(entry.rates).toEqual(rates);
      expect(entry.source).toEqual({ url, asOf: asOf ?? pageRead });
      expect((MODEL_SLUGS.kie as Record<string, string>)[model]).toBe(slug);
      expect((MODEL_DISPLAY.kie as Record<string, string>)[model]).toBe(
        display
      );
    }
  );

  it.each([
    {
      label: "Seedream 3.0",
      schema: BytedanceSeedreamRequestSchema,
      payload: {
        model: "bytedance/seedream" as const,
        input: { prompt: "a lighthouse at dawn", image_size: "landscape_16_9" },
      },
      breakdown: { units: 1, unit: "images", perUnitUsd: 0.0175 },
      usd: 0.0175,
    },
    {
      label: "Seedream 4.0 text-to-image capped at six images",
      schema: BytedanceSeedreamV4TextToImageRequestSchema,
      payload: {
        model: "bytedance/seedream-v4-text-to-image" as const,
        input: { prompt: "a lighthouse at dawn", max_images: 6 },
      },
      breakdown: { units: 6, unit: "images", perUnitUsd: 0.025 },
      usd: 0.15,
    },
    {
      label: "Seedream 4.0 edit with ten 4K inputs",
      schema: BytedanceSeedreamV4EditRequestSchema,
      payload: {
        model: "bytedance/seedream-v4-edit" as const,
        input: {
          prompt: "turn the lighthouse red",
          image_urls: Array.from({ length: 10 }, () => still),
          image_resolution: "4K",
        },
      },
      breakdown: { units: 1, unit: "images", perUnitUsd: 0.025 },
      usd: 0.025,
    },
    {
      label: "Seedance 1.0 Lite image-to-video at 480p for 5 s",
      schema: BytedanceV1LiteImageToVideoRequestSchema,
      payload: {
        model: "bytedance/v1-lite-image-to-video" as const,
        input: {
          prompt: "waves roll in",
          image_url: still,
          resolution: "480p",
          duration: "5",
        },
      },
      breakdown: { units: 5, unit: "seconds", perUnitUsd: 0.01 },
      usd: 0.05,
    },
    {
      label: "Seedance 1.0 Lite text-to-video at 1080p for 10 s",
      schema: BytedanceV1LiteTextToVideoRequestSchema,
      payload: {
        model: "bytedance/v1-lite-text-to-video" as const,
        input: { prompt: "waves roll in", resolution: "1080p", duration: "10" },
      },
      breakdown: { units: 10, unit: "seconds", perUnitUsd: 0.05 },
      usd: 0.5,
    },
    {
      label: "Seedance 1.0 Pro image-to-video at 1080p for 10 s",
      schema: BytedanceV1ProImageToVideoRequestSchema,
      payload: {
        model: "bytedance/v1-pro-image-to-video" as const,
        input: {
          prompt: "waves roll in",
          image_url: still,
          resolution: "1080p",
          duration: "10",
        },
      },
      breakdown: { units: 10, unit: "seconds", perUnitUsd: 0.1163 },
      usd: 1.163,
      asOf: seedanceProRepriced,
    },
    {
      label: "Seedance 1.0 Pro text-to-video at 480p for 10 s",
      schema: BytedanceV1ProTextToVideoRequestSchema,
      payload: {
        model: "bytedance/v1-pro-text-to-video" as const,
        input: { prompt: "waves roll in", resolution: "480p", duration: "10" },
      },
      breakdown: { units: 10, unit: "seconds", perUnitUsd: 0.0231 },
      usd: 0.231,
      asOf: seedanceProRepriced,
    },
    {
      label: "Seedance 1.0 Pro Fast at 1080p for a 10 s clip",
      schema: BytedanceV1ProFastImageToVideoRequestSchema,
      payload: {
        model: "bytedance/v1-pro-fast-image-to-video" as const,
        input: {
          prompt: "waves roll in",
          image_url: still,
          resolution: "1080p",
          duration: "10",
        },
      },
      breakdown: { units: 1, unit: "generations", perUnitUsd: 0.4651 },
      usd: 0.4651,
      asOf: seedanceProRepriced,
    },
  ])(
    "prices $label from its parsed payload",
    ({ schema, payload, breakdown, usd, asOf }) => {
      const parsed = schema.safeParse(payload);
      expect(parsed.success).toBe(true);
      if (!parsed.success) return;

      const result = kieEstimate(parsed.data);
      expect(result.breakdown).toEqual(breakdown);
      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.rateAsOf).toBe(asOf ?? pageRead);
      expect(result.warnings).toEqual([]);
    }
  );

  // kie bills the documented default when a request omits the field, and the
  // createTask guard forwards the raw request, so an estimate of the raw
  // payload must equal an estimate of the parsed one, into which zod has
  // injected those defaults. The usd and warnings pins keep this from passing
  // on two equal failures.
  it.each([
    {
      schema: BytedanceSeedreamV4TextToImageRequestSchema,
      payload: {
        model: "bytedance/seedream-v4-text-to-image" as const,
        input: { prompt: "a lighthouse at dawn" },
      },
      defaults: { max_images: 1 },
      usd: 0.025,
    },
    {
      schema: BytedanceSeedreamV4EditRequestSchema,
      payload: {
        model: "bytedance/seedream-v4-edit" as const,
        input: { prompt: "turn the lighthouse red", image_urls: [still] },
      },
      defaults: { max_images: 1 },
      usd: 0.025,
    },
    {
      schema: BytedanceV1LiteImageToVideoRequestSchema,
      payload: {
        model: "bytedance/v1-lite-image-to-video" as const,
        input: { prompt: "waves roll in", image_url: still },
      },
      defaults: { resolution: "720p", duration: "5" },
      usd: 0.1125,
    },
    {
      schema: BytedanceV1LiteTextToVideoRequestSchema,
      payload: {
        model: "bytedance/v1-lite-text-to-video" as const,
        input: { prompt: "waves roll in" },
      },
      defaults: { resolution: "720p", duration: "5" },
      usd: 0.1125,
    },
    {
      schema: BytedanceV1ProImageToVideoRequestSchema,
      payload: {
        model: "bytedance/v1-pro-image-to-video" as const,
        input: { prompt: "waves roll in", image_url: still },
      },
      defaults: { resolution: "720p", duration: "5" },
      usd: 0.2565,
    },
    {
      schema: BytedanceV1ProTextToVideoRequestSchema,
      payload: {
        model: "bytedance/v1-pro-text-to-video" as const,
        input: { prompt: "waves roll in" },
      },
      defaults: { resolution: "720p", duration: "5" },
      usd: 0.2565,
    },
    {
      schema: BytedanceV1ProFastImageToVideoRequestSchema,
      payload: {
        model: "bytedance/v1-pro-fast-image-to-video" as const,
        input: { prompt: "waves roll in", image_url: still },
      },
      defaults: { resolution: "720p", duration: "5" },
      usd: 0.1026,
    },
  ])(
    "prices $payload.model with omitted defaults exactly as parsed",
    ({ schema, payload, defaults, usd }) => {
      for (const field of Object.keys(defaults)) {
        expect(payload.input).not.toHaveProperty(field);
      }
      const parsed = schema.parse(payload);
      expect(parsed.input).toMatchObject(defaults);

      const raw = kieEstimate(payload);
      expect(raw).toEqual(kieEstimate(parsed));
      expect(raw.usd).toBeCloseTo(usd, 10);
      expect(raw.warnings).toEqual([]);
    }
  );

  it.each([
    {
      label: "Seedream 4.0 max_images 0",
      payload: {
        model: "bytedance/seedream-v4-text-to-image",
        input: { prompt: "x", max_images: 0 },
      },
      fragment: "could not derive units",
    },
    {
      label: "Seedream 4.0 max_images 2.5",
      payload: {
        model: "bytedance/seedream-v4-text-to-image",
        input: { prompt: "x", max_images: 2.5 },
      },
      fragment: "could not derive units",
    },
    {
      label: "Seedream 4.0 max_images null",
      payload: {
        model: "bytedance/seedream-v4-text-to-image",
        input: { prompt: "x", max_images: null },
      },
      fragment: "could not derive units",
    },
    {
      label: 'Seedream 4.0 edit max_images "3"',
      payload: {
        model: "bytedance/seedream-v4-edit",
        input: { prompt: "x", image_urls: [still], max_images: "3" },
      },
      fragment: "could not derive units",
    },
    {
      label: 'Seedance 1.0 duration "abc"',
      payload: {
        model: "bytedance/v1-lite-text-to-video",
        input: { prompt: "x", duration: "abc" },
      },
      fragment: "could not derive units",
    },
    {
      label: 'Seedance 1.0 resolution "4k"',
      payload: {
        model: "bytedance/v1-pro-image-to-video",
        input: { prompt: "x", image_url: still, resolution: "4k" },
      },
      fragment: "no rate for variant '4k'",
    },
    {
      label: 'Pro Fast resolution "480p"',
      payload: {
        model: "bytedance/v1-pro-fast-image-to-video",
        input: { prompt: "x", image_url: still, resolution: "480p" },
      },
      fragment: "no rate for variant '5|480p'",
    },
    {
      label: 'Pro Fast duration "7"',
      payload: {
        model: "bytedance/v1-pro-fast-image-to-video",
        input: { prompt: "x", image_url: still, duration: "7" },
      },
      fragment: "no rate for variant '7|720p'",
    },
  ])("fails closed on $label", ({ payload, fragment }) => {
    const result = kieEstimate(payload);
    expect(result.usd).toBe(0);
    expect(result.breakdown).toEqual({});
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain(fragment);
  });

  // Every schema-valid enum combination of the eight ids has a known rate:
  // 24 Lite / Pro cells (3 resolutions x 2 durations x 4 ids), 4 Pro Fast
  // clips, max_images 1-6 on both 4.0 tabs and Seedream 3.0, from $0.0175 to
  // $1.163. The two 10 s 1080p V1 Pro requests ($1.163) cross the $1.00
  // `prohibitive` threshold after KIE's 2026-12-24/25 rate rise (ac-qkpmgo);
  // the remaining 39 combinations classify `expensive`.
  it("classifies every schema-valid request for the eight ids by its USD tier", () => {
    const perSecond = [
      [
        BytedanceV1LiteImageToVideoRequestSchema,
        "bytedance/v1-lite-image-to-video",
      ],
      [
        BytedanceV1LiteTextToVideoRequestSchema,
        "bytedance/v1-lite-text-to-video",
      ],
      [
        BytedanceV1ProImageToVideoRequestSchema,
        "bytedance/v1-pro-image-to-video",
      ],
      [
        BytedanceV1ProTextToVideoRequestSchema,
        "bytedance/v1-pro-text-to-video",
      ],
    ] as const;
    const usds: number[] = [];
    const check = (payload: Record<string, unknown>) => {
      const estimate = kieEstimate(payload);
      expect(estimate.warnings, JSON.stringify(payload)).toEqual([]);
      expect(classifyEstimate(estimate), JSON.stringify(payload)).toBe(
        estimate.usd > 1 ? "prohibitive" : "expensive"
      );
      usds.push(estimate.usd);
    };

    for (const [schema, model] of perSecond) {
      for (const resolution of ["480p", "720p", "1080p"] as const) {
        for (const duration of ["5", "10"] as const) {
          check(
            schema.parse({
              model,
              input: {
                prompt: "waves roll in",
                image_url: still,
                resolution,
                duration,
              },
            })
          );
        }
      }
    }
    for (const resolution of ["720p", "1080p"] as const) {
      for (const duration of ["5", "10"] as const) {
        check(
          BytedanceV1ProFastImageToVideoRequestSchema.parse({
            model: "bytedance/v1-pro-fast-image-to-video",
            input: {
              prompt: "waves roll in",
              image_url: still,
              resolution,
              duration,
            },
          })
        );
      }
    }
    for (let count = 1; count <= 6; count += 1) {
      check(
        BytedanceSeedreamV4TextToImageRequestSchema.parse({
          model: "bytedance/seedream-v4-text-to-image",
          input: { prompt: "a lighthouse at dawn", max_images: count },
        })
      );
      check(
        BytedanceSeedreamV4EditRequestSchema.parse({
          model: "bytedance/seedream-v4-edit",
          input: {
            prompt: "turn the lighthouse red",
            image_urls: [still],
            max_images: count,
          },
        })
      );
    }
    check(
      BytedanceSeedreamRequestSchema.parse({
        model: "bytedance/seedream",
        input: { prompt: "a lighthouse at dawn" },
      })
    );

    expect(usds).toHaveLength(41);
    expect(Math.min(...usds)).toBeCloseTo(0.0175, 10);
    expect(Math.max(...usds)).toBeCloseTo(1.163, 10);
  });
});
