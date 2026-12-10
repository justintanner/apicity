import { describe, it, expect } from "vitest";

// Fireworks Zod schemas
import { FireworksChatRequestSchema } from "../../packages/provider/fireworks/src/zod";

// Fireworks SSE
import {
  sseDataToIterable,
  sseToIterable,
} from "../../packages/provider/fireworks/src/sse";

// Helper to create a mock Response with a ReadableStream
function createMockResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(stream);
}

describe("Fireworks Zod schema validation gaps", () => {
  describe("enum validation errors", () => {
    it("should return error for invalid enum value", () => {
      const result = FireworksChatRequestSchema.safeParse({
        model: "gpt-4o",
        messages: [{ role: "invalid-role", content: "Hello" }],
      });
      expect(result.success).toBe(false);
    });

    it("should return error for multiple invalid values", () => {
      const result = FireworksChatRequestSchema.safeParse({
        model: "gpt-4o",
        messages: [
          { role: "user", content: "Hello" },
          { role: "invalid", content: "World" },
        ],
      });
      expect(result.success).toBe(false);
    });
  });

  describe("array item type errors", () => {
    it("should return type error for invalid messages type", () => {
      const result = FireworksChatRequestSchema.safeParse({
        model: "gpt-4o",
        messages: "not-an-array",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("payload type check error", () => {
    it("should reject null payload", () => {
      const result = FireworksChatRequestSchema.safeParse(null);
      expect(result.success).toBe(false);
    });

    it("should reject array payload", () => {
      const result = FireworksChatRequestSchema.safeParse(["invalid"]);
      expect(result.success).toBe(false);
    });

    it("should reject string payload", () => {
      const result = FireworksChatRequestSchema.safeParse("invalid");
      expect(result.success).toBe(false);
    });

    it("should reject number payload", () => {
      const result = FireworksChatRequestSchema.safeParse(123);
      expect(result.success).toBe(false);
    });

    it("should reject boolean payload", () => {
      const result = FireworksChatRequestSchema.safeParse(true);
      expect(result.success).toBe(false);
    });
  });
});

describe("Fireworks SSE line 55 coverage", () => {
  it("should ignore comments in complete event chunks", async () => {
    const response = createMockResponse([
      ': comment\nevent: custom_event\ndata: {"key":"value"}\n\n',
    ]);
    const events: { event: string; data: string }[] = [];
    for await (const event of sseToIterable(response)) {
      events.push(event);
    }
    expect(events).toHaveLength(1);
    expect(events[0].event).toBe("custom_event");
    expect(events[0].data).toBe('{"key":"value"}');
  });

  it("should ignore comments in trailing event chunks", async () => {
    const response = createMockResponse([
      ': comment\nevent: custom_event\ndata: {"key":"value"}',
    ]);
    const events: { event: string; data: string }[] = [];
    for await (const event of sseToIterable(response)) {
      events.push(event);
    }
    expect(events).toHaveLength(1);
    expect(events[0].event).toBe("custom_event");
    expect(events[0].data).toBe('{"key":"value"}');
  });

  it("should handle trailing event with empty data", async () => {
    const response = createMockResponse(["event: empty_event"]);
    const events: { event: string; data: string }[] = [];
    for await (const event of sseToIterable(response)) {
      events.push(event);
    }
    expect(events).toHaveLength(0);
  });
});

describe("Fireworks SSE data helper coverage", () => {
  it("should yield data lines and ignore non-data lines", async () => {
    const response = createMockResponse([
      ": comment\nevent: update\ndata: first\ndata: second\n\n",
    ]);
    const items: string[] = [];
    for await (const item of sseDataToIterable(response)) {
      items.push(item);
    }
    expect(items).toEqual(["first", "second"]);
  });

  it("should handle split trailing data", async () => {
    const response = createMockResponse(["da", "ta: split"]);
    const items: string[] = [];
    for await (const item of sseDataToIterable(response)) {
      items.push(item);
    }
    expect(items).toEqual(["split"]);
  });

  it("should ignore trailing non-data lines", async () => {
    const response = createMockResponse(["event: no_data"]);
    const items: string[] = [];
    for await (const item of sseDataToIterable(response)) {
      items.push(item);
    }
    expect(items).toHaveLength(0);
  });

  it("should handle empty response body", async () => {
    const response = new Response(null);
    const items: string[] = [];
    for await (const item of sseDataToIterable(response)) {
      items.push(item);
    }
    expect(items).toHaveLength(0);
  });
});
