import { describe, expect, it } from "vitest";
import { type FalLumaAgentRayV3p2TextToVideoRequest } from "@apicity/fal";
import { FalLumaAgentRayV3p2TextToVideoRequestSchema as schema } from "@apicity/fal/zod";
const recorded = {
  prompt:
    "A herd of wild horses galloping across a dusty desert plain under a blazing midday sun, their manes flying in the wind; wide tracking shot.",
  duration: "5s",
  resolution: "540p",
} satisfies FalLumaAgentRayV3p2TextToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Ray 3.2 text-to-video contract", () => {
  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "aspect_ratio",
      "resolution",
      "duration",
      "loop",
      "hdr",
      "exr_export",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "Text prompt describing the video to generate."
    );
    expect(schema.shape.aspect_ratio.description).toBe(
      "Aspect ratio of the generated video."
    );
    expect(schema.shape.resolution.description).toBe(
      "Resolution of the generated video. Higher resolutions cost more."
    );
    expect(schema.shape.duration.description).toBe(
      "Duration of the generated video."
    );
    expect(schema.shape.loop.description).toBe(
      "Generate a seamless loop. Only valid for 5s, standard-dynamic-range generations without an end frame."
    );
    expect(schema.shape.hdr.description).toBe(
      "Generate an HDR-encoded MP4. Requires HDR access on the account and a resolution of 720p or 1080p; not supported with 10s or loop."
    );
    expect(schema.shape.exr_export.description).toBe(
      "Also export an EXR file alongside the MP4. Requires hdr=true and HDR access."
    );
  });

  it("leaves the input open, as upstream does", () => {
    expect(accepts({ unknown_field: 1 })).toBe(true);
  });

  it("requires the documented fields", () => {
    expect(schema.safeParse(recorded).success).toBe(true);
    const without_prompt = { ...recorded } as Record<string, unknown>;
    delete without_prompt.prompt;
    expect(schema.safeParse(without_prompt).success).toBe(false);
  });

  it("bounds prompt", () => {
    expect(accepts({ prompt: "x".repeat(0) })).toBe(false);
    expect(accepts({ prompt: "x".repeat(1) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(6000) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(6001) })).toBe(false);
  });

  it("accepts the documented aspect_ratio values", () => {
    expect(accepts({ aspect_ratio: "3:4" })).toBe(true);
    expect(accepts({ aspect_ratio: "4:3" })).toBe(true);
    expect(accepts({ aspect_ratio: "1:1" })).toBe(true);
    expect(accepts({ aspect_ratio: "9:16" })).toBe(true);
    expect(accepts({ aspect_ratio: "16:9" })).toBe(true);
    expect(accepts({ aspect_ratio: "21:9" })).toBe(true);
    expect(accepts({ aspect_ratio: "not-a-documented-value" })).toBe(false);
    expect(accepts({ aspect_ratio: null })).toBe(false);
  });

  it("accepts the documented resolution values", () => {
    expect(accepts({ resolution: "540p" })).toBe(true);
    expect(accepts({ resolution: "720p" })).toBe(true);
    expect(accepts({ resolution: "1080p" })).toBe(true);
    expect(accepts({ resolution: "not-a-documented-value" })).toBe(false);
    expect(accepts({ resolution: null })).toBe(false);
  });

  it("accepts the documented duration values", () => {
    expect(accepts({ duration: "5s" })).toBe(true);
    expect(accepts({ duration: "10s" })).toBe(true);
    expect(accepts({ duration: "not-a-documented-value" })).toBe(false);
    expect(accepts({ duration: null })).toBe(false);
  });
});
