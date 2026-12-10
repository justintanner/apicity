import { describe, it, expect } from "vitest";
import { createFireworks } from "@apicity/fireworks";

describe("fireworks audio streaming transcriptions", () => {
  it("should construct WebSocket URL with query params", () => {
    let capturedUrl = "";
    class MockWebSocket {
      send = vi.fn();
      addEventListener = vi.fn();
      constructor(
        public url: string,
        _protocols?: string | string[]
      ) {
        capturedUrl = url;
      }
    }

    const provider = createFireworks({
      apiKey: "fw-test-key",
      WebSocket: MockWebSocket as unknown as typeof globalThis.WebSocket,
    });

    provider.inference.v1.audio.transcriptions.streaming({
      language: "en",
      prompt: "technical discussion",
      temperature: 0,
      timestamp_granularities: ["word", "segment"],
    });

    expect(capturedUrl).toContain(
      "wss://audio-streaming.api.fireworks.ai/v1/audio/transcriptions/streaming"
    );
    expect(capturedUrl).toContain("Authorization=fw-test-key");
    expect(capturedUrl).toContain("language=en");
    expect(capturedUrl).toContain("prompt=technical+discussion");
    expect(capturedUrl).toContain("temperature=0");
    expect(capturedUrl).toContain(
      "timestamp_granularities=" + encodeURIComponent("word,segment")
    );
  });

  it("should send clearState event", () => {
    const mockSend = vi.fn();
    class MockWebSocket {
      send = mockSend;
      addEventListener = vi.fn();
      constructor(_url: string, _protocols?: string | string[]) {}
    }

    const provider = createFireworks({
      apiKey: "fw-test-key",
      WebSocket: MockWebSocket as unknown as typeof globalThis.WebSocket,
    });

    const session = provider.inference.v1.audio.transcriptions.streaming();
    session.clearState("reset-123");

    expect(mockSend).toHaveBeenCalledTimes(1);
    const parsed = JSON.parse(mockSend.mock.calls[0][0]);
    expect(parsed.object).toBe("stt.state.clear");
    expect(parsed.reset_id).toBe("reset-123");
    expect(parsed.event_id).toBeDefined();
  });

  it("should yield transcription messages via async iterator", async () => {
    type Listener = (event: { data: string }) => void;
    const listeners: Record<string, Listener[]> = {};

    class MockWebSocket {
      send = vi.fn();
      addEventListener(event: string, fn: Listener) {
        if (!listeners[event]) listeners[event] = [];
        listeners[event].push(fn);
      }
      constructor(_url: string, _protocols?: string | string[]) {}
    }

    const provider = createFireworks({
      apiKey: "fw-test-key",
      WebSocket: MockWebSocket as unknown as typeof globalThis.WebSocket,
    });

    const session = provider.inference.v1.audio.transcriptions.streaming({
      language: "en",
    });

    const transcriptionResult = {
      task: "transcribe",
      language: "en",
      text: "Hello world",
      segments: [{ id: 0, text: "Hello world", language: "en" }],
    };

    const checkpoint = { checkpoint_id: "final" };

    // Simulate server messages
    setTimeout(() => {
      for (const fn of listeners["message"] ?? []) {
        fn({ data: JSON.stringify(transcriptionResult) });
      }
      for (const fn of listeners["message"] ?? []) {
        fn({ data: JSON.stringify(checkpoint) });
      }
      for (const fn of listeners["close"] ?? []) {
        (fn as () => void)();
      }
    }, 10);

    const messages = [];
    for await (const msg of session) {
      messages.push(msg);
      if ("checkpoint_id" in msg && msg.checkpoint_id === "final") {
        break;
      }
    }

    expect(messages).toHaveLength(2);
    expect(messages[0]).toEqual(transcriptionResult);
    expect(messages[1]).toEqual(checkpoint);
  });
});
