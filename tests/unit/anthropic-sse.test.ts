import { describe, it, expect } from "vitest";

import {
  sseToIterable,
  type SSEEvent,
} from "../../packages/provider/anthropic/src/sse";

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

describe("anthropic sse", () => {
  describe("sseToIterable edge cases", () => {
    it("should handle events with id and retry fields (ignored)", async () => {
      const response = createMockResponse([
        "id: 123\nretry: 5000\ndata: hello\n\n",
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
  });
});
