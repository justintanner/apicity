// Tests for error classes and helper functions — pure constructors, no API calls
import { describe, it, expect } from "vitest";
import {
  textBlock,
  imageBase64,
  imageUrl,
} from "../../packages/provider/kimicoding/src/kimicoding";
import {
  textPart,
  imageUrlPart,
} from "../../packages/provider/openai/src/openai";

describe("kimicoding content helpers", () => {
  describe("textBlock", () => {
    it("returns text content block", () => {
      expect(textBlock("hello")).toEqual({ type: "text", text: "hello" });
    });

    it("handles empty string", () => {
      expect(textBlock("")).toEqual({ type: "text", text: "" });
    });
  });

  describe("imageBase64", () => {
    it("returns base64 image content block", () => {
      expect(imageBase64("abc123", "image/png")).toEqual({
        type: "image",
        source: { type: "base64", media_type: "image/png", data: "abc123" },
      });
    });

    it("supports all media types", () => {
      for (const mt of [
        "image/jpeg",
        "image/png",
        "image/gif",
        "image/webp",
      ] as const) {
        const block = imageBase64("data", mt);
        if (block.source.type !== "base64") {
          throw new Error("expected a base64 source");
        }
        expect(block.source.media_type).toBe(mt);
      }
    });
  });

  describe("imageUrl", () => {
    it("returns url image content block", () => {
      expect(imageUrl("https://example.com/img.png")).toEqual({
        type: "image",
        source: { type: "url", url: "https://example.com/img.png" },
      });
    });
  });
});

describe("openai content helpers", () => {
  describe("textPart", () => {
    it("returns text content part", () => {
      expect(textPart("hello")).toEqual({ type: "text", text: "hello" });
    });

    it("handles empty string", () => {
      expect(textPart("")).toEqual({ type: "text", text: "" });
    });
  });

  describe("imageUrlPart", () => {
    it("supports all detail levels", () => {
      const levels = ["auto", "low", "high"] as const;
      for (const level of levels) {
        const part = imageUrlPart("https://example.com/img.png", level);
        expect(part.image_url.detail).toBe(level);
      }
    });
  });
});
