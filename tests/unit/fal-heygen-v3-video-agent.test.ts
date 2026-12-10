import { describe, expect, it } from "vitest";
import { z } from "zod";
import { type FalHeygenV3VideoAgentRequest } from "@apicity/fal";
import { FalHeygenV3VideoAgentRequestSchema as schema } from "@apicity/fal/zod";
const recorded = {
  prompt:
    "A five-second clip in which a presenter says: A red panda waves once, then holds still. Keep it under ten seconds.",
  orientation: "landscape",
} satisfies FalHeygenV3VideoAgentRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("HeyGen Video Agent 3 contract", () => {
  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "avatar",
      "voice",
      "style_id",
      "orientation",
      "file_urls",
      "incognito_mode",
      "enable_safety_checker",
    ]);
    expect(schema.parse({ prompt: "x" })).toEqual({
      prompt: "x",
      avatar: "auto",
      voice: "auto",
      incognito_mode: false,
      enable_safety_checker: true,
    });
  });

  it("restates the field rules fal's validator confirmed in free 422 probes", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(accepts({ prompt: "x".repeat(10001) })).toBe(false);
    expect(accepts({ orientation: "square" })).toBe(false);
    expect(accepts({ orientation: null })).toBe(true);
    expect(accepts({ file_urls: Array(20).fill("u") })).toBe(true);
    expect(accepts({ file_urls: Array(21).fill("u") })).toBe(false);
    expect(accepts({ avatar: "Abigail Office Front", voice: "Ivy" })).toBe(
      true
    );
    expect(z.toJSONSchema(schema.shape.avatar).enum).toHaveLength(1287);
    expect(z.toJSONSchema(schema.shape.voice).enum).toHaveLength(103);
    expect(accepts({ style_id: null, file_urls: null })).toBe(true);
    expect(accepts({ file_urls: [1] })).toBe(false);
    expect(accepts({ prompt: "" })).toBe(true);
    expect(accepts({ incognito_mode: "maybe" })).toBe(false);
    expect(accepts({ foo: 1 })).toBe(true);
  });
});
