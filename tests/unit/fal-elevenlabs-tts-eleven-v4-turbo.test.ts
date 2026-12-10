import { describe, expect, it } from "vitest";
import { FalElevenlabsTtsElevenV4TurboRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  text: "A red panda waves once, then holds still.",
};

describe("Elevenlabs TTS Eleven V4 Turbo", () => {
  it("accepts the minimal documented request and keeps an unknown field", () => {
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, legacy: true }).success).toBe(true);
  });
});
