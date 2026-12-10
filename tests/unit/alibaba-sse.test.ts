import { describe, it, expect } from "vitest";

import {
  sseToIterable,
  type SSEEvent,
} from "../../packages/provider/alibaba/src/sse";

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

describe("alibaba sse", () => {
  describe("sseToIterable edge cases", () => {
    it("should skip events without data", async () => {
      const response = createMockResponse([
        "event: ping\n\n",
        "data: has data\n\n",
        "event: empty\n\n",
      ]);
      const events: SSEEvent[] = [];
      for await (const event of sseToIterable(response)) {
        events.push(event);
      }
      expect(events).toHaveLength(1);
      expect(events[0]).toEqual({ event: "message", data: "has data" });
    });

    it("should handle comment lines (ignored)", async () => {
      const response = createMockResponse([
        ": this is a comment\ndata: hello\n\n",
      ]);
      const events: SSEEvent[] = [];
      for await (const event of sseToIterable(response)) {
        events.push(event);
      }
      expect(events).toHaveLength(1);
      expect(events[0]).toEqual({ event: "message", data: "hello" });
    });

    it("should handle trailing incomplete event", async () => {
      const response = createMockResponse(["data: first\n\ndata: incomple"]);
      const events: SSEEvent[] = [];
      for await (const event of sseToIterable(response)) {
        events.push(event);
      }
      expect(events).toHaveLength(2);
      expect(events[0].data).toBe("first");
      expect(events[1].data).toBe("incomple");
    });

    it("should handle empty response body", async () => {
      const response = new Response(null);
      const events: SSEEvent[] = [];
      for await (const event of sseToIterable(response)) {
        events.push(event);
      }
      expect(events).toHaveLength(0);
    });
  });
});
