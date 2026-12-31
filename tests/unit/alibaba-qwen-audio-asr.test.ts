import { describe, expect, expectTypeOf, it } from "vitest";
import {
  AlibabaQwenAudioAsrModelSchema,
  AlibabaQwenAudioAsrParametersSchema,
  AlibabaQwenAudioAsrRequestSchema,
  createAlibaba,
  type AlibabaMultimodalGenerationMethod,
  type AlibabaQwenAudioAsrRequest,
  type AlibabaQwenAudioAsrResponse,
} from "@apicity/alibaba";
import {
  AlibabaMultimodalGenerationRequestSchema,
  type AlibabaMultimodalGenerationRequest,
  type AlibabaMultimodalGenerationResponse,
} from "@apicity/alibaba/zod";
import { zodToJsonSchema } from "../../packages/cli/src/schema";

const audio = {
  type: "input_audio",
  input_audio: { data: "https://example.com/meeting.wav" },
} as const;
const asrRequest: AlibabaQwenAudioAsrRequest = {
  model: "qwen-audio-4-asr",
  input: { messages: [{ role: "user", content: [audio] }] },
  parameters: { format: "wav" },
};
const imageRequest: AlibabaMultimodalGenerationRequest = {
  model: "qwen-image-2.0",
  input: { messages: [{ role: "user", content: [{ text: "A koi pond" }] }] },
};
const generation = createAlibaba({ apiKey: "test-key" }).post.api.v1.services
  .aigc.multimodalGeneration.generation;

const paths = (value: unknown, schema: typeof generation.schema) => {
  const result = schema.safeParse(value);
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.path.map(String).join("."));
};

describe("Qwen-Audio-ASR request", () => {
  const parameters = (extra: Record<string, unknown>) =>
    AlibabaQwenAudioAsrParametersSchema.safeParse({ format: "wav", ...extra })
      .success;
  const messages = (...turns: unknown[]) =>
    AlibabaQwenAudioAsrRequestSchema.safeParse({
      ...asrRequest,
      input: { messages: turns },
    }).success;

  it("lists the GA id and opens to later non-streaming ids only", () => {
    expect(AlibabaQwenAudioAsrModelSchema.options[0].options).toEqual([
      "qwen-audio-4-asr",
    ]);
    for (const id of [
      "qwen-audio-4-asr",
      "qwen-audio-4-asr-2027-01-15",
      "qwen-audio-4.1-asr-plus",
      "qwen-audio-10-asr",
    ])
      expect(AlibabaQwenAudioAsrModelSchema.safeParse(id).success, id).toBe(
        true
      );
    for (const id of [
      "qwen-audio-4-asr-streaming",
      "qwen-audio-4-asr-streaming-2027-01-15",
      "qwen-audio-4-asr-flash-message",
      "qwen-audio-4-asr-flash-filetrans",
      // The 3.x ids answer under `output`, in another shape.
      "qwen-audio-3.1-asr-flash",
      "qwen-audio-4-tts",
      "qwen-audio-4-asrx",
      "qwen-image-2.0",
    ])
      expect(AlibabaQwenAudioAsrModelSchema.safeParse(id).success, id).toBe(
        false
      );
  });

  it("takes every documented parameter and needs only the format", () => {
    expect(
      parameters({
        sample_rate: "16000",
        acoustic_scene: "near_field",
        diarization_enabled: true,
        keep_dialect: true,
        language_hints: ["en", "th", "kmr", "tok", "zh"],
        vocabulary_id: "vocab-1",
        vocabulary: { Kelira: 5, Apicity: 50 },
      })
    ).toBe(true);
    for (const extra of [
      { format: undefined },
      { format: "pcm" },
      { sample_rate: 16000 },
      { sample_rate: "16 kHz" },
      { acoustic_scene: "indoor" },
      { language_hints: ["english"] },
      { vocabulary: { Kelira: 6 } },
      {
        vocabulary: Object.fromEntries(
          Array.from({ length: 51 }, (_, i) => [`word${i}`, 50])
        ),
      },
    ])
      expect(parameters(extra), JSON.stringify(extra)).toBe(false);
  });

  it("wants one audio part, in the last message, after the context turns", () => {
    const speech = { role: "user", content: [audio] };
    const context = {
      role: "user",
      content: [{ type: "input_text", text: "The manager is Kelira." }],
    };
    const reply = {
      role: "assistant",
      content: [{ type: "text", text: "Noted." }],
    };
    expect(messages(speech)).toBe(true);
    expect(messages(context, reply, speech)).toBe(true);
    for (const turns of [
      [],
      [context],
      [speech, context],
      [speech, speech],
      [{ role: "user", content: [audio, audio] }],
      [{ role: "assistant", content: [audio] }],
      [{ ...context, role: "assistant" }, speech],
      [{ ...reply, role: "user" }, speech],
    ])
      expect(messages(...turns), JSON.stringify(turns)).toBe(false);
  });
});

describe("multimodalGeneration.generation schema", () => {
  it("accepts both families and leaves the image schema to images", () => {
    expect(paths(asrRequest, generation.schema)).toEqual([]);
    expect(paths(imageRequest, generation.schema)).toEqual([]);
    expect(
      AlibabaMultimodalGenerationRequestSchema.safeParse(asrRequest).success
    ).toBe(false);
  });

  it("reports the failing family's own path", () => {
    const badRate = {
      ...asrRequest,
      parameters: { format: "wav", sample_rate: "16 kHz" },
    };
    expect(paths(badRate, generation.schema)).toEqual([
      "parameters.sample_rate",
    ]);
    // The same path the image schema alone reports.
    const twoTexts = {
      ...imageRequest,
      input: {
        messages: [{ role: "user", content: [{ text: "a" }, { text: "b" }] }],
      },
    };
    expect(paths(twoTexts, generation.schema)).toEqual([
      "input.messages.0.content",
    ]);
    expect(paths(twoTexts, AlibabaMultimodalGenerationRequestSchema)).toEqual([
      "input.messages.0.content",
    ]);
  });

  it("describes both families", () => {
    const described = JSON.stringify(zodToJsonSchema(generation.schema));
    for (const text of ["qwen-image-2.0", "qwen-audio-4-asr", "near_field"])
      expect(described).toContain(text);
  });
});

// Never called: these functions exist for the type checker, which runs over
// this file in `pnpm run typecheck:tests`.
describe("multimodalGeneration.generation types", () => {
  type Image = Promise<AlibabaMultimodalGenerationResponse>;
  type Speech = Promise<AlibabaQwenAudioAsrResponse>;

  it("gives an image call the image response, as before", () => {
    const calls = (untyped: ReturnType<typeof JSON.parse>) => {
      const literal = generation({
        model: "qwen-image-edit",
        input: {
          messages: [
            {
              role: "user",
              content: [
                { image: "https://example.com/a.jpg" },
                { text: "Blue" },
              ],
            },
          ],
        },
        parameters: { n: 1 },
      });
      expectTypeOf(literal).toEqualTypeOf<Image>();
      expectTypeOf(generation(imageRequest)).toEqualTypeOf<Image>();
      const parsed = generation(generation.schema.parse(imageRequest));
      expectTypeOf(parsed).toEqualTypeOf<Image>();
      // Untyped data, whole or in part.
      expectTypeOf(generation(untyped)).toEqualTypeOf<Image>();
      const untypedFields = generation({
        model: untyped.model,
        input: untyped.input,
        parameters: untyped.parameters,
      });
      expectTypeOf(untypedFields).toEqualTypeOf<Image>();
      const untypedBody = generation({
        model: "qwen-image-2.0",
        input: untyped,
        parameters: untyped,
      });
      expectTypeOf(untypedBody).toEqualTypeOf<Image>();
      const dynamicModel: string = untyped;
      const dynamic = generation({
        model: dynamicModel,
        input: untyped,
        parameters: untyped,
      });
      expectTypeOf(dynamic).toEqualTypeOf<Image>();
    };
    expect(calls).toBeTypeOf("function");
    expectTypeOf<
      ReturnType<AlibabaMultimodalGenerationMethod>
    >().toEqualTypeOf<Image>();
    expectTypeOf<
      Parameters<AlibabaMultimodalGenerationMethod>[0]
    >().toEqualTypeOf<AlibabaMultimodalGenerationRequest>();
  });

  it("gives a speech call the speech response and checks its fields", () => {
    const calls = () => {
      expectTypeOf(generation(asrRequest)).toEqualTypeOf<Speech>();
      const literal = generation({
        model: "qwen-audio-4-asr",
        input: { messages: [{ role: "user", content: [audio] }] },
        parameters: { format: "mp3", diarization_enabled: true },
      });
      expectTypeOf(literal).toEqualTypeOf<Speech>();
      void generation({
        model: "qwen-audio-4-asr",
        input: { messages: [{ role: "user", content: [audio] }] },
        // @ts-expect-error a misspelt field is an error
        parameters: { format: "mp3", diarisation_enabled: true },
      });
    };
    expect(calls).toBeTypeOf("function");
  });
});
