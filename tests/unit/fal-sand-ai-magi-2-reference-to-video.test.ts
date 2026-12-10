import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalSandAiMagi2ReferenceToVideoRequestSchema as schema,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";
import { ENDPOINT_PRICING_KEYS } from "../../packages/provider/cost/src/endpoint-pricing-keys";

const endpoint = "sand-ai/magi-2/reference-to-video";
const IMG = "https://example.com/ref.png";
const VID = "https://example.com/ref.mp4";
const AUD = "https://example.com/ref.mp3";
const refs = { reference_image_urls: [IMG] };

describe("MAGI-2 reference-to-video", () => {
  it("exposes the same request schema through both run aliases and the registry", () => {
    const fal = createFal({ apiKey: "test" });
    expect(fal.post.run.sandAi.magi2.referenceToVideo).toBe(
      fal.run.sandAi.magi2.referenceToVideo
    );
    expect(fal.run.sandAi.magi2.referenceToVideo.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expect(
      ENDPOINT_PRICING_KEYS["fal POST sandAi.magi2.referenceToVideo"]
    ).toBe(endpoint);
    expect(MODEL_SLUGS.fal[endpoint]).toBe("magi2");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("MAGI-2");
  });

  it("models the queue OpenAPI inputs, order and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "generate_audio",
      "enable_prompt_expansion",
      "seed",
      "enable_safety_checker",
      "reference_image_urls",
      "reference_video_urls",
      "reference_audio_urls",
      "aspect_ratio",
    ]);
    expect(schema.parse(refs)).toEqual({
      ...refs,
      duration: 5,
      generate_audio: true,
      enable_safety_checker: true,
      aspect_ratio: "16:9",
    });
  });

  // Each row matches a free 422 pairing probe run on 2026-12-09: fal refused
  // the invalid values and accepted the valid ones.
  it("accepts and refuses the bounds fal's validator enforced", () => {
    const n = (count: number, url: string) =>
      Array.from({ length: count }, () => url);
    for (const valid of [
      { reference_image_urls: n(10, IMG) },
      { reference_video_urls: n(5, VID) },
      { reference_audio_urls: n(5, AUD) },
      { reference_video_urls: [], reference_audio_urls: [] },
      { duration: 4 },
      { duration: 30 },
      { prompt: "p".repeat(15000) },
      { prompt: "" },
      { prompt: null },
      { seed: 0 },
      { seed: 4294967295 },
      { seed: null },
      { enable_prompt_expansion: null },
      { aspect_ratio: "21:9" },
      { aspect_ratio: "9:16" },
      { generate_audio: false, enable_safety_checker: false },
    ]) {
      expect(schema.safeParse({ ...refs, ...valid }).success).toBe(true);
    }
    for (const invalid of [
      { reference_image_urls: n(11, IMG) },
      { reference_video_urls: n(6, VID) },
      { reference_audio_urls: n(6, AUD) },
      { reference_image_urls: null },
      { reference_video_urls: null },
      { reference_audio_urls: null },
      { reference_image_urls: IMG },
      { reference_image_urls: [5] },
      { duration: 3 },
      { duration: 31 },
      { duration: 4.5 },
      { duration: null },
      { prompt: "p".repeat(15001) },
      { seed: -1 },
      { seed: 4294967296 },
      { seed: 1.5 },
      { aspect_ratio: "2:1" },
      { aspect_ratio: "auto" },
      { aspect_ratio: null },
      { generate_audio: null },
      { generate_audio: "maybe" },
      { enable_prompt_expansion: "maybe" },
      { enable_safety_checker: null },
      { enable_safety_checker: "maybe" },
    ]) {
      expect(schema.safeParse({ ...refs, ...invalid }).success).toBe(false);
    }
  });

  // The OpenAPI documents prompt as optional only when a reference is given.
  // fal's field validation did not report it for an empty body, so the
  // refinement restates the documented rule.
  it("needs a prompt or at least one reference", () => {
    for (const enough of [
      { prompt: "A cat." },
      { reference_image_urls: [IMG] },
      { reference_video_urls: [VID] },
      { reference_audio_urls: [AUD] },
    ]) {
      expect(schema.safeParse(enough).success).toBe(true);
    }
    for (const missing of [
      {},
      { prompt: "" },
      { prompt: null },
      {
        reference_image_urls: [],
        reference_video_urls: [],
        reference_audio_urls: [],
      },
    ]) {
      const result = schema.safeParse(missing);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(["prompt"]);
      expect(result.error?.issues[0]?.message).toMatch(
        /prompt is optional only when a reference is given/
      );
    }
  });

  // fal bills the requested seconds at $0.10, and neither the card nor the
  // pricing API charges for reference inputs.
  it("prices the shortest, default and longest clips per output second", () => {
    for (const [payload, seconds] of [
      [{ duration: 4 }, 4],
      [{}, 5],
      [
        {
          duration: 30,
          generate_audio: false,
          reference_video_urls: [VID],
          reference_audio_urls: [AUD],
        },
        30,
      ],
    ] as const) {
      const estimate = computeEstimate({
        provider: "fal",
        endpoint,
        payload: { ...refs, ...payload },
      });
      expect(estimate.usd).toBeCloseTo(0.1 * seconds, 10);
      expect(estimate.breakdown).toMatchObject({
        unit: "seconds",
        units: seconds,
      });
      expect(estimate.warnings).toEqual([]);
    }
  });
});
