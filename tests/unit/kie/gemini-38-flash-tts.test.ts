import { describe, expect, it } from "vitest";
import {
  GoogleGemini38FlashTtsRequestSchema as schema,
  GoogleGemini38TtsVoiceNames,
  CreateTaskRequestSchema,
} from "@apicity/kie/zod";
const model = "google/gemini-3-8-flash-tts" as const;
const input = {
  speakers: [{ speaker_id: "Speaker 1" }],
  dialogue_turns: [
    {
      speaker_id: "Speaker 1",
      text: "Hello. <laugh> That works.",
      style: "Quiet and warm",
    },
  ],
};
describe("Gemini 3.8 Flash TTS", () => {
  it("applies new defaults and preserves per-turn style and tone tags", () => {
    expect(CreateTaskRequestSchema.parse({ model, input }).input).toEqual({
      ...input,
      speakers: [{ speaker_id: "Speaker 1", voice_name: "Fola" }],
      temperature: 1,
      filler_words: false,
    });
  });
  it("accepts all 70 documented voices", () => {
    expect(GoogleGemini38TtsVoiceNames).toHaveLength(70);
    for (const voice_name of GoogleGemini38TtsVoiceNames)
      expect(
        schema.safeParse({
          model,
          input: {
            ...input,
            speakers: [{ speaker_id: "Speaker 1", voice_name }],
          },
        }).success
      ).toBe(true);
  });
  it.each([-1, 2.1])("rejects temperature %s", (temperature) =>
    expect(
      schema.safeParse({ model, input: { ...input, temperature } }).success
    ).toBe(false)
  );
  it.each([0, 2])("accepts temperature %s", (temperature) =>
    expect(
      schema.safeParse({ model, input: { ...input, temperature } }).success
    ).toBe(true)
  );
  it.each(["Fola-typo", "unknown"])("rejects voice %s", (voice_name) =>
    expect(
      schema.safeParse({
        model,
        input: {
          ...input,
          speakers: [{ speaker_id: "Speaker 1", voice_name }],
        },
      }).success
    ).toBe(false)
  );
  it.each(["speakers", "dialogue_turns"])("requires nonempty %s", (field) =>
    expect(
      schema.safeParse({ model, input: { ...input, [field]: [] } }).success
    ).toBe(false)
  );
  it("accepts two speakers and filler words", () =>
    expect(
      schema.safeParse({
        model,
        input: {
          ...input,
          speakers: [
            { speaker_id: "Speaker 1" },
            { speaker_id: "Speaker 2", voice_name: "Bodi" },
          ],
          filler_words: true,
        },
      }).success
    ).toBe(true));
  it("rejects the obsolete accent field", () =>
    expect(
      schema.safeParse({
        model,
        input: {
          ...input,
          speakers: [{ speaker_id: "Speaker 1", accent: "American" }],
        },
      }).success
    ).toBe(false));
  it("rejects oversized dialogue", () =>
    expect(
      schema.safeParse({
        model,
        input: {
          ...input,
          dialogue_turns: [
            { speaker_id: "Speaker 1", text: "a".repeat(10001) },
          ],
        },
      }).success
    ).toBe(false));
});
