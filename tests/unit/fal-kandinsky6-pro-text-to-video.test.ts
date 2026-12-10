import { describe, expect, it } from "vitest";
import { type FalKandinsky6ProTextToVideoRequest } from "@apicity/fal";
import { FalKandinsky6ProTextToVideoRequestSchema as schema } from "@apicity/fal/zod";
// The recorded call. The prompt is the repo's house prompt, reused from
// tests/integration/fal-ideogram-v4-5.test.ts and others.
const recorded = {
  prompt: "A red panda waves once, then holds still.",
  num_inference_steps: 8,
} satisfies FalKandinsky6ProTextToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Kandinsky 6.0 Pro text-to-video contract", () => {
  it("requires only prompt and fills the documented defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "negative_prompt",
      "aspect_ratio",
      "generate_audio",
      "enable_prompt_expansion",
      "upscale_factor",
      "seed",
      "sync_mode",
      "num_inference_steps",
      "guidance_scale",
      "enable_safety_checker",
    ]);
    expect(schema.parse({ prompt: recorded.prompt })).toEqual({
      prompt: recorded.prompt,
      aspect_ratio: "16:9",
      generate_audio: true,
      enable_prompt_expansion: false,
      sync_mode: false,
      num_inference_steps: 50,
      guidance_scale: 5,
      enable_safety_checker: true,
    });
    const missing = schema.safeParse({});
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([
      ["prompt"],
    ]);
    // The validator took an empty prompt and ignored an undocumented field,
    // so the schema sets no minimum and is not strict.
    expect(accepts({ prompt: "" })).toBe(true);
    expect(accepts({ unknown_field: true })).toBe(true);
    for (const prompt of [null, 1, {}]) expect(accepts({ prompt })).toBe(false);
  });

  it("takes a negative prompt string or null, with no default", () => {
    for (const negative of ["blurry", "", null])
      expect(accepts({ negative_prompt: negative })).toBe(true);
    expect(schema.parse(recorded).negative_prompt).toBeUndefined();
    for (const negative of [1, {}, ["blurry"]])
      expect(accepts({ negative_prompt: negative })).toBe(false);
  });

  it("takes only the five documented aspect ratios", () => {
    for (const ratio of ["16:9", "9:16", "1:1", "4:3", "3:4"])
      expect(accepts({ aspect_ratio: ratio })).toBe(true);
    for (const ratio of ["21:9", "auto", "16x9", null])
      expect(accepts({ aspect_ratio: ratio })).toBe(false);
  });

  it("takes the documented upscale factors or null, with no default", () => {
    for (const factor of [2, 2.25, 4, null])
      expect(accepts({ upscale_factor: factor })).toBe(true);
    expect(schema.parse(recorded).upscale_factor).toBeUndefined();
    for (const factor of [3, 1, 2.5, "2"])
      expect(accepts({ upscale_factor: factor })).toBe(false);
  });

  it("bounds num_inference_steps at eight to fifty whole steps", () => {
    for (const steps of [8, 20, 50])
      expect(accepts({ num_inference_steps: steps })).toBe(true);
    for (const steps of [7, 51, 8.5, "8", null])
      expect(accepts({ num_inference_steps: steps })).toBe(false);
  });

  it("bounds guidance_scale at one to ten", () => {
    for (const scale of [1, 1.5, 5, 10])
      expect(accepts({ guidance_scale: scale })).toBe(true);
    for (const scale of [0.5, 10.5, "5", null])
      expect(accepts({ guidance_scale: scale })).toBe(false);
  });

  it("takes an integer or null seed", () => {
    for (const seed of [0, 42, null]) expect(accepts({ seed })).toBe(true);
    expect(schema.parse(recorded).seed).toBeUndefined();
    for (const seed of [1.5, "42", {}]) expect(accepts({ seed })).toBe(false);
  });

  it.each([
    "generate_audio",
    "enable_prompt_expansion",
    "sync_mode",
    "enable_safety_checker",
  ])("takes %s as a boolean", (field) => {
    for (const value of [true, false])
      expect(accepts({ [field]: value })).toBe(true);
    for (const value of ["true", 1, null, {}])
      expect(accepts({ [field]: value })).toBe(false);
  });
});
