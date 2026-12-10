import { describe, expect, it } from "vitest";
import { type FalHeygenV2VideoAgentRequest } from "@apicity/fal";
import { FalHeygenV2VideoAgentRequestSchema as schema } from "@apicity/fal/zod";
const recorded = {
  prompt:
    "A five-second clip in which a presenter says: A red panda waves once, then holds still.",
  config: { duration: 5 },
} satisfies FalHeygenV2VideoAgentRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("HeyGen Video Agent 2 contract", () => {
  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "config",
      "enable_safety_checker",
    ]);
    expect(schema.parse({ prompt: "x" })).toEqual({
      prompt: "x",
      enable_safety_checker: true,
    });
  });

  it("restates the field rules fal's validator confirmed in free 422 probes", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.parse({ prompt: "x", config: {} }).config).toEqual({
      orientation: "portrait",
      avatar: "Adriana SuitSofa Front",
    });
    expect(accepts({ config: { orientation: "square" } })).toBe(false);
    expect(accepts({ config: { duration: 4 } })).toBe(false);
    expect(accepts({ config: { duration: null } })).toBe(true);
    expect(accepts({ config: { duration: 5.5 } })).toBe(false);
    expect(accepts({ config: null })).toBe(false);
    expect(accepts({ config: { foo: 1 } })).toBe(true);
    expect(accepts({ enable_safety_checker: "maybe" })).toBe(false);
    expect(accepts({ config: { avatar: "Abigail Office Front" } })).toBe(true);
    expect(accepts({ foo: 1 })).toBe(true);
  });
});
