import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalMinimaxMusicV2p5RequestSchema as schema,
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
import { ENDPOINT_PRICING_KEYS } from "../../packages/provider/cost/src/endpoint-pricing-keys";

// Pinned against the live queue OpenAPI read on 2026-12-11 and 2026-12-13
// (sha256 b5455f0a160bb36f561a10868bff40de34295d55ee4495c311d3ba970ff82bfb)
// and 59 free 422 pairing probes run on 2026-12-13.
const endpoint = "fal-ai/minimax-music/v2.5";
const base = {
  prompt: "Calm solo piano instrumental",
  is_instrumental: true,
};

describe("fal MiniMax Music 2.5+", () => {
  it("exposes the same request schema through both run aliases and the registry", () => {
    const fal = createFal({ apiKey: "test" });
    expect(fal.post.run.falAi.minimaxMusic.v2p5).toBe(
      fal.run.falAi.minimaxMusic.v2p5
    );
    expect(fal.run.falAi.minimaxMusic.v2p5.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expect(ENDPOINT_PRICING_KEYS["fal POST falAi.minimaxMusic.v2p5"]).toBe(
      endpoint
    );
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/fal-ai/minimax-music/v2.5",
      asOf: "2026-12-11",
    });
    expect(MODEL_SLUGS.fal[endpoint]).toBe("mmmusic25");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("MiniMax Music 2.5+");
  });

  it("models the queue OpenAPI inputs, order and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "lyrics",
      "is_instrumental",
      "lyrics_optimizer",
      "audio_setting",
      "enable_safety_checker",
    ]);
    expect(schema.parse({ prompt: base.prompt })).toEqual({
      prompt: base.prompt,
      lyrics: "",
      is_instrumental: false,
      lyrics_optimizer: false,
      enable_safety_checker: true,
    });
    expect(schema.parse({ ...base, audio_setting: {} })).toEqual({
      ...base,
      lyrics: "",
      lyrics_optimizer: false,
      audio_setting: {
        sample_rate: 44100,
        bitrate: 256000,
        format: "mp3",
      },
      enable_safety_checker: true,
    });
  });

  // Each row matches one of the 59 free 422 pairing probes run on 2026-12-13:
  // fal refused every invalid value/type/bound, accepted every valid value,
  // and ignored unknown fields at both top level and inside audio_setting.
  it("accepts and refuses the bounds fal's validator enforced", () => {
    for (const valid of [
      { prompt: "x" },
      { prompt: "x".repeat(2000) },
      { lyrics: "" },
      { lyrics: "x" },
      { lyrics: "x".repeat(3500) },
      { is_instrumental: true },
      { is_instrumental: false },
      { lyrics_optimizer: true },
      { lyrics_optimizer: false },
      { enable_safety_checker: true },
      { enable_safety_checker: false },
      { unknown_field: 1 },
      { audio_setting: {} },
      { audio_setting: { unknown_sub: 1 } },
      { audio_setting: { sample_rate: 16000 } },
      { audio_setting: { sample_rate: 24000 } },
      { audio_setting: { sample_rate: 32000 } },
      { audio_setting: { sample_rate: 44100 } },
      { audio_setting: { bitrate: 32000 } },
      { audio_setting: { bitrate: 64000 } },
      { audio_setting: { bitrate: 128000 } },
      { audio_setting: { bitrate: 256000 } },
      { audio_setting: { format: "mp3" } },
      { audio_setting: { format: "wav" } },
      { audio_setting: { format: "pcm" } },
    ]) {
      expect(schema.safeParse({ ...base, ...valid }).success).toBe(true);
    }
    for (const invalid of [
      { prompt: undefined },
      { prompt: null },
      { prompt: "" },
      { prompt: 123 },
      { prompt: "x".repeat(2001) },
      { lyrics: null },
      { lyrics: 123 },
      { lyrics: "x".repeat(3501) },
      { is_instrumental: null },
      { is_instrumental: "maybe" },
      { is_instrumental: 123 },
      { lyrics_optimizer: null },
      { lyrics_optimizer: "maybe" },
      { lyrics_optimizer: 123 },
      { enable_safety_checker: null },
      { enable_safety_checker: "maybe" },
      { audio_setting: null },
      { audio_setting: 123 },
      { audio_setting: { sample_rate: 8000 } },
      { audio_setting: { sample_rate: 48000 } },
      { audio_setting: { sample_rate: 44100.5 } },
      { audio_setting: { sample_rate: "44100" } },
      { audio_setting: { sample_rate: null } },
      { audio_setting: { bitrate: 192000 } },
      { audio_setting: { bitrate: 320000 } },
      { audio_setting: { bitrate: 256000.5 } },
      { audio_setting: { bitrate: "256000" } },
      { audio_setting: { bitrate: null } },
      { audio_setting: { format: "flac" } },
      { audio_setting: { format: null } },
      { audio_setting: { format: 123 } },
    ]) {
      expect(schema.safeParse({ ...base, ...invalid }).success).toBe(false);
    }
  });

  // fal bills a flat $0.15 per generated audio ("audios" unit in pricing API).
  it("prices generation at a flat $0.15 per audio", () => {
    const estimate = computeEstimate({
      provider: "fal",
      endpoint,
      payload: base,
    });
    expect(estimate.usd).toBeCloseTo(0.15, 10);
    expect(estimate.breakdown).toMatchObject({
      unit: "generations",
      units: 1,
    });
    expect(estimate.warnings).toEqual([]);
  });
});
