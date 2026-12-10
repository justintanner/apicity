import { describe, expect, it } from "vitest";
import { FalBriaFibo2GenerateRequestSchema as schema } from "@apicity/fal/zod";

describe("Bria Fibo 2 generate contract", () => {
  it("matches archived defaults, seed bounds and nullable inputs", () => {
    expect(schema.parse({})).toEqual({
      aspect_ratio: "1:1",
      seed: 5555,
      sync_mode: false,
    });
    expect(
      schema.safeParse({
        prompt: null,
        vgl: null,
        style: null,
        image_url: null,
      }).success
    ).toBe(true);
    for (const seed of [-1, 2147483648, 1.5])
      expect(schema.safeParse({ seed }).success).toBe(false);
    for (const seed of [0, 2147483647])
      expect(schema.safeParse({ seed }).success).toBe(true);
    expect(
      schema.safeParse({ aspect_ratio: "21:9", style: "Kodak Film" }).success
    ).toBe(true);
    expect(schema.safeParse({ aspect_ratio: "6:7" }).success).toBe(false);
    expect(schema.safeParse({ style: "unknown" }).success).toBe(false);
  });
  it("validates nested VGL fields and required object/text members", () => {
    expect(
      schema.safeParse({
        vgl: {
          objects: [{ relationship: "beside vase" }],
          text_render: [{ text: "CAT" }],
        },
      }).success
    ).toBe(true);
    for (const vgl of [
      { objects: [{}] },
      { text_render: [{}] },
      { lighting: { direction: 42 } },
      { objects: [{ relationship: "alone", number_of_objects: 1.5 }] },
    ])
      expect(schema.safeParse({ vgl }).success).toBe(false);
  });
});
