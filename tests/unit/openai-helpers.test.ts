// Tests for OpenAI helper functions — no API calls
// Tests textPart, imageUrlPart, imageBase64Part, firstContent from openai.ts
import { describe, it, expect } from "vitest";
import {
  textPart,
  imageBase64Part,
  firstContent,
} from "../../packages/provider/openai/src/openai";
import type {
  OpenAiChatResponse,
  OpenAiTextPart,
} from "../../packages/provider/openai/src/types";

describe("textPart", () => {
  it("should create text part object", () => {
    const result = textPart("hello");
    expect(result).toEqual({ type: "text", text: "hello" });
  });

  it("should handle empty string", () => {
    const result = textPart("");
    expect(result).toEqual({ type: "text", text: "" });
  });

  it("should handle special characters", () => {
    const result = textPart("Hello, 世界! 🌍");
    expect(result).toEqual({ type: "text", text: "Hello, 世界! 🌍" });
  });

  it("should handle long text", () => {
    const longText = "a".repeat(10000);
    const result = textPart(longText);
    expect(result).toEqual({ type: "text", text: longText });
  });

  it("should return correct type", () => {
    const result: OpenAiTextPart = textPart("test");
    expect(result.type).toBe("text");
  });
});

describe("imageBase64Part", () => {
  it("should handle complex base64 with padding", () => {
    const base64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const result = imageBase64Part(base64, "image/png");
    expect(result.image_url.url).toBe(`data:image/png;base64,${base64}`);
  });
});

describe("firstContent", () => {
  it("should return empty string when content is null", () => {
    const response: OpenAiChatResponse = {
      id: "chatcmpl-123",
      object: "chat.completion",
      created: 1234567890,
      model: "gpt-4",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: null as unknown as string,
          },
          finish_reason: "stop",
        },
      ],
    };
    expect(firstContent(response)).toBe("");
  });
});
