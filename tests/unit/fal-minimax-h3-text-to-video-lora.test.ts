import { describe, expect, it } from "vitest";
import { type FalMinimaxH3TextToVideoLoraRequest } from "@apicity/fal";
import { FalMinimaxH3TextToVideoLoraRequestSchema as schema } from "@apicity/fal/zod";
const loraUrl =
  "https://v3b.fal.media/files/b/0ab058f9/aofDUIQaypkDoDSR5qbeD_lora_weights_step_00001.safetensors";
const recorded = {
  prompt: "apct cat walks across a sunlit garden.",
  duration: 5,
  resolution: "480P" as const,
  prompt_expansion_mode: "disabled" as const,
  loras: [{ path: loraUrl, scale: 1 }],
} satisfies FalMinimaxH3TextToVideoLoraRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("MiniMax H3 text-to-video LoRA", () => {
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
      "aspect_ratio",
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
    expect(parsed.data.prompt_expansion_mode).toBe("balanced");
    expect(parsed.data.aspect_ratio).toBe("16:9");
    expect(parsed.data.enable_safety_checker).toBe(true);
    expect(parsed.data.sync_mode).toBe(false);
    expect(parsed.data.loras[0]?.scale).toBe(1);
    expect(parsed.data.seed).toBeUndefined();
    expect(parsed.data.target_audio_url).toBeUndefined();
    expect(schema.safeParse({ prompt: "apct cat" }).success).toBe(false);
    expect(schema.safeParse({ loras: [{ path: loraUrl }] }).success).toBe(
      false
    );
    expect(accepts({ loras: [] })).toBe(false);
    expect(accepts({ duration: 5 })).toBe(true);
    expect(accepts({ duration: 15 })).toBe(true);
    expect(accepts({ duration: 4 })).toBe(false);
    expect(accepts({ duration: 16 })).toBe(false);
    expect(accepts({ resolution: "480P" })).toBe(true);
    expect(accepts({ resolution: "480p" })).toBe(false);
    expect(accepts({ prompt_expansion_mode: "disabled" })).toBe(true);
    expect(accepts({ prompt_expansion_mode: null })).toBe(true);
    expect(accepts({ prompt_expansion_mode: "max" })).toBe(false);
    expect(accepts({ loras: [{ path: loraUrl, scale: 0 }] })).toBe(true);
    expect(accepts({ loras: [{ path: loraUrl, scale: 4 }] })).toBe(true);
    expect(accepts({ loras: [{ path: loraUrl, scale: 4.1 }] })).toBe(false);
    expect(accepts({ loras: [{ path: "" }] })).toBe(false);
    expect(accepts({ target_audio_url: null })).toBe(true);
    expect(accepts({ target_audio_url: "" })).toBe(false);
    expect(accepts({ unknown_field: 1 })).toBe(true);
  });
});
