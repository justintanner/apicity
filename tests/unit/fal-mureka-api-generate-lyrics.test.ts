import { describe, expect, it } from "vitest";
import { type FalMurekaApiGenerateLyricsRequest } from "@apicity/fal";
import { FalMurekaApiGenerateLyricsRequestSchema as schema } from "@apicity/fal/zod";
const recorded = {
  prompt: "A short song about morning coffee",
} satisfies FalMurekaApiGenerateLyricsRequest;

describe("Mureka lyrics generation", () => {
  it("requires a nonempty string prompt without injecting defaults", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.parse(recorded)).toEqual(recorded);
    expect(schema.safeParse({ prompt: "a" }).success).toBe(true);
    expect(schema.safeParse({ prompt: "a".repeat(10000) }).success).toBe(true);
    // additionalProperties is not false in the live contract.
    expect(schema.safeParse({ ...recorded, extra: true }).success).toBe(true);
  });
  it.each(["", null, {}, 1, [], false])(
    "rejects invalid prompt %j",
    (prompt) => {
      expect(schema.safeParse({ prompt }).success).toBe(false);
    }
  );
});
