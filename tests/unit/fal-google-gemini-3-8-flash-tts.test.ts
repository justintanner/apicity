import { describe, expect, it } from "vitest";
import { FalGoogleGemini3p8FlashTtsRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  prompt: "A red panda waves once, then holds still.",
};

describe("Google Gemini 3.8 Flash TTS", () => {
  it("accepts the minimal documented request and rejects an unknown field", () => {
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, legacy: true }).success).toBe(false);
  });
});
