import { describe, expect, it } from "vitest";
import { type FalAlibabaHappyHorseTextToVideoRequest } from "@apicity/fal";
import { FalAlibabaHappyHorseTextToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-31
// (sha256 3434de690251ddc092f4458c56b1f094d166399bdb4d1a75e8a187ecdcbb7f35).
const endpoint = "alibaba/happy-horse/text-to-video";
const recorded = {
  prompt: "A red panda waves once, then holds still.",
  resolution: "720p",
  duration: 3,
} satisfies FalAlibabaHappyHorseTextToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Happy Horse text-to-video contract", () => {
  it("requires the prompt and applies the defaults", () => {
    expect(schema.parse({ prompt: "A horse." })).toStrictEqual({
      prompt: "A horse.",
      aspect_ratio: "16:9",
      resolution: "1080p",
      duration: 5,
      enable_safety_checker: true,
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(accepts({ prompt: "" })).toBe(false);
  });

  it("takes the five 1.0 aspect ratios, not the 1.1 additions", () => {
    for (const aspect_ratio of ["16:9", "9:16", "1:1", "4:3", "3:4"])
      expect(accepts({ aspect_ratio }), aspect_ratio).toBe(true);
    for (const aspect_ratio of ["21:9", "9:21", "5:4", "4:5", null])
      expect(accepts({ aspect_ratio }), String(aspect_ratio)).toBe(false);
  });

  it("takes 3 to 15 whole seconds and the two resolutions", () => {
    for (let duration = 3; duration <= 15; duration++)
      expect(accepts({ duration }), String(duration)).toBe(true);
    for (const duration of [2, 16, 3.5, "5"])
      expect(accepts({ duration }), String(duration)).toBe(false);
    for (const resolution of ["720p", "1080p"])
      expect(accepts({ resolution })).toBe(true);
    for (const resolution of ["480p", "720P"])
      expect(accepts({ resolution })).toBe(false);
  });

  it("describes every documented field, in upstream's order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "aspect_ratio",
      "resolution",
      "duration",
      "seed",
      "enable_safety_checker",
    ]);
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
    }
  });
});

describe("Happy Horse text-to-video pricing", () => {
  it("carries the HappyHorse 1.0 slug and a display name", () => {
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe("hh");
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Happy Horse"
    );
  });
});
