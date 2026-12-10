import { afterEach, describe, expect, it, vi } from "vitest";

import type { XaiRealtimeServerEvent } from "../../packages/provider/xai/src/types";
import { createXai } from "../../packages/provider/xai/src/index";

class MockWebSocket {
  static instances: MockWebSocket[] = [];

  readonly url: string;
  readonly protocols: string[];
  readonly sent: string[] = [];

  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(url: string, protocols: string | string[]) {
    this.url = url;
    this.protocols = Array.isArray(protocols) ? protocols : [protocols];
    MockWebSocket.instances.push(this);
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.onclose?.();
  }

  emitMessage(event: XaiRealtimeServerEvent): void {
    this.onmessage?.({
      data: JSON.stringify(event),
    } as MessageEvent);
  }

  emitClose(): void {
    this.onclose?.();
  }

  emitError(): void {
    this.onerror?.();
  }
}

afterEach(() => {
  MockWebSocket.instances = [];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("xAI realtime websocket connection", () => {
  it("yields queued realtime events through the async iterator", async () => {
    vi.stubGlobal("WebSocket", MockWebSocket as unknown as typeof WebSocket);

    const provider = createXai({ apiKey: "sk-test-key" });
    const connection = provider.ws.v1.realtime();
    const socket = MockWebSocket.instances[0];
    const iterator = connection[Symbol.asyncIterator]();
    const event: XaiRealtimeServerEvent = {
      event_id: "evt_123",
      type: "response.created",
      response: {
        id: "resp_123",
        object: "response",
        status: "in_progress",
      },
    };

    socket.emitMessage(event);

    await expect(iterator.next()).resolves.toEqual({
      value: event,
      done: false,
    });
  });

  it("resolves pending iterators and future reads when the websocket closes or errors", async () => {
    vi.stubGlobal("WebSocket", MockWebSocket as unknown as typeof WebSocket);

    const provider = createXai({ apiKey: "sk-test-key" });

    const closedConnection = provider.ws.v1.realtime();
    const closingSocket = MockWebSocket.instances[0];
    const closingIterator = closedConnection[Symbol.asyncIterator]();
    const pendingClose = closingIterator.next();

    closingSocket.emitClose();

    await expect(pendingClose).resolves.toEqual({
      value: undefined,
      done: true,
    });

    const erroredConnection = provider.ws.v1.realtime();
    const erroredSocket = MockWebSocket.instances[1];
    const erroredIterator = erroredConnection[Symbol.asyncIterator]();
    const pendingError = erroredIterator.next();

    erroredSocket.emitError();

    await expect(pendingError).resolves.toEqual({
      value: undefined,
      done: true,
    });
    await expect(erroredIterator.next()).resolves.toEqual({
      value: undefined,
      done: true,
    });
  });
});
