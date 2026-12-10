import { describe, expect, it } from "vitest";
import { type FalNanoBanana2p1EditRequest } from "@apicity/fal";
import { FalNanoBanana2p1EditRequestSchema as schema } from "@apicity/fal/zod";
// Payload shape recorded with cat1.jpg. Prompt reused from
// tests/integration/fal-alibaba-qwen-image-3-edit.test.ts.
const recorded = {
  prompt: "Give the cat in image 1 a small red knitted scarf.",
  image_urls: ["https://example.com/cat.jpg"],
  resolution: "1K",
  thinking_level: "minimal",
} satisfies FalNanoBanana2p1EditRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Nano Banana 2.1 edit contract", () => {
  it("requires one media source and supports video or PDF alternatives", () => {
    expect(schema.safeParse({ prompt: recorded.prompt }).success).toBe(false);
    expect(accepts({ image_urls: [] })).toBe(false);
    for (const field of ["video_url", "pdf_url"]) {
      expect(
        accepts({ image_urls: undefined, [field]: "https://example.com/input" })
      ).toBe(true);
      expect(accepts({ [field]: null })).toBe(true);
      expect(accepts({ [field]: 42 })).toBe(false);
      expect(accepts({ image_urls: undefined, [field]: null })).toBe(false);
    }
    expect(accepts({ image_urls: null })).toBe(false);
    expect(accepts({ image_urls: [1] })).toBe(false);
    expect(accepts({ image_urls: "https://example.com/cat.jpg" })).toBe(false);
  });
});
