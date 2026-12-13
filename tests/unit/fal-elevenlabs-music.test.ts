import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createFal, type FalElevenlabsMusicRequest } from "@apicity/fal";
import { FalElevenlabsMusicRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-12-11 and 2026-12-13
// (sha256 bc28afa00e226a1a6a41137d1d27b59973ce99c98466cd872273650375e73b3d)
// and the free 422 pairing probes run on 2026-12-13.
const endpoint = "fal-ai/elevenlabs/music";
const recorded = {
  prompt: "Calm solo piano instrumental",
  music_length_ms: 3000,
  force_instrumental: true,
} satisfies FalElevenlabsMusicRequest;

const section = {
  section_name: "Intro",
  positive_local_styles: ["piano"],
  negative_local_styles: [],
  duration_ms: 3000,
  lines: [],
};
const plan = {
  positive_global_styles: ["calm"],
  negative_global_styles: [],
  sections: [section],
};

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

function acceptsSection(override: Record<string, unknown>): boolean {
  return schema.safeParse({
    composition_plan: { ...plan, sections: [{ ...section, ...override }] },
  }).success;
}

function estimate(payload: Record<string, unknown>) {
  return computeEstimate({ provider: "fal", endpoint, payload });
}

describe("ElevenLabs Music (v1) contract", () => {
  it("serves the leaf under falAi.elevenlabs with its schema", () => {
    const fal = createFal({ apiKey: "fal-test-key" });
    expect(typeof fal.run.falAi.elevenlabs.music).toBe("function");
    expect(fal.run.falAi.elevenlabs.music.schema).toBe(schema);
    expect(typeof fal.run.falAi.elevenlabs.speechToText.scribeV2).toBe(
      "function"
    );
  });

  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "enable_safety_checker",
      "composition_plan",
      "music_length_ms",
      "force_instrumental",
      "respect_sections_durations",
      "output_format",
    ]);
    expect(schema.shape.composition_plan.description).toBe(
      "The composition plan for the music"
    );
    expect(schema.shape.force_instrumental.description).toBe(
      "If true, guarantees that the generated song will be instrumental. If false, the song may or may not be instrumental depending on the prompt. Can only be used with prompt."
    );
  });

  it("accepts an empty body and fills documented defaults", () => {
    expect(schema.parse({})).toEqual({
      enable_safety_checker: true,
      force_instrumental: false,
      respect_sections_durations: true,
      output_format: "mp3_44100_128",
    });
  });

  it("leaves the input open, as upstream does", () => {
    expect(accepts({ seed: 1 })).toBe(true);
  });

  it("bounds prompt and accepts null or empty", () => {
    expect(accepts({ prompt: "x".repeat(4100) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(4101) })).toBe(false);
    expect(accepts({ prompt: null })).toBe(true);
    expect(accepts({ prompt: "" })).toBe(true);
    expect(accepts({ prompt: 5 })).toBe(false);
  });

  it("bounds the music_length_ms integer", () => {
    expect(accepts({ music_length_ms: 3000 })).toBe(true);
    expect(accepts({ music_length_ms: 2999 })).toBe(false);
    expect(accepts({ music_length_ms: 600000 })).toBe(true);
    expect(accepts({ music_length_ms: 600001 })).toBe(false);
    expect(accepts({ music_length_ms: 3000.5 })).toBe(false);
    expect(accepts({ music_length_ms: null })).toBe(true);
  });

  it("refuses null for the boolean switches", () => {
    expect(accepts({ force_instrumental: null })).toBe(false);
    expect(accepts({ enable_safety_checker: null })).toBe(false);
    expect(accepts({ respect_sections_durations: null })).toBe(false);
  });

  it("closes output_format to v1's set, without v2.5's 48 kHz MP3s", () => {
    expect(z.toJSONSchema(schema.shape.output_format).enum).toEqual([
      "mp3_22050_32",
      "mp3_44100_32",
      "mp3_44100_64",
      "mp3_44100_96",
      "mp3_44100_128",
      "mp3_44100_192",
      "pcm_8000",
      "pcm_16000",
      "pcm_22050",
      "pcm_24000",
      "pcm_44100",
      "pcm_48000",
      "ulaw_8000",
      "alaw_8000",
      "opus_48000_32",
      "opus_48000_64",
      "opus_48000_96",
      "opus_48000_128",
      "opus_48000_192",
    ]);
    expect(accepts({ output_format: "mp3_44100_192" })).toBe(true);
    expect(accepts({ output_format: "mp3_48000_192" })).toBe(false);
    expect(accepts({ output_format: null })).toBe(false);
  });

  it("validates the section-based composition plan", () => {
    expect(schema.safeParse({ composition_plan: plan }).success).toBe(true);
    expect(schema.safeParse({ composition_plan: null }).success).toBe(true);
    expect(schema.safeParse({ composition_plan: {} }).success).toBe(false);
    expect(
      schema.safeParse({ composition_plan: { ...plan, sections: [] } }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        composition_plan: { ...plan, positive_global_styles: null },
      }).success
    ).toBe(false);
    expect(acceptsSection({ section_name: "" })).toBe(false);
    expect(acceptsSection({ section_name: "x".repeat(100) })).toBe(true);
    expect(acceptsSection({ section_name: "x".repeat(101) })).toBe(false);
    expect(acceptsSection({ duration_ms: 2999 })).toBe(false);
    expect(acceptsSection({ duration_ms: 120000 })).toBe(true);
    expect(acceptsSection({ duration_ms: 120001 })).toBe(false);
    expect(acceptsSection({ lines: ["x".repeat(200)] })).toBe(true);
    expect(acceptsSection({ lines: ["x".repeat(201)] })).toBe(false);
    expect(acceptsSection({ lines: undefined })).toBe(false);
    const longLine = schema.safeParse({
      composition_plan: {
        ...plan,
        sections: [{ ...section, lines: ["ok", "x".repeat(201)] }],
      },
    });
    expect(longLine.error?.issues.map((issue) => issue.message)).toEqual([
      "Each line must be at most 200 characters long.",
    ]);
  });

  it("prices the recorded 3000 ms call as one rounded-up minute", () => {
    const result = estimate(recorded);
    expect(result.usd).toBeCloseTo(0.6, 8);
    expect(result.warnings).toEqual([]);
  });

  it("rounds every started minute up", () => {
    expect(estimate({ ...recorded, music_length_ms: 60000 }).usd).toBeCloseTo(
      0.6,
      8
    );
    expect(estimate({ ...recorded, music_length_ms: 60001 }).usd).toBeCloseTo(
      1.2,
      8
    );
    expect(estimate({ ...recorded, music_length_ms: 600000 }).usd).toBeCloseTo(
      6,
      8
    );
  });

  it("sums a composition plan's section durations", () => {
    const sections = [
      { ...section, duration_ms: 50000 },
      { ...section, duration_ms: 20000 },
    ];
    const result = estimate({ composition_plan: { ...plan, sections } });
    expect(result.usd).toBeCloseTo(1.2, 8);
    expect(result.warnings).toEqual([]);
  });

  it("warns instead of guessing when the model picks the length", () => {
    expect(estimate({ prompt: "Calm solo piano" }).warnings).not.toEqual([]);
    expect(
      estimate({ composition_plan: { ...plan, sections: [] } }).warnings
    ).not.toEqual([]);
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/fal-ai/elevenlabs/music",
      asOf: "2026-12-11",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "elmusic"
    );
    expect(MODEL_SLUGS.fal[endpoint]).toBe(MODEL_SLUGS.elevenlabs.music);
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Eleven Music"
    );
  });
});
