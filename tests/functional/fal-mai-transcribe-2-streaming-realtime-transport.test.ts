import { readFileSync } from "node:fs";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { WebSocketServer, type WebSocket } from "ws";
import {
  createFal,
  FalError,
  type FalMaiTranscribe2StreamingRealtimeClientEvent,
  type FalMaiTranscribe2StreamingRealtimeConnection,
  type FalMaiTranscribe2StreamingRealtimeServerEvent,
} from "@apicity/fal";
import { FalMicrosoftMaiTranscribe2StreamingRealtimeEventSchema } from "@apicity/fal/zod";
import {
  decodeMsgpack,
  encodeMsgpack,
} from "../../packages/provider/fal/src/msgpack";
import {
  connectFalMaiTranscribe2StreamingRealtime,
  falMaiTranscribe2StreamingRealtimeURL,
} from "../../packages/provider/fal/src/realtime";

type WireKind = "binary-msgpack" | "text-json";

type TimelineEntry =
  | { send: FalMaiTranscribe2StreamingRealtimeClientEvent }
  | { sendAudio: { chunks: number; bytes: number; sampleRate: number } }
  | {
      receive: {
        wire: WireKind;
        payload: Record<string, unknown>;
      };
    }
  | {
      error: {
        message: string;
        status?: number;
        type?: string;
        body?: {
          closeCode: number;
          reason: string;
          status?: string;
          error?: string;
        };
      };
    }
  | { close: { by: "client" | "server"; code: number; reason: string } };

interface TranscriptFixture {
  source: string;
  capturedOn: string;
  endpointId: string;
  model?: string;
  audio: {
    fixture: string;
    sampleRate: number;
    bytes: number;
    chunkBytes: number;
    chunks: number;
  } | null;
  billing?: {
    unit: string;
    quantity: number;
    unit_price: number;
    cost_usd: number;
    activeSessionMs: number;
    walletBeforeUsd: number;
    walletAfterUsd: number;
  };
  timeline: TimelineEntry[];
  transcript?: string;
  scrubbed: string[];
}

const FIXTURES_DIR = path.resolve(process.cwd(), "tests/fixtures");
const SOCKET_PATH = "/microsoft/mai-transcribe-2-streaming/realtime";

function loadTranscript(name: string): TranscriptFixture {
  return JSON.parse(
    readFileSync(path.join(FIXTURES_DIR, name), "utf8")
  ) as TranscriptFixture;
}

const success = loadTranscript(
  "fal-mai-transcribe-2-streaming-realtime.transcript.json"
);
const badAuth = loadTranscript(
  "fal-mai-transcribe-2-streaming-realtime-bad-auth.transcript.json"
);

function rawToBytes(data: Buffer | ArrayBuffer | Buffer[]): Uint8Array {
  if (Array.isArray(data)) {
    const buf = Buffer.concat(data);
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  if (Buffer.isBuffer(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return new Uint8Array(data);
}

function isClientEntry(entry: TimelineEntry): boolean {
  return "send" in entry || "sendAudio" in entry;
}

// Replays the server side of a captured fal realtime timeline: binary
// MessagePack frames for model events, JSON text frames for fal runner/gateway
// messages, and server-initiated closes on auth/protocol refusal.
function replayServer(
  peer: WebSocket,
  timeline: TimelineEntry[]
): { events: unknown[]; allBinary: boolean } {
  const events: unknown[] = [];
  let allBinary = true;
  let cursor = 0;
  let audioLeft = 0;

  const flush = () => {
    while (cursor < timeline.length && !isClientEntry(timeline[cursor])) {
      const entry = timeline[cursor];
      cursor += 1;
      if ("receive" in entry) {
        if (entry.receive.wire === "binary-msgpack") {
          peer.send(encodeMsgpack(entry.receive.payload), { binary: true });
        } else {
          peer.send(JSON.stringify(entry.receive.payload), { binary: false });
        }
      } else if ("close" in entry && entry.close.by === "server") {
        peer.close(entry.close.code, entry.close.reason);
        return;
      }
    }
  };

  peer.on("message", (data, isBinary) => {
    if (!isBinary) allBinary = false;
    const message = decodeMsgpack(
      rawToBytes(data as Buffer | ArrayBuffer | Buffer[])
    ) as FalMaiTranscribe2StreamingRealtimeClientEvent;
    events.push(message);
    if (message.type === "input_audio_buffer.append") {
      if (audioLeft === 0) {
        const entry = timeline[cursor];
        if (!entry || !("sendAudio" in entry)) {
          throw new Error("Unexpected audio chunk in replay");
        }
        audioLeft = entry.sendAudio.chunks;
        cursor += 1;
      }
      audioLeft -= 1;
      if (audioLeft === 0) flush();
      return;
    }
    cursor += 1;
    flush();
  });

  flush();
  return {
    events,
    get allBinary() {
      return allBinary;
    },
  };
}

describe("fal MAI-Transcribe-2-Streaming realtime WebSocket transport", () => {
  const connections: FalMaiTranscribe2StreamingRealtimeConnection[] = [];
  const servers: WebSocketServer[] = [];
  const httpServers: Server[] = [];

  afterEach(async () => {
    for (const connection of connections.splice(0)) connection.close();
    for (const server of servers.splice(0)) {
      for (const socket of server.clients) socket.terminate();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    for (const server of httpServers.splice(0)) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  async function startSocketServer() {
    const socket = new WebSocketServer({ port: 0, host: "127.0.0.1" });
    servers.push(socket);
    await once(socket, "listening");
    const address = socket.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected TCP address");
    }
    return {
      socket,
      wsBaseURL: `ws://127.0.0.1:${address.port}`,
      httpBaseURL: `http://127.0.0.1:${address.port}`,
    };
  }

  async function startRejectingHttpServer(
    status: number,
    body: string,
    headers: Record<string, string> = {}
  ) {
    const server = createServer((_req, res) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        ...headers,
      });
      res.end(body);
    });
    httpServers.push(server);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected TCP address");
    }
    return `ws://127.0.0.1:${address.port}${SOCKET_PATH}`;
  }

  describe("falMaiTranscribe2StreamingRealtimeURL", () => {
    it.each([
      [undefined, `wss://fal.run${SOCKET_PATH}`],
      ["https://fal.run", `wss://fal.run${SOCKET_PATH}`],
      ["https://fal.run/", `wss://fal.run${SOCKET_PATH}`],
      [`https://fal.run${SOCKET_PATH}`, `wss://fal.run${SOCKET_PATH}`],
      [
        "https://proxy.example/prefix",
        `wss://proxy.example/prefix${SOCKET_PATH}`,
      ],
      ["http://127.0.0.1:8080", `ws://127.0.0.1:8080${SOCKET_PATH}`],
      ["ws://127.0.0.1:8080", `ws://127.0.0.1:8080${SOCKET_PATH}`],
      ["ws://127.0.0.1:8080/", `ws://127.0.0.1:8080${SOCKET_PATH}`],
      ["ws://127.0.0.1:8080/custom", "ws://127.0.0.1:8080/custom"],
      [
        `wss://fal.run${SOCKET_PATH}?foo=bar`,
        `wss://fal.run${SOCKET_PATH}?foo=bar`,
      ],
    ] as const)("maps baseURL %s -> %s", (baseURL, expected) => {
      expect(falMaiTranscribe2StreamingRealtimeURL(baseURL)).toBe(expected);
    });

    it("refuses a baseURL that is not http(s) or ws(s) with FalError 400", () => {
      for (const bad of ["not-a-url", "ftp://fal.run"]) {
        expect(() => falMaiTranscribe2StreamingRealtimeURL(bad)).toThrow(
          FalError
        );
        try {
          falMaiTranscribe2StreamingRealtimeURL(bad);
        } catch (error) {
          const falErr = error as FalError;
          expect(falErr.status).toBe(400);
          expect(falErr.type).toBe("validation_error");
        }
      }
    });
  });

  it("replays the captured live session through fal.ws.microsoft.maiTranscribe2Streaming.realtime", async () => {
    const audioMeta = success.audio;
    expect(audioMeta).not.toBeNull();
    const audioEntries = success.timeline.flatMap((entry) =>
      "sendAudio" in entry ? [entry.sendAudio] : []
    );
    const totalChunks = audioEntries.reduce((n, entry) => n + entry.chunks, 0);
    const totalBytes = audioEntries.reduce((n, entry) => n + entry.bytes, 0);
    expect(totalChunks).toBe(audioMeta?.chunks);
    expect(totalBytes).toBe(audioMeta?.bytes);

    const { socket, httpBaseURL } = await startSocketServer();
    let authHeader: string | undefined;
    let requestUrl = "";
    let replayed: { events: unknown[]; allBinary: boolean } | undefined;
    socket.once("connection", (peer, request) => {
      authHeader = request.headers.authorization;
      requestUrl = request.url ?? "";
      replayed = replayServer(peer, success.timeline);
    });

    const fal = createFal({
      apiKey: "fal-fixture-key",
      runBaseURL: httpBaseURL,
    });
    const events: FalMaiTranscribe2StreamingRealtimeServerEvent[] = [];
    const errors: Error[] = [];
    const connection = await fal.ws.microsoft.maiTranscribe2Streaming.realtime({
      onEvent: (event) => events.push(event),
      onError: (error) => errors.push(error),
    });
    connections.push(connection);

    // Server sends x-fal-message (skipped), session.created, session.updated
    await expect.poll(() => events.length).toBeGreaterThanOrEqual(2);
    expect(events[0]?.type).toBe("session.created");
    expect(events[1]?.type).toBe("session.updated");

    const expectedEvents = success.timeline.flatMap((entry) =>
      "receive" in entry && entry.receive.payload.type !== "x-fal-message"
        ? [entry.receive.payload]
        : []
    );
    const timingCount = success.timeline.filter(
      (entry) =>
        "receive" in entry && entry.receive.payload.type === "x-fal-message"
    ).length;
    expect(timingCount).toBeGreaterThan(0);

    const chunk = new Uint8Array(audioMeta?.chunkBytes ?? 3200);
    for (const entry of success.timeline) {
      if ("send" in entry) {
        if (entry.send.type === "input_audio_buffer.commit") {
          connection.commit();
        } else {
          connection.send(entry.send);
        }
      } else if ("sendAudio" in entry) {
        for (let i = 0; i < entry.sendAudio.chunks; i++) {
          connection.sendAudio(chunk);
        }
      }
    }

    await expect
      .poll(() => events.length)
      .toBeGreaterThanOrEqual(expectedEvents.length);
    expect(events).toEqual(expectedEvents);

    const completed = events.find(
      (event) =>
        event.type === "conversation.item.input_audio_transcription.completed"
    );
    expect(completed?.transcript).toBe(
      "Hello, welcome to the meeting. Today, we will discuss the project timeline and deliverables."
    );
    expect(completed?.usage).toEqual({ type: "duration", seconds: 6 });

    connection.close();
    await connection.closed;

    expect(errors).toEqual([]);
    expect(authHeader).toBe("Key fal-fixture-key");
    expect(requestUrl).toBe(SOCKET_PATH);
    expect(replayed?.allBinary).toBe(true);
    // session.update + 60 audio chunks + commit
    expect(replayed?.events).toHaveLength(totalChunks + 2);
    expect(replayed?.events[0]).toEqual({
      type: "session.update",
      session: {
        type: "transcription",
        audio: {
          input: {
            format: { type: "audio/pcm", rate: 16000 },
            transcription: { language: "en" },
          },
        },
      },
    });
    expect(replayed?.events[1]).toEqual({
      type: "input_audio_buffer.append",
      audio: Buffer.from(chunk).toString("base64"),
    });
    expect(replayed?.events.at(-1)).toEqual({
      type: "input_audio_buffer.commit",
    });

    expect(() => connection.commit()).toThrow(FalError);
    expect(() => connection.sendAudio(new Uint8Array(4))).toThrow(FalError);
  });

  it("replays the captured bad-auth refusal: JSON status error + close 1008 -> FalError 401", async () => {
    const recorded = badAuth.timeline.find((entry) => "error" in entry);
    if (!recorded || !("error" in recorded)) {
      throw new Error("bad-auth fixture has no error entry");
    }
    expect(recorded.error.body?.closeCode).toBe(1008);

    const { socket, wsBaseURL } = await startSocketServer();
    socket.once("connection", (peer) => {
      replayServer(peer, badAuth.timeline);
    });

    const events: FalMaiTranscribe2StreamingRealtimeServerEvent[] = [];
    const errors: FalError[] = [];
    let closedCallbackFired = false;
    const connection = await connectFalMaiTranscribe2StreamingRealtime({
      apiKey: "invalid-id:invalid-secret",
      baseURL: wsBaseURL,
      onEvent: (event) => events.push(event),
      onError: (error) => errors.push(error as FalError),
      onClose: () => {
        closedCallbackFired = true;
      },
    });
    connections.push(connection);
    await connection.closed;

    expect(closedCallbackFired).toBe(true);
    expect(events).toEqual([]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(FalError);
    expect(errors[0]?.status).toBe(401);
    expect(errors[0]?.type).toBe("authorization_error");
    expect(errors[0]?.message).toBe(recorded.error.message);
    expect(errors[0]?.body).toEqual(recorded.error.body);
  });

  it("rejects an HTTP handshake refusal with FalError carrying status, type, request_id, and body", async () => {
    const url401 = await startRejectingHttpServer(
      401,
      JSON.stringify({ detail: "Invalid key" }),
      { "x-fal-request-id": "req-auth-401" }
    );
    await expect(
      connectFalMaiTranscribe2StreamingRealtime({
        apiKey: "bad-key",
        baseURL: url401,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "FalError",
      status: 401,
      type: "authorization_error",
      request_id: "req-auth-401",
      body: { detail: "Invalid key" },
    });

    const url404 = await startRejectingHttpServer(404, "not found");
    await expect(
      connectFalMaiTranscribe2StreamingRealtime({
        apiKey: "fal-key",
        baseURL: url404,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "FalError",
      status: 404,
      type: "not_found",
      body: "not found",
    });
  });

  it("handles x-fal-error, JSON text events, abnormal close, and invalid frames", async () => {
    const { socket, wsBaseURL } = await startSocketServer();

    // 1. x-fal-error text frame surfaces via onError and closes the socket.
    socket.once("connection", (peer) => {
      peer.send(
        JSON.stringify({
          type: "x-fal-error",
          error: "RUNNER_ERROR",
          reason: "session timed out",
        })
      );
    });
    const xFalErrors: FalError[] = [];
    const c1 = await connectFalMaiTranscribe2StreamingRealtime({
      apiKey: "fal-key",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (err) => xFalErrors.push(err as FalError),
    });
    connections.push(c1);
    await c1.closed;
    expect(xFalErrors).toHaveLength(1);
    expect(xFalErrors[0]).toMatchObject({
      name: "FalError",
      status: 502,
      type: "server_error",
      message: "session timed out",
      body: {
        type: "x-fal-error",
        error: "RUNNER_ERROR",
        reason: "session timed out",
      },
    });

    // 2. JSON text server events are accepted alongside binary MessagePack.
    socket.once("connection", (peer) => {
      peer.send(
        JSON.stringify({
          type: "conversation.item.input_audio_transcription.delta",
          delta: "hello",
        })
      );
      peer.close(1000, "done");
    });
    const jsonEvents: FalMaiTranscribe2StreamingRealtimeServerEvent[] = [];
    const jsonErrors: Error[] = [];
    const c2 = await connectFalMaiTranscribe2StreamingRealtime({
      apiKey: "fal-key",
      baseURL: wsBaseURL,
      onEvent: (event) => jsonEvents.push(event),
      onError: (err) => jsonErrors.push(err),
    });
    connections.push(c2);
    await c2.closed;
    expect(jsonErrors).toEqual([]);
    expect(jsonEvents).toEqual([
      {
        type: "conversation.item.input_audio_transcription.delta",
        delta: "hello",
      },
    ]);

    // 3. Abnormal close without a gateway error frame.
    socket.once("connection", (peer) => peer.close(1011, "internal error"));
    const closeErrors: FalError[] = [];
    const c3 = await connectFalMaiTranscribe2StreamingRealtime({
      apiKey: "fal-key",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (err) => closeErrors.push(err as FalError),
    });
    connections.push(c3);
    await c3.closed;
    expect(closeErrors).toHaveLength(1);
    expect(closeErrors[0]).toMatchObject({
      name: "FalError",
      status: 502,
      type: "server_error",
      message: "internal error",
      body: { closeCode: 1011, reason: "internal error" },
    });

    // 4. Truncated binary MessagePack frame fails closed.
    socket.once("connection", (peer) => {
      peer.send(new Uint8Array([0x82, 0xa4, 0x74, 0x79]), { binary: true });
    });
    const badBinaryErrors: Error[] = [];
    const c4 = await connectFalMaiTranscribe2StreamingRealtime({
      apiKey: "fal-key",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (err) => badBinaryErrors.push(err),
    });
    connections.push(c4);
    await c4.closed;
    expect(badBinaryErrors).toHaveLength(1);
    expect(badBinaryErrors[0]?.message).toBe("Invalid realtime event");

    // 5. Event object missing a string `type` fails closed.
    socket.once("connection", (peer) => {
      peer.send(encodeMsgpack({ delta: "no-type" }), { binary: true });
    });
    const missingTypeErrors: Error[] = [];
    const c5 = await connectFalMaiTranscribe2StreamingRealtime({
      apiKey: "fal-key",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (err) => missingTypeErrors.push(err),
    });
    connections.push(c5);
    await c5.closed;
    expect(missingTypeErrors).toHaveLength(1);
    expect(missingTypeErrors[0]?.message).toBe("Invalid realtime event");
  });

  it("cancels immediately when AbortSignal is already aborted and closes when aborted mid-session", async () => {
    const preAborted = new AbortController();
    preAborted.abort();
    await expect(
      connectFalMaiTranscribe2StreamingRealtime({
        apiKey: "fal-key",
        signal: preAborted.signal,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "FalError",
      status: 499,
      message: "Realtime connection cancelled",
    });

    const { socket, wsBaseURL } = await startSocketServer();
    socket.once("connection", () => undefined);
    const liveAbort = new AbortController();
    const errors: Error[] = [];
    const connection = await connectFalMaiTranscribe2StreamingRealtime({
      apiKey: "fal-key",
      baseURL: wsBaseURL,
      signal: liveAbort.signal,
      onEvent: () => undefined,
      onError: (err) => errors.push(err),
    });
    connections.push(connection);
    liveAbort.abort();
    await connection.closed;
    expect(errors).toEqual([]);
  });

  it("exposes the event schema and typed methods on the factory leaf", () => {
    const fal = createFal({ apiKey: "fal-type-check" });
    expect(fal.ws.microsoft.maiTranscribe2Streaming.realtime.schema).toBe(
      FalMicrosoftMaiTranscribe2StreamingRealtimeEventSchema
    );
    expectTypeOf<FalMaiTranscribe2StreamingRealtimeConnection["sendAudio"]>()
      .parameter(0)
      .toEqualTypeOf<Uint8Array>();
  });

  describe("MessagePack codec", () => {
    it("round-trips scalars, strings, binaries, arrays, and nested maps", () => {
      const sample = {
        nil: null,
        yes: true,
        no: false,
        zero: 0,
        posFix: 127,
        u8: 200,
        u16: 40_000,
        u32: 3_000_000_000,
        u64: 9_007_199_254_740_991,
        negFix: -32,
        i8: -100,
        i16: -20_000,
        i32: -1_000_000_000,
        i64: -9_007_199_254_740_991,
        flt: 3.141592653589793,
        fixStr: "short",
        str8: "a".repeat(120),
        str16: "b".repeat(400),
        utf8: "日本語 🎙️ café",
        bin8: new Uint8Array([1, 2, 3, 255]),
        bin16: new Uint8Array(300).fill(0xab),
        arr: [1, "two", { three: [true, false, null] }],
        arr16: Array.from({ length: 20 }, (_, i) => i),
        bigMap: Object.fromEntries(
          Array.from({ length: 20 }, (_, i) => [`k${i}`, i])
        ),
        omitted: undefined,
      };

      const encoded = encodeMsgpack(sample);
      const decoded = decodeMsgpack(encoded) as Record<string, unknown>;
      const expected: Record<string, unknown> = { ...sample };
      delete expected.omitted;
      expect(decoded).toEqual(expected);
      expect("omitted" in decoded).toBe(false);
    });

    it("decodes float32 frames and safely handles __proto__ keys", () => {
      // float32 1.5 -> 0xca 0x3f 0xc0 0x00 0x00
      expect(
        decodeMsgpack(new Uint8Array([0xca, 0x3f, 0xc0, 0x00, 0x00]))
      ).toBe(1.5);

      const payload = encodeMsgpack(
        Object.defineProperty({}, "__proto__", {
          value: { polluted: true },
          enumerable: true,
        })
      );
      const decoded = decodeMsgpack(payload) as Record<string, unknown>;
      expect(Object.prototype.hasOwnProperty.call(decoded, "__proto__")).toBe(
        true
      );
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    });

    it("rejects truncated payloads, trailing bytes, unsupported tags, and excessive nesting", () => {
      expect(() => decodeMsgpack(new Uint8Array([0xd9, 0x05, 0x61]))).toThrow(
        /Truncated/
      );
      expect(() => decodeMsgpack(new Uint8Array([0x01, 0x02]))).toThrow(
        /Trailing bytes/
      );
      expect(() => decodeMsgpack(new Uint8Array([0xc1]))).toThrow(
        /Unsupported MessagePack tag/
      );
      const deep = new Uint8Array(80).fill(0x91);
      expect(() => decodeMsgpack(deep)).toThrow(/nesting depth/);
    });
  });
});
