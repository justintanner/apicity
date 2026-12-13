import { readFileSync } from "node:fs";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocketServer, type WebSocket } from "ws";
import {
  AlibabaError,
  AlibabaQwenAudioRealtimeModelSchema,
  AlibabaRealtimeParamsSchema,
  AlibabaRealtimeSessionUpdateEventSchema,
  createAlibaba,
  type AlibabaRealtimeClientEvent,
  type AlibabaRealtimeConnection,
  type AlibabaRealtimeServerEvent,
} from "@apicity/alibaba";
import {
  alibabaInferenceURL,
  alibabaRealtimeURL,
  connectAlibabaRealtime,
} from "../../packages/provider/alibaba/src/realtime";

type TimelineEntry =
  | { send: AlibabaRealtimeClientEvent }
  | { sendAudio: { chunks: number; bytes: number } }
  | { receive: AlibabaRealtimeServerEvent }
  | {
      error: {
        message: string;
        status?: number;
        code?: string;
        body?: unknown;
      };
    }
  | { close: { by: "client" | "server"; code: number; reason: string } };

interface TranscriptFixture {
  source: string;
  capturedOn: string;
  model: string;
  audio: {
    fixture: string;
    format: string;
    sample_rate: number;
    bytes: number;
    chunkBytes: number;
  } | null;
  outputAudio?: { events: number; bytes: number };
  handshake?: {
    status: number;
    code: string | null;
    message: string;
    body: unknown;
  };
  timeline: TimelineEntry[];
  scrubbed: string[];
}

const FIXTURES_DIR = path.resolve(process.cwd(), "tests/fixtures");
const MODEL = "qwen-audio-3.0-realtime-plus";

function loadTranscript(name: string): TranscriptFixture {
  return JSON.parse(
    readFileSync(path.join(FIXTURES_DIR, name), "utf8")
  ) as TranscriptFixture;
}

// The PCM samples of a canonical 16-bit WAV file (the bytes of its data chunk).
function wavPcm(wav: Buffer): Buffer {
  let offset = 12;
  while (offset + 8 <= wav.length) {
    const id = wav.toString("ascii", offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    if (id === "data") return wav.subarray(offset + 8, offset + 8 + size);
    offset += 8 + size + (size % 2);
  }
  throw new Error("WAV file has no data chunk");
}

function isClientEntry(entry: TimelineEntry): boolean {
  return "send" in entry || "sendAudio" in entry;
}

// Plays the server side of a captured timeline: on connect and after each
// client event it sends the server events that followed, and it ends the
// socket the way the server did (1006 is a drop without a close frame). A
// recorded DashScope error frame (an error entry whose body carries a
// `code`) is sent back as that frame.
function replayServer(peer: WebSocket, timeline: TimelineEntry[]): unknown[] {
  const received: unknown[] = [];
  let cursor = 0;
  let audioLeft = 0;
  const flush = () => {
    while (cursor < timeline.length && !isClientEntry(timeline[cursor])) {
      const entry = timeline[cursor];
      cursor += 1;
      if ("receive" in entry) peer.send(JSON.stringify(entry.receive));
      if (
        "error" in entry &&
        typeof entry.error.body === "object" &&
        entry.error.body !== null &&
        "code" in entry.error.body
      ) {
        peer.send(JSON.stringify(entry.error.body));
      }
      if ("close" in entry && entry.close.by === "server") {
        if (entry.close.code === 1006) peer.terminate();
        else peer.close(entry.close.code, entry.close.reason);
        return;
      }
    }
  };
  peer.on("message", (data) => {
    const event = JSON.parse(data.toString()) as { type?: string };
    received.push(event);
    if (event.type === "input_audio_buffer.append") {
      if (audioLeft === 0) {
        const entry = timeline[cursor];
        if (!entry || !("sendAudio" in entry)) {
          throw new Error("Unexpected audio in replay");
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
  return received;
}

// Resolves as soon as `count` events have arrived.
function eventCollector() {
  const events: AlibabaRealtimeServerEvent[] = [];
  const waiters: Array<{ count: number; resolve: () => void }> = [];
  return {
    events,
    onEvent(event: AlibabaRealtimeServerEvent) {
      events.push(event);
      for (const waiter of waiters.splice(0)) {
        if (events.length >= waiter.count) waiter.resolve();
        else waiters.push(waiter);
      }
    },
    async waitFor(count: number) {
      if (events.length >= count) return;
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Timed out waiting for event ${count}`)),
          5_000
        );
        waiters.push({
          count,
          resolve: () => {
            clearTimeout(timer);
            resolve();
          },
        });
      });
    },
  };
}

describe("Alibaba DashScope Realtime WebSocket transport", () => {
  const connections: AlibabaRealtimeConnection[] = [];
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
      httpBaseURL: `http://127.0.0.1:${address.port}/compatible-mode/v1`,
    };
  }

  it("maps the API host to /api-ws/v1/realtime with the model query, and refuses other schemes and a missing model", () => {
    const params = { model: MODEL };
    expect(alibabaRealtimeURL(params)).toBe(
      "wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=qwen-audio-3.0-realtime-plus"
    );
    expect(
      alibabaRealtimeURL(params, "https://dashscope-intl.aliyuncs.com/api/v1")
    ).toBe(
      "wss://dashscope-intl.aliyuncs.com/api-ws/v1/realtime?model=qwen-audio-3.0-realtime-plus"
    );
    expect(
      alibabaRealtimeURL(
        params,
        "https://ws123.cn-beijing.maas.aliyuncs.com/compatible-mode/v1"
      )
    ).toBe(
      "wss://ws123.cn-beijing.maas.aliyuncs.com/api-ws/v1/realtime?model=qwen-audio-3.0-realtime-plus"
    );
    expect(alibabaRealtimeURL(params, "http://127.0.0.1:8080/anything")).toBe(
      "ws://127.0.0.1:8080/api-ws/v1/realtime?model=qwen-audio-3.0-realtime-plus"
    );
    expect(alibabaRealtimeURL(params, "wss://proxy.example")).toBe(
      "wss://proxy.example/api-ws/v1/realtime?model=qwen-audio-3.0-realtime-plus"
    );
    expect(
      alibabaRealtimeURL(
        params,
        "ws://127.0.0.1:9/custom/socket?model=old&trace=1"
      )
    ).toBe(
      "ws://127.0.0.1:9/custom/socket?model=qwen-audio-3.0-realtime-plus&trace=1"
    );
    expect(() => alibabaRealtimeURL(params, "ftp://example.com")).toThrow(
      AlibabaError
    );
    expect(() => alibabaRealtimeURL(params, "not a url")).toThrow(
      "Invalid realtime baseURL"
    );
    expect(() => alibabaRealtimeURL({ model: "" })).toThrow(
      "Realtime requires a model"
    );
    // The shared host mapping still names the inference socket in its error.
    expect(() => alibabaInferenceURL("not a url")).toThrow(
      "Invalid inference baseURL"
    );
  });

  it("opens alibaba.ws.apiWs.v1.realtime with a Bearer key, the model query and the caller's headers", async () => {
    const { socket, httpBaseURL } = await startSocketServer();
    const seen: Array<{
      authorization?: string;
      extra?: string;
      url?: string;
    }> = [];
    socket.on("connection", (_peer, request) => {
      seen.push({
        authorization: request.headers.authorization,
        extra: request.headers["x-dashscope-datainspection"] as
          | string
          | undefined,
        url: request.url,
      });
    });

    const alibaba = createAlibaba({
      apiKey: "sk-fixture",
      baseURL: httpBaseURL,
    });
    expect(alibaba.ws.apiWs.v1.realtime.schema).toBe(
      AlibabaRealtimeParamsSchema
    );
    const connection = await alibaba.ws.apiWs.v1.realtime({
      params: { model: MODEL },
      headers: {
        "X-DashScope-DataInspection": "disable",
        Authorization: "Bearer overridden",
      },
      onEvent: () => undefined,
    });
    connections.push(connection);
    await expect.poll(() => seen.length).toBe(1);
    expect(seen[0]).toEqual({
      authorization: "Bearer sk-fixture",
      extra: "disable",
      url: "/api-ws/v1/realtime?model=qwen-audio-3.0-realtime-plus",
    });
  });

  it("replays the captured qwen-audio-3.0-realtime-plus push-to-talk turn, ending with usage in response.done", async () => {
    const fixture = loadTranscript(
      "alibaba-realtime-qwen-audio-3-0-realtime-plus.transcript.json"
    );
    expect(fixture.scrubbed).toEqual(["response.audio.delta.delta"]);
    expect(JSON.stringify(fixture)).not.toMatch(
      /sk-[A-Za-z0-9_-]{8,}|Bearer\s/
    );
    expect(fixture.model).toBe(MODEL);

    // session.created and session.updated arrived before the first audio.
    const kinds = fixture.timeline.map((entry) =>
      "send" in entry
        ? entry.send.type
        : "receive" in entry
          ? entry.receive.type
          : "sendAudio" in entry
            ? "audio"
            : "other"
    );
    expect(kinds.slice(0, 4)).toEqual([
      "session.created",
      "session.update",
      "session.updated",
      "audio",
    ]);
    const update = fixture.timeline[1];
    if (!("send" in update)) throw new Error("Expected session.update");
    expect(
      AlibabaRealtimeSessionUpdateEventSchema.safeParse(update.send).success
    ).toBe(true);
    const audio = fixture.timeline.flatMap((entry) =>
      "sendAudio" in entry ? [entry.sendAudio] : []
    );
    expect(audio.reduce((sum, entry) => sum + entry.bytes, 0)).toBe(
      fixture.audio?.bytes
    );

    const pcm = wavPcm(
      readFileSync(path.join(FIXTURES_DIR, "dialog-16k-mono.wav"))
    );
    expect(pcm.length).toBe(fixture.audio?.bytes);

    const { socket, httpBaseURL } = await startSocketServer();
    let receivedByServer: unknown[] = [];
    let url = "";
    socket.once("connection", (peer, request) => {
      url = request.url ?? "";
      receivedByServer = replayServer(peer, fixture.timeline);
    });

    const alibaba = createAlibaba({
      apiKey: "sk-fixture",
      baseURL: httpBaseURL,
    });
    const collector = eventCollector();
    const errors: Error[] = [];
    const connection = await alibaba.ws.apiWs.v1.realtime({
      params: { model: MODEL },
      onEvent: collector.onEvent,
      onError: (error) => errors.push(error),
    });
    connections.push(connection);

    const sentByClient: unknown[] = [];
    let receivesSoFar = 0;
    let offset = 0;
    for (const entry of fixture.timeline) {
      if ("receive" in entry) {
        receivesSoFar += 1;
        await collector.waitFor(receivesSoFar);
      } else if ("send" in entry) {
        connection.send(entry.send);
        sentByClient.push(entry.send);
      } else if ("sendAudio" in entry) {
        for (let i = 0; i < entry.sendAudio.chunks; i++) {
          const chunk = pcm.subarray(
            offset,
            Math.min(offset + (fixture.audio?.chunkBytes ?? 0), pcm.length)
          );
          offset += chunk.length;
          connection.sendAudio(chunk);
          sentByClient.push({
            type: "input_audio_buffer.append",
            audio: chunk.toString("base64"),
          });
        }
      }
    }
    expect(offset).toBe(pcm.length);
    connection.close();
    await connection.closed;

    expect(url).toBe("/api-ws/v1/realtime?model=qwen-audio-3.0-realtime-plus");
    expect(errors).toEqual([]);
    expect(receivedByServer).toEqual(sentByClient);
    const events = collector.events;
    expect(events).toEqual(
      fixture.timeline.flatMap((entry) =>
        "receive" in entry ? [entry.receive] : []
      )
    );

    const created = events[0];
    expect(created).toMatchObject({
      type: "session.created",
      session: { model: MODEL, voice: "longanqian" },
    });
    expect(created.session?.id).toMatch(/^sess_/);
    const transcriptOf = (type: string) =>
      events
        .filter((event) => event.type === type)
        .map((event) => event.transcript ?? "")
        .join("");
    expect(
      transcriptOf("conversation.item.input_audio_transcription.completed")
    ).toContain("welcome to the meeting");
    expect(
      transcriptOf("response.audio_transcript.done").length
    ).toBeGreaterThan(0);
    expect(
      events.filter((event) => event.type === "response.audio.delta")
    ).toHaveLength(fixture.outputAudio?.events ?? -1);
    const done = events.find((event) => event.type === "response.done");
    expect(done?.response).toMatchObject({
      status: "completed",
      usage: {
        input_tokens: 122,
        output_tokens: 46,
        input_tokens_details: { text_tokens: 47, audio_tokens: 75 },
        output_tokens_details: { text_tokens: 10, audio_tokens: 36 },
      },
    });
  });

  it("replays the captured unknown-model refusal as an AlibabaError with the DashScope code, then the server's drop", async () => {
    const fixture = loadTranscript(
      "alibaba-realtime-unknown-model.transcript.json"
    );
    expect(fixture.scrubbed).toEqual([]);
    expect(fixture.audio).toBeNull();
    const recorded = fixture.timeline[0];
    if (!recorded || !("error" in recorded)) {
      throw new Error("Expected the recorded refusal first");
    }

    const { socket, wsBaseURL } = await startSocketServer();
    socket.once("connection", (peer) => {
      replayServer(peer, fixture.timeline);
    });
    const events: AlibabaRealtimeServerEvent[] = [];
    const errors: Error[] = [];
    let closedWith = 0;
    const connection = await connectAlibabaRealtime({
      apiKey: "sk-fixture",
      baseURL: wsBaseURL,
      params: { model: fixture.model },
      onEvent: (event) => events.push(event),
      onError: (error) => errors.push(error),
      onClose: (code) => {
        closedWith = code;
      },
    });
    connections.push(connection);
    await connection.closed;

    expect(events).toEqual([]);
    expect(closedWith).toBe(1006);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(AlibabaError);
    expect(errors[0]).toMatchObject({
      status: 400,
      code: "InvalidParameter",
      message: "Model not exist.",
      body: recorded.error.body,
    });
  });

  it("replays the captured invalid-key refusal as an HTTP 401 handshake error, and an aborted connect as 499", async () => {
    const fixture = loadTranscript(
      "alibaba-realtime-auth-error.transcript.json"
    );
    expect(fixture.scrubbed).toEqual([]);
    expect(fixture.timeline).toEqual([]);
    const handshake = fixture.handshake;
    if (!handshake) throw new Error("Expected a recorded handshake");
    expect(handshake).toMatchObject({ status: 401, code: "InvalidApiKey" });

    const server = createServer((_request, response) => {
      response.writeHead(handshake.status, {
        "content-type": "application/json",
      });
      response.end(JSON.stringify(handshake.body));
    });
    httpServers.push(server);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected TCP address");
    }
    const alibaba = createAlibaba({
      apiKey: "sk-invalid-realtime-probe",
      baseURL: `http://127.0.0.1:${address.port}/compatible-mode/v1`,
    });
    const refusal = alibaba.ws.apiWs.v1.realtime({
      params: { model: MODEL },
      onEvent: () => undefined,
    });
    await expect(refusal).rejects.toBeInstanceOf(AlibabaError);
    await expect(refusal).rejects.toMatchObject({
      status: handshake.status,
      code: handshake.code,
      message: handshake.message,
      body: handshake.body,
    });

    const controller = new AbortController();
    controller.abort();
    await expect(
      alibaba.ws.apiWs.v1.realtime({
        params: { model: MODEL },
        signal: controller.signal,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({ status: 499 });
  });

  it("parses text and binary JSON events, reports bad frames and unexpected closes, and treats a normal or caller close as clean", async () => {
    const { socket, wsBaseURL } = await startSocketServer();
    socket.once("connection", (peer) => {
      peer.send(JSON.stringify({ type: "session.created", session: {} }));
      peer.send(Buffer.from(JSON.stringify({ type: "info" })), {
        binary: true,
      });
      setTimeout(() => peer.close(4000, "Session expired"), 20);
    });
    const events: AlibabaRealtimeServerEvent[] = [];
    const errors: Error[] = [];
    const order: string[] = [];
    const connection = await connectAlibabaRealtime({
      apiKey: "sk-fixture",
      baseURL: wsBaseURL,
      params: { model: MODEL },
      onEvent: (event) => events.push(event),
      onError: (error) => {
        errors.push(error);
        order.push("error");
      },
      onClose: (code) => order.push(`close ${code}`),
    });
    connections.push(connection);
    await connection.closed;
    expect(events.map((event) => event.type)).toEqual([
      "session.created",
      "info",
    ]);
    expect(order).toEqual(["error", "close 4000"]);
    expect(errors[0]).toMatchObject({
      status: 502,
      message: "Session expired",
      body: { closeCode: 4000, reason: "Session expired" },
    });
    expect(() => connection.send({ type: "response.cancel" })).toThrow(
      "Realtime connection is closed"
    );
    expect(() => connection.sendAudio(new Uint8Array(2))).toThrow(
      "Realtime connection is closed"
    );

    for (const frame of ["not json", JSON.stringify({ delta: "x" }), "[]"]) {
      socket.once("connection", (peer) => peer.send(frame));
      const badErrors: Error[] = [];
      const bad = await connectAlibabaRealtime({
        apiKey: "sk-fixture",
        baseURL: wsBaseURL,
        params: { model: MODEL },
        onEvent: () => undefined,
        onError: (error) => badErrors.push(error),
      });
      connections.push(bad);
      await bad.closed;
      expect(badErrors).toHaveLength(1);
      expect(badErrors[0]).toMatchObject({
        status: 502,
        message: "Invalid realtime event",
      });
    }

    const cleanErrors: Error[] = [];
    socket.once("connection", (peer) => {
      setTimeout(() => peer.close(1000), 20);
    });
    const normal = await connectAlibabaRealtime({
      apiKey: "sk-fixture",
      baseURL: wsBaseURL,
      params: { model: MODEL },
      onEvent: () => undefined,
      onError: (error) => cleanErrors.push(error),
    });
    await normal.closed;
    const caller = await connectAlibabaRealtime({
      apiKey: "sk-fixture",
      baseURL: wsBaseURL,
      params: { model: MODEL },
      onEvent: () => undefined,
      onError: (error) => cleanErrors.push(error),
    });
    caller.close();
    await caller.closed;
    expect(cleanErrors).toEqual([]);

    await expect(
      connectAlibabaRealtime({
        apiKey: "sk-fixture",
        baseURL: wsBaseURL,
        params: { model: "" },
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      status: 400,
      message: "Realtime requires a model",
    });
  });

  it("validates Qwen-Audio-Realtime model ids and session.update bounds", () => {
    for (const model of [
      "qwen-audio-3.0-realtime-plus",
      "qwen-audio-3.0-realtime-flash",
      "qwen-audio-3.1-realtime-plus",
      "qwen-audio-3.1-realtime-flash",
      "qwen-audio-3.1-realtime-plus-2026-11-20",
      "qwen-audio-4.0-realtime-flash",
    ]) {
      expect(AlibabaRealtimeParamsSchema.safeParse({ model }).success).toBe(
        true
      );
    }
    for (const model of [
      "qwen-audio-3.0-realtime",
      "qwen-audio-3.1-tts-plus",
      "qwen3.5-omni-plus-realtime",
      "qwen3-asr-flash-realtime",
      "fun-asr-realtime",
    ]) {
      expect(AlibabaQwenAudioRealtimeModelSchema.safeParse(model).success).toBe(
        false
      );
    }
    expect(AlibabaRealtimeParamsSchema.safeParse({}).success).toBe(false);

    const update = (session: Record<string, unknown>) =>
      AlibabaRealtimeSessionUpdateEventSchema.safeParse({
        type: "session.update",
        session,
      }).success;
    expect(
      update({
        modalities: ["text"],
        voice: "longanlingxin",
        speech_rate: 1.2,
        input_audio_transcription: { corpus: { vocabulary: { Apicity: 50 } } },
        max_history_turns: 50,
        enable_search: true,
        search_options: { enable_source: true },
        tools: [
          {
            type: "function",
            function: {
              name: "get_weather",
              parameters: { type: "object", properties: {} },
            },
          },
        ],
        turn_detection: {
          type: "smart_turn_v2",
          threshold: -1,
          voiceprint_audio_urls: ["https://example.com/speaker.wav"],
        },
      })
    ).toBe(true);
    expect(update({ turn_detection: null })).toBe(true);
    for (const session of [
      { speech_rate: 2.5 },
      { input_audio_format: "wav" },
      { modalities: ["audio"] },
      { max_history_turns: 0 },
      { turn_detection: { type: "semantic_vad" } },
      { turn_detection: { silence_duration_ms: 100 } },
      { turn_detection: { threshold: 1.5 } },
    ]) {
      expect(update(session)).toBe(false);
    }
  });
});
