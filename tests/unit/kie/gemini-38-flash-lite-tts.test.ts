import { describe, expect, it } from "vitest";
import {
  GoogleGemini38FlashLiteTtsRequestSchema as schema,
  CreateTaskRequestSchema,
} from "@apicity/kie/zod";
const model = "google/gemini-3-8-flash-lite-tts" as const;
const input = {
  speakers: [{ speaker_id: "Speaker 1" }],
  dialogue_turns: [
    { speaker_id: "Speaker 1", text: "Hello.", style: "Friendly" },
  ],
};
describe("Gemini 3.8 Flash Lite TTS", () => {
  it("uses the 3.8 defaults through the public union", () => {
    expect(CreateTaskRequestSchema.parse({ model, input }).input).toEqual({
      ...input,
      speakers: [{ speaker_id: "Speaker 1", voice_name: "Fola" }],
      temperature: 1,
      filler_words: false,
    });
  });
  it("preserves freeform per-turn style", () =>
    expect(schema.parse({ model, input }).input.dialogue_turns[0].style).toBe(
      "Friendly"
    ));
});
