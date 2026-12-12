import { describe, expect, it } from "vitest";
import {
  CreateTaskRequestSchema,
  ElevenLabsTextToSpeechV4InputSchema,
  ElevenLabsTextToSpeechV4LanguageCodes,
  ElevenLabsTextToSpeechV4TurboRequestSchema,
  MediaGenerationRequestSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";

// Contract: https://docs.kie.ai/market/elevenlabs/text-to-speech-v4-turbo
// (read 2026-12-11, re-read 2026-12-12) and GET
// /api/v1/models/elevenlabs/text-to-speech-v4-turbo/schema (read 2026-12-12).
const model = "elevenlabs/text-to-speech-v4-turbo" as const;
const schema = ElevenLabsTextToSpeechV4TurboRequestSchema;

const single = (input: Record<string, unknown>) => ({
  model,
  input: { text: "Hello.", voice: "TX3LPaxmHKxFdv7VOQHJ", ...input },
});

const messages = (value: unknown) => {
  const result = schema.safeParse(value);
  return result.success
    ? []
    : result.error.issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`
      );
};

describe("ElevenLabs Eleven v4 Turbo on createTask", () => {
  it("guards the id on createTask", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(schema);
  });

  it("accepts the recorded minimal request", () => {
    expect(messages(single({}))).toEqual([]);
  });

  it("accepts the docs' single-speaker example with audio effects", () => {
    expect(
      messages({
        model,
        callBackUrl: "https://your-domain.com/api/callback",
        input: {
          text: "Good morning! [laughs] This message is coming to you through an old phone line.",
          voice: "TX3LPaxmHKxFdv7VOQHJ",
          stability: 0.5,
          similarity_boost: 0.75,
          language_code: "en",
          audio_effects: {
            filter_preset_id: "phone",
            environment_id: "small_room",
            distance: 0.25,
          },
        },
      })
    ).toEqual([]);
  });

  it("accepts the docs' dialogue example without text or voice", () => {
    expect(
      messages({
        model,
        callBackUrl: "https://your-domain.com/api/callback",
        input: {
          dialogue: [
            {
              text: "[excitedly] Hey Jessica! Have you tried Eleven v4 yet?",
              voice: "TX3LPaxmHKxFdv7VOQHJ",
            },
            {
              text: "[whispers] Just did. It can even whisper like this.",
              voice: "cgSgspJ2msm6clMCkdW9",
            },
          ],
          stability: 0.5,
          similarity_boost: 0.75,
        },
      })
    ).toEqual([]);
  });

  it("accepts text beside dialogue, which KIE ignores", () => {
    expect(
      messages(single({ dialogue: [{ text: "Hi.", voice: "Liam" }] }))
    ).toEqual([]);
  });

  it("accepts a voice name from the preset list", () => {
    expect(messages(single({ voice: "Liam" }))).toEqual([]);
  });

  it("requires text and voice when dialogue is absent", () => {
    expect(messages({ model, input: { voice: "Liam" } })).toEqual([
      "input.text: text is required when dialogue is not provided",
    ]);
    expect(messages({ model, input: { text: "Hello." } })).toEqual([
      "input.voice: voice is required when dialogue is not provided",
    ]);
    expect(messages({ model, input: {} })).toEqual([
      "input.text: text is required when dialogue is not provided",
      "input.voice: voice is required when dialogue is not provided",
    ]);
  });

  it("rejects an empty dialogue and a segment without its voice", () => {
    expect(schema.safeParse(single({ dialogue: [] })).success).toBe(false);
    expect(
      schema.safeParse({ model, input: { dialogue: [{ text: "Hi." }] } })
        .success
    ).toBe(false);
  });

  it("caps text at 10,000 characters", () => {
    expect(messages(single({ text: "a".repeat(10_000) }))).toEqual([]);
    expect(schema.safeParse(single({ text: "a".repeat(10_001) })).success).toBe(
      false
    );
  });

  it("caps the dialogue at 10,000 characters across all segments", () => {
    const dialogue = (second: number) => ({
      model,
      input: {
        dialogue: [
          { text: "a".repeat(6_000), voice: "Liam" },
          { text: "b".repeat(second), voice: "Jessica" },
        ],
      },
    });
    expect(messages(dialogue(4_000))).toEqual([]);
    expect(messages(dialogue(4_001))).toEqual([
      "input.dialogue: dialogue text is limited to 10000 characters across all segments",
    ]);
  });

  it("bounds stability and similarity_boost to 0-1", () => {
    for (const field of ["stability", "similarity_boost"]) {
      expect(messages(single({ [field]: 0 }))).toEqual([]);
      expect(messages(single({ [field]: 1 }))).toEqual([]);
      expect(schema.safeParse(single({ [field]: 1.01 })).success).toBe(false);
      expect(schema.safeParse(single({ [field]: -0.01 })).success).toBe(false);
      expect(schema.safeParse(single({ [field]: "0.5" })).success).toBe(false);
    }
  });

  it("takes the 94 documented language codes and nothing else", () => {
    expect(ElevenLabsTextToSpeechV4LanguageCodes).toHaveLength(94);
    for (const code of ["en", "yue", "ckb", "no", "zh"]) {
      expect(messages(single({ language_code: code }))).toEqual([]);
    }
    for (const code of ["EN", "en-US", "xx", ""]) {
      expect(schema.safeParse(single({ language_code: code })).success).toBe(
        false
      );
    }
  });

  it("takes only the documented audio effect presets", () => {
    expect(
      messages(
        single({
          audio_effects: {
            filter_preset_id: "bright_phone",
            background_noise_id: "keyboard",
            environment_id: "forest",
            distance: 1,
            send_level: 0,
            pan: -1,
          },
        })
      )
    ).toEqual([]);
    for (const effects of [
      { filter_preset_id: "megaphone" },
      { background_noise_id: "rain" },
      { environment_id: "cave" },
      { distance: 1.5 },
      { send_level: -0.1 },
      { pan: 1.01 },
      { distance: "0.25" },
    ]) {
      expect(schema.safeParse(single({ audio_effects: effects })).success).toBe(
        false
      );
    }
  });

  it("parses with the documented numeric defaults and no effect defaults", () => {
    const parsed = schema.parse(single({ audio_effects: { pan: 0.5 } }));
    expect(parsed.input).toEqual({
      text: "Hello.",
      voice: "TX3LPaxmHKxFdv7VOQHJ",
      stability: 0.5,
      similarity_boost: 0.75,
      audio_effects: { pan: 0.5 },
    });
  });

  it("routes through the media and createTask request schemas", () => {
    expect(MediaGenerationRequestSchema.safeParse(single({})).success).toBe(
      true
    );
    expect(CreateTaskRequestSchema.safeParse(single({})).success).toBe(true);
  });

  it("shares its input schema for the Eleven v4 family", () => {
    expect(schema.shape.input).toBe(ElevenLabsTextToSpeechV4InputSchema);
  });

  it("describes the input in modelInputSchemas", () => {
    const fields = modelInputSchemas[model].fields;
    expect(modelInputSchemas[model].type).toBe("audio");
    expect(fields.text).toMatchObject({ type: "string", maxLength: 10000 });
    expect(fields.text?.required).toBeUndefined();
    expect(fields.dialogue).toMatchObject({ type: "array", minItems: 1 });
    expect(fields.stability).toMatchObject({ minimum: 0, maximum: 1 });
    expect(fields.language_code?.enum).toHaveLength(94);
    expect(fields.audio_effects?.properties?.pan).toMatchObject({
      minimum: -1,
      maximum: 1,
    });
  });

  it("prices the recorded six-character request at 0.028 USD per 1,000", () => {
    const estimate = computeEstimate({
      provider: "kie",
      payload: single({}),
    });
    expect(estimate.usd).toBeCloseTo(6 * 0.000028, 12);
    expect(estimate.rateAsOf).toBe("2026-12-11");
    expect(estimate.warnings).toEqual([]);
  });
});
