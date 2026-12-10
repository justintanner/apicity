import { describe, expect, it } from "vitest";
import { FalGoogleGemini3p8FlashLiteTtsRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const endpoint = "google/gemini-3.8-flash-lite-tts";
const payload = {
  prompt: "A red panda waves once, then holds still.",
};

describe("Google Gemini 3.8 Flash Lite TTS", () => {
  it("accepts the minimal documented request and rejects an unknown field", () => {
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, legacy: true }).success).toBe(false);
  });

  it("prices spoken text and ignores style and speaker aliases", () => {
    expect(
      computeEstimate({ provider: "fal", endpoint, payload }).usd
    ).toBeCloseTo(3e-5 * 41);
    const dialogue = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        speakers: [
          { speaker_id: "Annabelle", voice: "Kore" },
          { speaker_id: "Benedict", voice: "Puck" },
        ],
        turns: [
          {
            speaker_id: "Annabelle",
            text: "Hello",
            style_instructions: "whisper the whole aside",
          },
          { speaker_id: "Benedict", text: "There" },
        ],
        style_instructions: "bright and quick",
      },
    });
    expect(dialogue.usd).toBeCloseTo(3e-5 * 10);
    const missing = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { voice: "Kore", style_instructions: "whisper" },
    });
    expect(missing.usd).toBe(0);
    expect(missing.warnings[0]).toContain("could not derive units");
  });
});
