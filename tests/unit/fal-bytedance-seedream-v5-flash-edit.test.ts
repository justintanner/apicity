import { describe, expect, it } from "vitest";
import { FalBytedanceSeedreamV5FlashEditRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  num_images: 1,
  prompt: "A red panda waves once, then holds still.",
  image_urls: [
    "https://v3b.fal.media/files/b/0a8b90e0/BFLE9VDlZqsryU-UA3BoD_image_004.png",
  ],
};

describe("Bytedance Seedream V5 Flash Edit", () => {
  it("accepts the minimal documented request and keeps an unknown field", () => {
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, legacy: true }).success).toBe(true);
  });
});
