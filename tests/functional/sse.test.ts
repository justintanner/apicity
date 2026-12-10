// Tests for SSE parsers — pure stream parsing, no API calls
import { describe, it, expect } from "vitest";
import { sseToIterable as kimiSse } from "../../packages/provider/kimicoding/src/sse";
import { sseDataToIterable as kieSse } from "../../packages/provider/kie/src/sse";
import { parseAnthropicStream } from "../../packages/provider/anthropic/src/anthropic-stream";
import { sseToIterable as anthropicSse } from "../../packages/provider/anthropic/src/sse";
import { sseToIterable as fireworksSse } from "../../packages/provider/fireworks/src/sse";

function makeResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  let index = 0;
  const stream = new ReadableStream({
    pull(controller) {
      if (index < chunks.length) {
        controller.enqueue(encoder.encode(chunks[index]));
        index++;
      } else {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

describe("kimicoding sseToIterable", () => {
  it("skips events without data", async () => {
    const res = makeResponse(["event: ping\n\ndata: real\n\n"]);
    const events = [];
    for await (const ev of kimiSse(res)) {
      events.push(ev);
    }
    expect(events).toHaveLength(1);
    expect(events[0].data).toBe("real");
  });

  it("flushes trailing event without final delimiter", async () => {
    const res = makeResponse(["data: trailing"]);
    const events = [];
    for await (const ev of kimiSse(res)) {
      events.push(ev);
    }
    expect(events).toHaveLength(1);
    expect(events[0].data).toBe("trailing");
  });

  it("returns nothing for null body", async () => {
    const res = new Response(null);
    const events = [];
    for await (const ev of kimiSse(res)) {
      events.push(ev);
    }
    expect(events).toHaveLength(0);
  });
});

describe("kie sseToIterable", () => {
  it("ignores non-data lines", async () => {
    const res = makeResponse([": comment\nevent: update\ndata: payload\n\n"]);
    const items = [];
    for await (const data of kieSse(res)) {
      items.push(data);
    }
    expect(items).toEqual(["payload"]);
  });

  it("returns nothing for null body", async () => {
    const res = new Response(null);
    const items = [];
    for await (const data of kieSse(res)) {
      items.push(data);
    }
    expect(items).toHaveLength(0);
  });
});

describe("anthropic sseToIterable", () => {
  it("skips events without data", async () => {
    const res = makeResponse(["event: ping\n\ndata: real\n\n"]);
    const events = [];
    for await (const ev of anthropicSse(res)) {
      events.push(ev);
    }
    expect(events).toHaveLength(1);
    expect(events[0].data).toBe("real");
  });
});

describe("anthropic parseAnthropicStream", () => {
  it("stops at [DONE] marker", async () => {
    const res = makeResponse([
      'data: {"type":"message_start"}\n\ndata: [DONE]\n\ndata: {"type":"should_not_appear"}\n\n',
    ]);
    const events = [];
    for await (const ev of parseAnthropicStream(res)) {
      events.push(ev);
    }
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("message_start");
  });

  it("returns nothing for null body", async () => {
    const res = new Response(null);
    const events = [];
    for await (const ev of parseAnthropicStream(res)) {
      events.push(ev);
    }
    expect(events).toHaveLength(0);
  });
});

describe("fireworks sseToIterable", () => {
  it("skips events without data", async () => {
    const res = makeResponse(["event: ping\n\ndata: real\n\n"]);
    const events = [];
    for await (const ev of fireworksSse(res)) {
      events.push(ev);
    }
    expect(events).toHaveLength(1);
    expect(events[0].data).toBe("real");
  });

  it("returns nothing for null body", async () => {
    const res = new Response(null);
    const events = [];
    for await (const ev of fireworksSse(res)) {
      events.push(ev);
    }
    expect(events).toHaveLength(0);
  });
});
