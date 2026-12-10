import { describe, it, expect } from "vitest";
import { extractChat } from "../../packages/provider/cost/src/extract/chat";
import { extractOpenAi } from "../../packages/provider/cost/src/extract/openai";
import { extractXai } from "../../packages/provider/cost/src/extract/xai";
import {
  flattenMessages,
  asObject,
} from "../../packages/provider/cost/src/extract/messages";

describe("flattenMessages", () => {
  it("returns empty string for non-array input", () => {
    expect(flattenMessages(null)).toBe("");
    expect(flattenMessages(undefined)).toBe("");
    expect(flattenMessages("string")).toBe("");
    expect(flattenMessages(42)).toBe("");
    expect(flattenMessages({})).toBe("");
  });

  it("skips null and non-object messages", () => {
    const messages = [
      { role: "user", content: "Valid" },
      null,
      "not-an-object",
      42,
      { role: "assistant", content: "Also valid" },
    ];
    expect(flattenMessages(messages)).toBe("Valid\nAlso valid");
  });
});

describe("asObject", () => {
  it("returns plain objects", () => {
    const obj = { a: 1 };
    expect(asObject(obj)).toBe(obj);
  });

  it("returns undefined for non-objects", () => {
    expect(asObject(null)).toBeUndefined();
    expect(asObject([])).toBeUndefined();
    expect(asObject("str")).toBeUndefined();
    expect(asObject(42)).toBeUndefined();
  });
});

describe("extractChat", () => {
  it("extracts prompt field for kimicoding", () => {
    const result = extractChat("kimicoding", {
      model: "kimi-k2.6",
      prompt: "hello world",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.text).toBe("hello world");
    expect(result.data.maxOutputTokens).toBeUndefined();
  });

  it("extracts text field for fireworks", () => {
    const result = extractChat("fireworks", {
      model: "deepseek-v3",
      text: "test input",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.text).toBe("test input");
  });

  it("extracts input field for alibaba", () => {
    const result = extractChat("alibaba", {
      model: "qwen3.5-0.8b",
      input: "direct input",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.text).toBe("direct input");
  });

  it("fails when model is missing", () => {
    const result = extractChat("alibaba", {
      messages: [{ role: "user", content: "hello" }],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.warnings).toContain("alibaba: payload.model is required");
  });
});

describe("extractOpenAi", () => {
  it("handles empty payload gracefully", () => {
    const result = extractOpenAi({});
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.warnings).toContain("openai: payload.model is required");
  });
});

describe("extractXai", () => {
  it("extracts input array", () => {
    const result = extractXai({
      model: "grok-4-fast",
      input: [{ role: "user", content: "array input" }],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.text).toBe("array input");
  });

  it("extracts prompt field", () => {
    const result = extractXai({
      model: "grok-4-1-fast",
      prompt: "prompt text",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.text).toBe("prompt text");
  });

  it("handles empty payload gracefully", () => {
    const result = extractXai({});
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.warnings).toContain("xai: payload.model is required");
  });
});
