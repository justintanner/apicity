import { describe, it, expect } from "vitest";

// Direct imports for unit-level coverage
import { FireworksChatRequestSchema } from "../../packages/provider/fireworks/src/zod";

describe("fireworks Zod schema validation edge cases", () => {
  describe("non-object payloads", () => {
    it("should reject string payload", () => {
      const result = FireworksChatRequestSchema.safeParse("not an object");
      expect(result.success).toBe(false);
    });

    it("should reject array payload", () => {
      const result = FireworksChatRequestSchema.safeParse([1, 2, 3]);
      expect(result.success).toBe(false);
    });

    it("should reject number payload", () => {
      const result = FireworksChatRequestSchema.safeParse(42);
      expect(result.success).toBe(false);
    });

    it("should reject undefined payload", () => {
      const result = FireworksChatRequestSchema.safeParse(undefined);
      expect(result.success).toBe(false);
    });
  });

  describe("enum validation errors", () => {
    it("should reject invalid enum value in nested object", () => {
      const result = FireworksChatRequestSchema.safeParse({
        model: "test-model",
        messages: [{ role: "invalid-role", content: "Hello" }],
      });
      expect(result.success).toBe(false);
    });

    it("should reject invalid reasoning_effort enum", () => {
      const result = FireworksChatRequestSchema.safeParse({
        model: "test-model",
        messages: [{ role: "user", content: "Hello" }],
        reasoning_effort: "maximum",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("array item type validation", () => {
    it("should reject non-object items in messages array", () => {
      const result = FireworksChatRequestSchema.safeParse({
        model: "test-model",
        messages: ["not an object", 123],
      });
      expect(result.success).toBe(false);
    });
  });
});
