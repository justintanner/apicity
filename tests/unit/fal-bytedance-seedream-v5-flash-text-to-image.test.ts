import { describe, expect, it } from "vitest";
import { FalBytedanceSeedreamV5FlashTextToImageRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  num_images: 1,
  prompt: "A red panda waves once, then holds still.",
};

describe("Bytedance Seedream V5 Flash Text To Image", () => {
  it("accepts the minimal documented request and keeps an unknown field", () => {
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, legacy: true }).success).toBe(true);
  });
});
