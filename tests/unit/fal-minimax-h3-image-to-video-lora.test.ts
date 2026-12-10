import { describe, expect, it } from "vitest";
import { type FalMinimaxH3ImageToVideoLoraRequest } from "@apicity/fal";
import { FalMinimaxH3ImageToVideoLoraRequestSchema as schema } from "@apicity/fal/zod";
const loraUrl =
  "https://v3b.fal.media/files/b/0ab058f9/aofDUIQaypkDoDSR5qbeD_lora_weights_step_00001.safetensors";
const recorded = {
  prompt: "apct cat blinks slowly and tilts its head.",
  image_url: "data:image/jpeg;base64,aaaa",
  duration: 5,
  resolution: "480P" as const,
  prompt_expansion_mode: "disabled" as const,
  loras: [{ path: loraUrl, scale: 1 }],
} satisfies FalMinimaxH3ImageToVideoLoraRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("MiniMax H3 image-to-video LoRA", () => {
  it("follows the OpenAPI field order and the published defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "resolution",
      "seed",
      "enable_safety_checker",
      "sync_mode",
      "prompt_expansion_mode",
      "target_audio_url",
      "image_url",
      "end_image_url",
      "loras",
    ]);
    const parsed = schema.safeParse({
      prompt: "apct cat",
      loras: [{ path: loraUrl }],
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.duration).toBe(5);
    expect(parsed.data.resolution).toBe("2K");
    expect(parsed.data.image_url).toBeUndefined();
    expect(parsed.data.end_image_url).toBeUndefined();
    expect(parsed.data.loras[0]?.scale).toBe(1);
    expect(schema.safeParse({ prompt: "apct cat" }).success).toBe(false);
    expect(accepts({ loras: [] })).toBe(false);
    expect(accepts({ duration: 4 })).toBe(false);
    expect(accepts({ duration: 15 })).toBe(true);
    expect(accepts({ resolution: "480p" })).toBe(false);
    expect(accepts({ image_url: null })).toBe(true);
    expect(accepts({ image_url: "" })).toBe(false);
    expect(accepts({ image_url: "https://example.com/cat.jpg" })).toBe(true);
    expect(accepts({ end_image_url: "data:image/jpeg;base64,bbbb" })).toBe(
      true
    );
    expect(accepts({ loras: [{ path: loraUrl, scale: 4.1 }] })).toBe(false);
    expect(accepts({ unknown_field: 1 })).toBe(true);
  });
});
