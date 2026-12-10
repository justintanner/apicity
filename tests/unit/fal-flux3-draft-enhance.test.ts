import { describe, expect, it } from "vitest";
import { FalFlux3DraftEnhanceRequestSchema as schema } from "@apicity/fal/zod";
const payload = { draft_cache_url: "https://example.com/draft_cache.bin" };

describe("FLUX 3 draft enhancement", () => {
  it("requires a cache and defaults safety without unsupported generation fields", () => {
    expect(schema.parse(payload)).toEqual({ ...payload, safety_tolerance: 2 });
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ draft_cache_url: 123 }).success).toBe(false);
    for (const safety_tolerance of [0, 4]) {
      expect(schema.safeParse({ ...payload, safety_tolerance }).success).toBe(
        true
      );
    }
    for (const safety_tolerance of [-1, 5, 0.5]) {
      expect(schema.safeParse({ ...payload, safety_tolerance }).success).toBe(
        false
      );
    }
    expect(Object.keys(schema.shape).sort()).toEqual([
      "draft_cache_url",
      "safety_tolerance",
    ]);
  });
});
