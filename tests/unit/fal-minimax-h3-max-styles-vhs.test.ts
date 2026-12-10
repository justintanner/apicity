import { describe, expect, it } from "vitest";
import { type FalMinimaxH3MaxStylesVhsRequest } from "@apicity/fal";
import { FalMinimaxH3MaxStylesVhsRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  prompt: "A red panda waves once, then holds still.",
  duration: 5,
} satisfies FalMinimaxH3MaxStylesVhsRequest;
const valid = (extra: Record<string, unknown>) =>
  schema.safeParse({ ...payload, ...extra }).success;

describe("MiniMax H3 Max VHS styled text-to-video", () => {
  it("requires a non-empty prompt and applies all documented defaults", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(valid({ prompt: "" })).toBe(false);
    expect(valid({ prompt: null })).toBe(false);
    expect(schema.parse({ prompt: payload.prompt })).toEqual({
      prompt: payload.prompt,
      damage_level: "medium",
      duration: 5,
      aspect_ratio: "16:9",
    });
    for (const key of ["damage_level", "duration", "aspect_ratio"])
      expect(valid({ [key]: null })).toBe(false);
  });
  it("refuses unknown fields because the input is closed", () => {
    expect(valid({ resolution: "768P" })).toBe(false);
    expect(valid({ generate_audio: true })).toBe(false);
  });
  it("bounds the prompt to 49910 characters", () => {
    for (const prompt of ["x", "x".repeat(49910)])
      expect(valid({ prompt })).toBe(true);
    expect(valid({ prompt: "x".repeat(49911) })).toBe(false);
  });
  it("bounds duration to integer seconds 5 through 15", () => {
    for (const duration of [5, 10, 15]) expect(valid({ duration })).toBe(true);
    for (const duration of [4, 16, 5.5, "5"])
      expect(valid({ duration })).toBe(false);
  });
  it("takes the three damage levels and six aspect ratios", () => {
    for (const damage_level of ["light", "medium", "heavy"])
      expect(valid({ damage_level })).toBe(true);
    expect(valid({ damage_level: "extreme" })).toBe(false);
    for (const aspect_ratio of ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      expect(valid({ aspect_ratio })).toBe(true);
    expect(valid({ aspect_ratio: "2:3" })).toBe(false);
  });
  it("accepts null or omission for the optional image and seed", () => {
    for (const key of ["image_url", "seed"]) {
      expect(valid({ [key]: null })).toBe(true);
      expect(valid({ [key]: undefined })).toBe(true);
    }
    expect(valid({ image_url: "https://example.com/frame.jpg" })).toBe(true);
    expect(valid({ image_url: 1 })).toBe(false);
    expect(valid({ seed: 7 })).toBe(true);
    for (const seed of [1.5, "7"]) expect(valid({ seed })).toBe(false);
  });
});
