import { readFileSync } from "node:fs";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocketServer, type WebSocket } from "ws";
import {
  createOpenAi,
  OpenAiError,
  type OpenAiLiveClientEvent,
  type OpenAiLiveConnection,
  type OpenAiLiveServerEvent,
} from "@apicity/openai";
import {
  OpenAiLiveSessionConfigSchema,
  OpenAiLiveSessionStartEventSchema,
  OpenAiLiveWebSocketSessionConfigSchema,
} from "@apicity/openai/zod";
import {
  connectOpenAiLive,
  openAiLiveSessionsURL,
} from "../../packages/provider/openai/src/realtime";

type TimelineEntry =
  | { send: OpenAiLiveClientEvent }
  | { sendAudio: { chunks: number; bytes: number; silence: boolean } }
  | { receive: OpenAiLiveServerEvent }
  | { error: { message: string; status?: number; body?: unknown } }
  | { close: { by: "client" | "server"; code: number; reason: string } };

interface TranscriptFixture {
  source: string;
  capturedOn: string;
  model: string | null;
  audio: {
    fixture: string;
    format: { type: string; rate: number };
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

function loadTranscript(name: string): TranscriptFixture {
  return JSON.parse(
    readFileSync(path.join(FIXTURES_DIR, name), "utf8")
  ) as TranscriptFixture;
}

function isClientEntry(entry: TimelineEntry): boolean {
  return "send" in entry || "sendAudio" in entry;
}

// Plays the server side of a captured timeline: after each client event it
// sends the server events that followed it, and it ends the socket the way
// the server did (1006 is a drop without a close frame).
function replayServer(peer: WebSocket, timeline: TimelineEntry[]): unknown[] {
  const received: unknown[] = [];
  let cursor = 0;
  let audioLeft = 0;
  const flush = () => {
    while (cursor < timeline.length && !isClientEntry(timeline[cursor])) {
      const entry = timeline[cursor];
      cursor += 1;
      if ("receive" in entry) peer.send(JSON.stringify(entry.receive));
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
    if (event.type === "session.input_audio.append") {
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
  return received;
}

// Resolves as soon as `count` events have arrived, without a polling delay
// per step (the captured session has hundreds of steps).
function eventCollector() {
  const events: OpenAiLiveServerEvent[] = [];
  const waiters: Array<{ count: number; resolve: () => void }> = [];
  return {
    events,
    onEvent(event: OpenAiLiveServerEvent) {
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

describe("OpenAI GPT-Live primary WebSocket transport", () => {
  const connections: OpenAiLiveConnection[] = [];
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
      httpBaseURL: `http://127.0.0.1:${address.port}/v1`,
    };
  }

  it("maps the API base to the /live/sessions socket and refuses other schemes", () => {
    expect(openAiLiveSessionsURL()).toBe(
      "wss://api.openai.com/v1/live/sessions"
    );
    expect(openAiLiveSessionsURL("https://api.openai.com/v1")).toBe(
      "wss://api.openai.com/v1/live/sessions"
    );
    expect(openAiLiveSessionsURL("http://127.0.0.1:8080/v1/")).toBe(
      "ws://127.0.0.1:8080/v1/live/sessions"
    );
    expect(openAiLiveSessionsURL("wss://proxy.example")).toBe(
      "wss://proxy.example/v1/live/sessions"
    );
    expect(openAiLiveSessionsURL("ws://127.0.0.1:9/custom/socket")).toBe(
      "ws://127.0.0.1:9/custom/socket"
    );
    expect(() => openAiLiveSessionsURL("ftp://example.com")).toThrow(
      OpenAiError
    );
    expect(() => openAiLiveSessionsURL("not a url")).toThrow(
      "Invalid Live baseURL"
    );
  });

  it("opens openai.ws.v1.live.sessions with a Bearer key, no query string and the caller's headers", async () => {
    const { socket, httpBaseURL } = await startSocketServer();
    const seen: Array<{
      authorization?: string;
      extra?: string;
      url?: string;
    }> = [];
    socket.on("connection", (_peer, request) => {
      seen.push({
        authorization: request.headers.authorization,
        extra: request.headers["x-extra"] as string | undefined,
        url: request.url,
      });
    });

    const openai = createOpenAi({ apiKey: "sk-fixture", baseURL: httpBaseURL });
    expect(openai.ws.v1.live.sessions.schema).toBe(
      OpenAiLiveSessionStartEventSchema
    );
    const connection = await openai.ws.v1.live.sessions({
      headers: { "x-extra": "1", Authorization: "Bearer overridden" },
      onEvent: () => undefined,
    });
    connections.push(connection);
    await expect.poll(() => seen.length).toBe(1);
    expect(seen[0]).toEqual({
      authorization: "Bearer sk-fixture",
      extra: "1",
      url: "/v1/live/sessions",
    });
  });

  it("parses text and binary JSON events, reports bad frames, and treats a close after session.closed as normal", async () => {
    const { socket, wsBaseURL } = await startSocketServer();
    socket.once("connection", (peer) => {
      peer.send(JSON.stringify({ type: "session.started", session: {} }));
      peer.send(Buffer.from(JSON.stringify({ type: "info" })), {
        binary: true,
      });
      setTimeout(() => peer.close(4000, "Session expired"), 20);
    });
    const events: OpenAiLiveServerEvent[] = [];
    const errors: Error[] = [];
    const order: string[] = [];
    const connection = await connectOpenAiLive({
      apiKey: "sk-fixture",
      baseURL: wsBaseURL,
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
      "session.started",
      "info",
    ]);
    expect(order).toEqual(["error", "close 4000"]);
    expect(errors[0]).toBeInstanceOf(OpenAiError);
    expect(errors[0]).toMatchObject({
      status: 502,
      message: "Session expired",
      body: { closeCode: 4000, reason: "Session expired" },
    });
    expect(() => connection.send({ type: "session.close" })).toThrow(
      "Live connection is closed"
    );

    for (const frame of ["not json", JSON.stringify({ delta: "x" })]) {
      socket.once("connection", (peer) => peer.send(frame));
      const badErrors: Error[] = [];
      const bad = await connectOpenAiLive({
        apiKey: "sk-fixture",
        baseURL: wsBaseURL,
        onEvent: () => undefined,
        onError: (error) => badErrors.push(error),
      });
      connections.push(bad);
      await bad.closed;
      expect(badErrors).toHaveLength(1);
      expect(badErrors[0]).toMatchObject({
        status: 502,
        message: "Invalid Live event",
      });
    }

    // A drop after session.closed, a normal close (1000) and a caller close
    // are not errors.
    socket.once("connection", (peer) => {
      peer.send(JSON.stringify({ type: "session.closed", usage: {} }));
      setTimeout(() => peer.terminate(), 20);
    });
    const finalErrors: Error[] = [];
    let finalCode = 0;
    const final = await connectOpenAiLive({
      apiKey: "sk-fixture",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (error) => finalErrors.push(error),
      onClose: (code) => {
        finalCode = code;
      },
    });
    await final.closed;
    expect(finalCode).toBe(1006);
    socket.once("connection", (peer) => {
      setTimeout(() => peer.close(1000), 20);
    });
    const normal = await connectOpenAiLive({
      apiKey: "sk-fixture",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (error) => finalErrors.push(error),
    });
    await normal.closed;
    const caller = await connectOpenAiLive({
      apiKey: "sk-fixture",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (error) => finalErrors.push(error),
    });
    caller.close();
    await caller.closed;
    expect(finalErrors).toEqual([]);
  });

  it("replays the captured invalid-key refusal as an HTTP 401 handshake error, and an aborted connect as 499", async () => {
    const fixture = loadTranscript(
      "openai-live-sessions-auth-error.transcript.json"
    );
    expect(fixture.scrubbed).toEqual([]);
    expect(fixture.timeline).toEqual([]);
    const handshake = fixture.handshake;
    if (!handshake) throw new Error("Expected a recorded handshake");
    expect(handshake).toMatchObject({ status: 401, code: "invalid_api_key" });

    const server = createServer((_request, response) => {
      response.writeHead(handshake.status, { "content-type": "text/plain" });
      response.end(JSON.stringify(handshake.body, null, 2));
    });
    httpServers.push(server);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected TCP address");
    }
    const openai = createOpenAi({
      apiKey: "sk-invalid-live-probe",
      baseURL: `http://127.0.0.1:${address.port}/v1`,
    });
    const refusal = openai.ws.v1.live.sessions({ onEvent: () => undefined });
    await expect(refusal).rejects.toBeInstanceOf(OpenAiError);
    await expect(refusal).rejects.toMatchObject({
      status: handshake.status,
      code: handshake.code,
      message: handshake.message,
      body: handshake.body,
    });

    const controller = new AbortController();
    controller.abort();
    await expect(
      openai.ws.v1.live.sessions({
        signal: controller.signal,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({ status: 499 });
  });

  it("validates session.start: the WebSocket config adds audio.format and drops the WebRTC standby fields", () => {
    expect(
      OpenAiLiveSessionStartEventSchema.safeParse({
        type: "session.start",
        session: {
          model: "gpt-live-1.1",
          audio: {
            format: { type: "audio/pcmu", rate: 8000 },
            output: { voice: "marin" },
          },
          delegation: {
            type: "responses",
            responses: {
              model: "gpt-6.2-astra",
              reasoning: { effort: "medium" },
            },
          },
        },
      }).success
    ).toBe(true);
    for (const format of [
      { type: "audio/pcm", rate: 44100 },
      { type: "audio/pcma", rate: 16000 },
      { type: "audio/wav", rate: 24000 },
    ]) {
      expect(
        OpenAiLiveSessionStartEventSchema.safeParse({
          type: "session.start",
          session: { model: "gpt-live-1", audio: { format } },
        }).success
      ).toBe(false);
    }
    expect(
      OpenAiLiveSessionStartEventSchema.safeParse({
        type: "session.update",
        session: { model: "gpt-live-1" },
      }).success
    ).toBe(false);
    expect(
      OpenAiLiveSessionStartEventSchema.safeParse({
        type: "session.start",
        session: { model: "gpt-realtime-2.1" },
      }).success
    ).toBe(false);
    expect(Object.keys(OpenAiLiveWebSocketSessionConfigSchema.shape)).toEqual(
      Object.keys(OpenAiLiveSessionConfigSchema.shape).filter(
        (key) => key !== "idle_timeout_s" && key !== "wake_policy"
      )
    );
    // WebRTC negotiates its media format, so the POST config has none.
    expect(
      OpenAiLiveSessionConfigSchema.parse({
        model: "gpt-live-1",
        audio: { format: { type: "audio/pcm", rate: 16000 } },
      }).audio
    ).toEqual({});
  });

  it("replays the captured gpt-live-1 session over openai.ws.v1.live.sessions, ending with usage in session.closed", async () => {
    const fixture = loadTranscript(
      "openai-live-sessions-gpt-live-1.transcript.json"
    );
    expect(fixture.scrubbed).toEqual(["session.output_audio.delta.delta"]);
    expect(JSON.stringify(fixture)).not.toMatch(
      /sk-[A-Za-z0-9_-]{8,}|Bearer\s/
    );
    expect(fixture.model).toBe("gpt-live-1");

    // session.started arrived before the first audio was sent.
    const kinds = fixture.timeline.map((entry) =>
      "send" in entry
        ? entry.send.type
        : "receive" in entry && entry.receive.type === "session.started"
          ? "session.started"
          : "sendAudio" in entry
            ? "audio"
            : "other"
    );
    expect(kinds.slice(0, 3)).toEqual([
      "session.start",
      "session.started",
      "audio",
    ]);
    const speech = fixture.timeline.flatMap((entry) =>
      "sendAudio" in entry && !entry.sendAudio.silence ? [entry.sendAudio] : []
    );
    expect(speech.reduce((sum, entry) => sum + entry.bytes, 0)).toBe(
      fixture.audio?.bytes
    );
    const start = fixture.timeline[0];
    if (!("send" in start)) throw new Error("Expected session.start first");
    expect(
      OpenAiLiveSessionStartEventSchema.safeParse(start.send).success
    ).toBe(true);

    const { socket, httpBaseURL } = await startSocketServer();
    let receivedByServer: unknown[] = [];
    let authorization = "";
    socket.once("connection", (peer, request) => {
      authorization = request.headers.authorization ?? "";
      receivedByServer = replayServer(peer, fixture.timeline);
    });

    const openai = createOpenAi({ apiKey: "sk-fixture", baseURL: httpBaseURL });
    const collector = eventCollector();
    const errors: Error[] = [];
    let closeCode = 0;
    const connection = await openai.ws.v1.live.sessions({
      onEvent: collector.onEvent,
      onError: (error) => errors.push(error),
      onClose: (code) => {
        closeCode = code;
      },
    });
    connections.push(connection);

    const sentByClient: unknown[] = [];
    let receivesSoFar = 0;
    for (const entry of fixture.timeline) {
      if ("receive" in entry) {
        receivesSoFar += 1;
        await collector.waitFor(receivesSoFar);
      } else if ("send" in entry) {
        connection.send(entry.send);
        sentByClient.push(entry.send);
      } else if ("sendAudio" in entry) {
        for (let i = 0; i < entry.sendAudio.chunks; i++) {
          const audio: OpenAiLiveClientEvent = {
            type: "session.input_audio.append",
            audio: "AAAA",
          };
          connection.send(audio);
          sentByClient.push(audio);
        }
      }
    }
    await connection.closed;

    expect(authorization).toBe("Bearer sk-fixture");
    expect(errors).toEqual([]);
    expect(closeCode).toBe(1006);
    expect(receivedByServer).toEqual(sentByClient);
    const events = collector.events;
    expect(events).toEqual(
      fixture.timeline.flatMap((entry) =>
        "receive" in entry ? [entry.receive] : []
      )
    );

    const started = events.find((event) => event.type === "session.started");
    expect(started).toMatchObject({
      client_event_id: "evt_start",
      session: {
        model: "gpt-live-1",
        audio: { format: { type: "audio/pcm", rate: 16000 } },
        delegation: { type: "client" },
      },
    });
    expect(started?.session?.id).toMatch(/^live_/);
    const text = (type: string) =>
      events
        .filter((event) => event.type === type)
        .map((event) => event.delta ?? "")
        .join("");
    expect(text("session.input_transcript.delta")).toContain(
      "welcome to the meeting"
    );
    expect(text("session.output_transcript.delta").length).toBeGreaterThan(0);
    expect(
      events.filter((event) => event.type === "session.output_audio.delta")
    ).toHaveLength(fixture.outputAudio?.events ?? -1);
    const closed = events[events.length - 1];
    expect(closed).toMatchObject({
      type: "session.closed",
      reason: "close_requested",
      client_event_id: "evt_close",
      usage: { seconds: 18 },
    });
    expect(closed.session?.id).toBe(started?.session?.id);
  });

  it("replays the captured unknown-model session.start as an error event followed by a 1006 drop that reaches onError", async () => {
    const fixture = loadTranscript(
      "openai-live-sessions-unknown-model.transcript.json"
    );
    expect(fixture.scrubbed).toEqual([]);
    expect(fixture.audio).toBeNull();
    const recorded = fixture.timeline.find((entry) => "error" in entry);
    if (!recorded || !("error" in recorded)) {
      throw new Error("Expected a recorded transport error");
    }

    const { socket, wsBaseURL } = await startSocketServer();
    socket.once("connection", (peer) => {
      replayServer(peer, fixture.timeline);
    });
    const events: OpenAiLiveServerEvent[] = [];
    const errors: Error[] = [];
    let closedWith = 0;
    const connection = await connectOpenAiLive({
      apiKey: "sk-fixture",
      baseURL: wsBaseURL,
      onEvent: (event) => events.push(event),
      onError: (error) => errors.push(error),
      onClose: (code) => {
        closedWith = code;
      },
    });
    connections.push(connection);
    const start = fixture.timeline[0];
    if (!("send" in start)) throw new Error("Expected session.start first");
    connection.send(start.send);
    await connection.closed;

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "error",
      error: {
        type: "invalid_request_error",
        code: "invalid_model",
        message: 'Model "gpt-live-404" is not supported in realtime mode.',
      },
    });
    expect(closedWith).toBe(1006);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(OpenAiError);
    expect(errors[0]).toMatchObject({
      status: recorded.error.status,
      message: recorded.error.message,
      body: recorded.error.body,
    });
  });
});
