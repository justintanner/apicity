import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createFal, type FalElevenlabsMusicV2Request } from "@apicity/fal";
import { FalElevenlabsMusicV2RequestSchema as schema } from "@apicity/fal/zod";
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
// (sha256 af19be194e4831eef27ac1e571ca1dcf9e50bf2399f65e377d54851bd30b273e)
// and the 63 free 422 pairing probes run on 2026-12-13.
const endpoint = "elevenlabs/music/v2";
const recorded = {
  prompt: "Calm solo piano instrumental",
  music_length_ms: 3000,
  force_instrumental: true,
} satisfies FalElevenlabsMusicV2Request;

const chunk = {
  text: "[Verse 1]\nCalm piano line",
  duration_ms: 10000,
  positive_styles: ["piano"],
};
const plan = {
  chunks: [chunk],
};

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

function acceptsChunk(override: Record<string, unknown>): boolean {
  return schema.safeParse({
    composition_plan: { chunks: [{ ...chunk, ...override }] },
  }).success;
}

function acceptsAudioRef(override: Record<string, unknown>): boolean {
  return schema.safeParse({
    composition_plan: {
      chunks: [
        {
          ...chunk,
          audio_reference: {
            audio_url: "https://example.com/reference.mp3",
            ...override,
          },
        },
      ],
    },
  }).success;
}

function estimate(payload: Record<string, unknown>) {
  return computeEstimate({ provider: "fal", endpoint, payload });
}

describe("ElevenLabs Music v2 contract", () => {
  it("serves the v2 leaf under elevenlabs.music alongside v2p5", () => {
    const fal = createFal({ apiKey: "fal-test-key" });
    expect(typeof fal.run.elevenlabs.music.v2).toBe("function");
    expect(fal.run.elevenlabs.music.v2.schema).toBe(schema);
    expect(typeof fal.run.elevenlabs.music.v2p5).toBe("function");
  });

  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "enable_safety_checker",
      "composition_plan",
      "music_length_ms",
      "force_instrumental",
      "seed",
      "output_format",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "The text prompt describing the music to generate"
    );
    expect(schema.shape.enable_safety_checker.description).toBe(
      "Check input content for safety. Disabling requires account authorization."
    );
    expect(schema.shape.composition_plan.description).toBe(
      "The chunk-based composition plan for the music"
    );
    expect(schema.shape.music_length_ms.description).toBe(
      "The length of the song to generate in milliseconds. Used only in conjunction with prompt. Must be between 3000ms and 600000ms. Optional - if not provided, the model will choose a length based on the prompt."
    );
    expect(schema.shape.force_instrumental.description).toBe(
      "If true, guarantees that the generated song will be instrumental. If false, the song may or may not be instrumental depending on the prompt. Can only be used with prompt."
    );
    expect(schema.shape.seed.description).toBe(
      "Random seed to initialize the music generation process. Can only be used with composition_plan. The same seed with the same parameters gives more consistent results, but exact reproducibility is not guaranteed."
    );
    expect(schema.shape.output_format.description).toBe(
      "Output format of the generated audio. Formatted as codec_sample_rate_bitrate. So an mp3 with 22.05kHz sample rate at 32kbs is represented as mp3_22050_32. Note that the μ-law format (sometimes written mu-law, often approximated as u-law) is commonly used for Twilio audio inputs."
    );
  });

  it("accepts an empty body and fills documented defaults", () => {
    expect(schema.parse({})).toEqual({
      enable_safety_checker: true,
      force_instrumental: false,
      output_format: "mp3_48000_192",
    });
  });

  it("leaves the input open, as upstream does", () => {
    expect(accepts({ unknown_field: 1 })).toBe(true);
  });

  it("bounds prompt and accepts null or empty", () => {
    expect(accepts({ prompt: "x".repeat(4100) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(4101) })).toBe(false);
    expect(accepts({ prompt: null })).toBe(true);
    expect(accepts({ prompt: "" })).toBe(true);
    expect(accepts({ prompt: 123 })).toBe(false);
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
  });

  it("accepts integer or null seed and refuses floats", () => {
    expect(accepts({ seed: null })).toBe(true);
    expect(accepts({ seed: 0 })).toBe(true);
    expect(accepts({ seed: -1 })).toBe(true);
    expect(accepts({ seed: 1.5 })).toBe(false);
  });

  it("closes output_format to the documented 25-value set", () => {
    expect(z.toJSONSchema(schema.shape.output_format).enum).toEqual([
      "mp3_22050_32",
      "mp3_24000_48",
      "mp3_44100_32",
      "mp3_44100_64",
      "mp3_44100_96",
      "mp3_44100_128",
      "mp3_44100_192",
      "mp3_48000_128",
      "mp3_48000_192",
      "mp3_48000_240",
      "mp3_48000_320",
      "pcm_8000",
      "pcm_16000",
      "pcm_22050",
      "pcm_24000",
      "pcm_32000",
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
    expect(accepts({ output_format: "mp3_48000_320" })).toBe(true);
    expect(accepts({ output_format: "opus_48000_192" })).toBe(true);
    expect(accepts({ output_format: "not-a-documented-value" })).toBe(false);
    expect(accepts({ output_format: null })).toBe(false);
  });

  it("validates the chunk-based composition plan and fal's validator caps", () => {
    expect(schema.safeParse({ composition_plan: plan }).success).toBe(true);
    expect(schema.safeParse({ composition_plan: null }).success).toBe(true);
    expect(schema.safeParse({ composition_plan: {} }).success).toBe(false);
    expect(schema.safeParse({ composition_plan: { chunks: [] } }).success).toBe(
      false
    );
    expect(
      schema.safeParse({
        composition_plan: { chunks: Array.from({ length: 30 }, () => chunk) },
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        composition_plan: { chunks: Array.from({ length: 31 }, () => chunk) },
      }).success
    ).toBe(false);

    // Total chunk duration cap (600,000 ms).
    expect(
      schema.safeParse({
        composition_plan: {
          chunks: Array.from({ length: 5 }, () => ({
            ...chunk,
            duration_ms: 120000,
          })),
        },
      }).success
    ).toBe(true);
    const overTotal = schema.safeParse({
      composition_plan: {
        chunks: Array.from({ length: 6 }, () => ({
          ...chunk,
          duration_ms: 120000,
        })),
      },
    });
    expect(overTotal.success).toBe(false);
    expect(overTotal.error?.issues.map((issue) => issue.message)).toEqual([
      "The total duration of all chunks must be between 3000ms and 600000ms, got 720000ms",
    ]);

    // Chunk fields and text line bounds (splitlines() semantics).
    expect(acceptsChunk({ duration_ms: 2999 })).toBe(false);
    expect(acceptsChunk({ duration_ms: 120000 })).toBe(true);
    expect(acceptsChunk({ duration_ms: 120001 })).toBe(false);
    expect(acceptsChunk({ duration_ms: 3000.5 })).toBe(false);
    expect(acceptsChunk({ positive_styles: null })).toBe(false);
    expect(acceptsChunk({ negative_styles: null })).toBe(true);
    expect(acceptsChunk({ context_adherence: null })).toBe(true);
    expect(acceptsChunk({ context_adherence: "high" })).toBe(true);
    expect(acceptsChunk({ context_adherence: "extreme" })).toBe(false);
    expect(acceptsChunk({ text: "" })).toBe(true);
    expect(acceptsChunk({ text: "x".repeat(200) })).toBe(true);
    const longLine = schema.safeParse({
      composition_plan: { chunks: [{ ...chunk, text: "x".repeat(201) }] },
    });
    expect(longLine.success).toBe(false);
    expect(longLine.error?.issues.map((issue) => issue.message)).toEqual([
      "Each line must be at most 200 characters long.",
    ]);
    expect(
      acceptsChunk({
        text: Array.from({ length: 30 }, () => "line").join("\n"),
      })
    ).toBe(true);
    expect(
      acceptsChunk({
        text: Array.from({ length: 30 }, () => "line").join("\n") + "\n",
      })
    ).toBe(true);
    const tooManyLines = schema.safeParse({
      composition_plan: {
        chunks: [
          {
            ...chunk,
            text: Array.from({ length: 31 }, () => "line").join("\n"),
          },
        ],
      },
    });
    expect(tooManyLines.success).toBe(false);
    expect(tooManyLines.error?.issues.map((issue) => issue.message)).toEqual([
      "text must be at most 30 lines long.",
    ]);
  });

  it("validates audio_reference window bounds and strength enum", () => {
    expect(acceptsChunk({ audio_reference: null })).toBe(true);
    expect(acceptsAudioRef({})).toBe(true);
    expect(acceptsAudioRef({ start_ms: -1 })).toBe(false);
    expect(acceptsAudioRef({ start_ms: null })).toBe(false);
    expect(acceptsAudioRef({ end_ms: 0 })).toBe(false);
    expect(acceptsAudioRef({ end_ms: null })).toBe(true);
    expect(acceptsAudioRef({ start_ms: 1000, end_ms: 31000 })).toBe(true);
    expect(acceptsAudioRef({ strength: "xhigh" })).toBe(true);
    expect(acceptsAudioRef({ strength: null })).toBe(true);
    expect(acceptsAudioRef({ strength: "max" })).toBe(false);

    const endLeStart = schema.safeParse({
      composition_plan: {
        chunks: [
          {
            ...chunk,
            audio_reference: {
              audio_url: "https://example.com/reference.mp3",
              start_ms: 5000,
              end_ms: 5000,
            },
          },
        ],
      },
    });
    expect(endLeStart.success).toBe(false);
    expect(endLeStart.error?.issues.map((issue) => issue.message)).toEqual([
      "end_ms must be greater than start_ms",
    ]);

    const overWindow = schema.safeParse({
      composition_plan: {
        chunks: [
          {
            ...chunk,
            audio_reference: {
              audio_url: "https://example.com/reference.mp3",
              start_ms: 1000,
              end_ms: 31001,
            },
          },
        ],
      },
    });
    expect(overWindow.success).toBe(false);
    expect(overWindow.error?.issues.map((issue) => issue.message)).toEqual([
      "The referenced window must be at most 30000ms long",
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

  it("sums a composition plan's chunk durations", () => {
    const chunks = [
      { ...chunk, duration_ms: 50000 },
      { ...chunk, duration_ms: 20000 },
    ];
    const result = estimate({ composition_plan: { chunks } });
    expect(result.usd).toBeCloseTo(1.2, 8);
    expect(result.warnings).toEqual([]);
  });

  it("warns instead of guessing when the model picks the length", () => {
    expect(estimate({ prompt: "Calm solo piano" }).warnings).not.toEqual([]);
    expect(estimate({ composition_plan: { chunks: [] } }).warnings).not.toEqual(
      []
    );
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/elevenlabs/music/v2",
      asOf: "2026-12-11",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "elmusic2"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Eleven Music v2"
    );
  });
});
