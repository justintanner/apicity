import { describe, it, expect } from "vitest";
import { KieClaudeRequestSchema } from "../../packages/provider/kie/src/zod";

describe("KIE Claude provider", () => {
  describe("KieClaudeRequestSchema", () => {
    it("should expose safeParse", () => {
      expect(typeof KieClaudeRequestSchema.safeParse).toBe("function");
    });

    it("should expose parse", () => {
      expect(typeof KieClaudeRequestSchema.parse).toBe("function");
    });
  });

  describe("payload validation", () => {
    it("should validate valid messages payload", () => {
      const payload = {
        model: "claude-sonnet-4-6",
        messages: [{ role: "user", content: "Hello" }],
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(true);
    });

    it("should validate with conversation history", () => {
      const payload = {
        model: "claude-sonnet-4-6",
        messages: [
          { role: "user", content: "Hello" },
          { role: "assistant", content: "Hi there!" },
          { role: "user", content: "How are you?" },
        ],
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(true);
    });

    it("should reject payload without required model", () => {
      const payload = {
        messages: [{ role: "user", content: "Hello" }],
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("model"))).toBe(
        true
      );
    });

    it("should reject payload without required messages", () => {
      const payload = {
        model: "claude-sonnet-4-6",
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(
        result.error?.issues.some((i) => i.path.includes("messages"))
      ).toBe(true);
    });

    it("should reject invalid model enum", () => {
      const payload = {
        model: "claude-opus",
        messages: [{ role: "user", content: "Hello" }],
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("model"))).toBe(
        true
      );
    });

    it("should reject invalid message role", () => {
      const payload = {
        model: "claude-sonnet-4-6",
        messages: [{ role: "system", content: "Hello" }],
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject missing message content", () => {
      const payload = {
        model: "claude-sonnet-4-6",
        messages: [{ role: "user" }],
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should validate with the listed model options", () => {
      const validModels = [
        "claude-sonnet-4-6",
        "claude-haiku-4-5",
        "claude-haiku-5-5",
        "claude-opus-5",
      ];

      for (const model of validModels) {
        const result = KieClaudeRequestSchema.safeParse({
          model,
          messages: [{ role: "user", content: "Hi" }],
        });
        expect(result.success).toBe(true);
      }
    });

    it("should validate with tools", () => {
      const payload = {
        model: "claude-sonnet-4-6",
        messages: [{ role: "user", content: "What's the weather?" }],
        tools: [
          {
            name: "get_weather",
            description: "Get weather information",
            input_schema: {
              type: "object",
              properties: { location: { type: "string" } },
            },
          },
        ],
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(true);
    });

    it("should validate with thinkingFlag", () => {
      const payload = {
        model: "claude-sonnet-4-6",
        messages: [{ role: "user", content: "Solve this puzzle" }],
        thinkingFlag: true,
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(true);
    });

    it("should validate with stream enabled", () => {
      const payload = {
        model: "claude-sonnet-4-6",
        messages: [{ role: "user", content: "Hello" }],
        stream: true,
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(true);
    });

    it("should validate complete payload with all optional fields", () => {
      const payload = {
        model: "claude-haiku-4-5",
        messages: [
          { role: "user", content: "Calculate 2+2" },
          { role: "assistant", content: "4" },
        ],
        tools: [
          {
            name: "calculator",
            description: "Perform calculations",
            input_schema: { type: "object" },
          },
        ],
        thinkingFlag: false,
        stream: false,
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(true);
    });

    it("should reject tool without required name", () => {
      const payload = {
        model: "claude-sonnet-4-6",
        messages: [{ role: "user", content: "Hello" }],
        tools: [
          {
            description: "A tool",
            input_schema: { type: "object" },
          },
        ],
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject tool without required description", () => {
      const payload = {
        model: "claude-sonnet-4-6",
        messages: [{ role: "user", content: "Hello" }],
        tools: [
          {
            name: "my_tool",
            input_schema: { type: "object" },
          },
        ],
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject tool without required input_schema", () => {
      const payload = {
        model: "claude-sonnet-4-6",
        messages: [{ role: "user", content: "Hello" }],
        tools: [
          {
            name: "my_tool",
            description: "A tool",
          },
        ],
      };

      const result = KieClaudeRequestSchema.safeParse(payload);
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });
  });
});
