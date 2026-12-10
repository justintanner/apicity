import { describe, expect, it } from "vitest";
import { FalRecraftV4p1FlashTextToImageRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  prompt: "A red panda waves once, then holds still.",
};

describe("Recraft 4.1 Flash Text To Image", () => {
  it("accepts the minimal documented request and keeps an unknown field", () => {
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, legacy: true }).success).toBe(true);
  });
});
