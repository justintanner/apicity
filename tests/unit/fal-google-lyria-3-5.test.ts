import { describe, expect, it } from "vitest";
import { FalGoogleLyria3p5RequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  prompt: "A red panda waves once, then holds still.",
};

describe("Google Lyria 3.5", () => {
  it("accepts the minimal documented request and keeps an unknown field", () => {
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, legacy: true }).success).toBe(true);
  });
});
