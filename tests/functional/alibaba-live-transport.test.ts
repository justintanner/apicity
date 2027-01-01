import { readFileSync } from "node:fs";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocketServer, type WebSocket } from "ws";
import {
  AlibabaError,
  AlibabaLiveParamsSchema,
  AlibabaLiveSessionUpdateEventSchema,
  createAlibaba,
  type AlibabaLiveClientEvent,
  type AlibabaLiveConnection,
  type AlibabaLiveServerEvent,
} from "@apicity/alibaba";
import {
  alibabaLiveURL,
  connectAlibabaLive,
} from "../../packages/provider/alibaba/src/realtime";

type TimelineEntry =
  | { send: AlibabaLiveClientEvent }
  | { sendAudio: { chunks: number; bytes: number } }
  | { receive: AlibabaLiveServerEvent }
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
const MODEL = "qwen-audio-4-live";
// The workspace ID of the capture is replaced by this in every fixture.
const PLACEHOLDER_HOST = "llm-xxxxxxxxxxxxxxxx.cn-beijing.maas.aliyuncs.com";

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
  flush();
  return received;
}

// Resolves as soon as `count` events have arrived.
function eventCollector() {
  const events: AlibabaLiveServerEvent[] = [];
  const waiters: Array<{ count: number; resolve: () => void }> = [];
  return {
    events,
    onEvent(event: AlibabaLiveServerEvent) {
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

describe("Alibaba Qwen-Audio-Live WebSocket transport", () => {
  const connections: AlibabaLiveConnection[] = [];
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

  it("maps a workspace host to /api-ws/v1/live with the model query", () => {
    const params = { model: MODEL };
    for (const region of ["cn-beijing", "ap-southeast-1"]) {
      const host = `llm-abc123.${region}.maas.aliyuncs.com`;
      const expected = `wss://${host}/api-ws/v1/live?model=qwen-audio-4-live`;
      expect(alibabaLiveURL(params, `https://${host}`)).toBe(expected);
      expect(alibabaLiveURL(params, `https://${host}/compatible-mode/v1`)).toBe(
        expected
      );
      expect(alibabaLiveURL(params, `wss://${host}`)).toBe(expected);
    }
    expect(alibabaLiveURL(params, "http://127.0.0.1:8080/anything")).toBe(
      "ws://127.0.0.1:8080/api-ws/v1/live?model=qwen-audio-4-live"
    );
    expect(
      alibabaLiveURL(params, "ws://127.0.0.1:9/custom?model=old&trace=1")
    ).toBe("ws://127.0.0.1:9/custom?model=qwen-audio-4-live&trace=1");
    expect(() => alibabaLiveURL(params, "not a url")).toThrow(
      "Invalid live baseURL"
    );
    expect(() => alibabaLiveURL(params, "ftp://example.com")).toThrow(
      AlibabaError
    );
    expect(() =>
      alibabaLiveURL({ model: "" }, `https://${PLACEHOLDER_HOST}`)
    ).toThrow("Live requires a model");
  });

  it("refuses a missing baseURL and every shared DashScope host before connecting", async () => {
    const params = { model: MODEL };
    const refusal = {
      name: "AlibabaError",
      status: 400,
      message: expect.stringContaining(
        "https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com"
      ) as unknown,
    };
    for (const baseURL of [
      undefined as unknown as string,
      "https://dashscope.aliyuncs.com/compatible-mode/v1",
      "https://dashscope-intl.aliyuncs.com/api/v1",
      "https://dashscope-us.aliyuncs.com",
      "wss://dashscope.aliyuncs.com/api-ws/v1/live",
      "https://DASHSCOPE.aliyuncs.com.",
    ]) {
      expect(() => alibabaLiveURL(params, baseURL)).toThrow(
        expect.objectContaining(refusal)
      );
    }
    // The factory's default host is a shared one.
    await expect(
      createAlibaba({ apiKey: "sk-fixture" }).ws.apiWs.v1.live({
        params,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject(refusal);
  });

  it("opens alibaba.ws.apiWs.v1.live with a Bearer key, the model query and the caller's headers", async () => {
    const { socket, httpBaseURL } = await startSocketServer();
    const seen: unknown[] = [];
    socket.on("connection", (_peer, request) => {
      seen.push({
        authorization: request.headers.authorization,
        extra: request.headers["x-extra"],
        url: request.url,
      });
    });
    const alibaba = createAlibaba({
      apiKey: "sk-fixture",
      baseURL: httpBaseURL,
    });
    expect(alibaba.ws.apiWs.v1.live.schema).toBe(AlibabaLiveParamsSchema);
    connections.push(
      await alibaba.ws.apiWs.v1.live({
        params: { model: MODEL },
        headers: { "X-Extra": "1", Authorization: "Bearer overridden" },
        onEvent: () => undefined,
      })
    );
    await expect.poll(() => seen.length).toBe(1);
    expect(seen[0]).toEqual({
      authorization: "Bearer sk-fixture",
      extra: "1",
      url: "/api-ws/v1/live?model=qwen-audio-4-live",
    });
  });

  it("keeps the workspace ID and the key out of every captured transcript", () => {
    for (const name of [
      "alibaba-live-qwen-audio-4-live.transcript.json",
      "alibaba-live-unknown-model.transcript.json",
      "alibaba-live-auth-error.transcript.json",
    ]) {
      const fixture = loadTranscript(name);
      const text = JSON.stringify(fixture);
      expect(fixture.source).toBe(`wss://${PLACEHOLDER_HOST}/api-ws/v1/live`);
      expect(fixture.scrubbed).toContain("workspace id");
      expect(text).not.toMatch(/sk-[A-Za-z0-9_-]{8,}|Bearer\s/);
      // Every id of a workspace's shape is the placeholder, and so is every
      // workspace host and hash.
      expect(
        (text.match(/\b(?:llm|ws)-[a-z0-9]{6,}/gi) ?? []).filter(
          (id) => id !== "llm-xxxxxxxxxxxxxxxx"
        )
      ).toEqual([]);
      expect(
        (text.match(/[a-z0-9.-]+\.maas\.aliyuncs\.com/gi) ?? []).filter(
          (host) => host !== PLACEHOLDER_HOST
        )
      ).toEqual([]);
      expect(text).not.toMatch(
        /workspaceIdHash"\s*:\s*"(?!WORKSPACE_ID_HASH")[^"]/i
      );
    }
  });

  it("replays the captured alpha session, from session.created to the billed seconds in session.closed", async () => {
    const fixture = loadTranscript(
      "alibaba-live-qwen-audio-4-live.transcript.json"
    );
    expect(fixture.model).toBe(MODEL);
    const sends = fixture.timeline.flatMap((entry) =>
      "send" in entry ? [entry.send] : []
    );
    expect(sends.map((event) => event.type)).toEqual([
      "session.update",
      "session.close",
    ]);
    expect(
      AlibabaLiveSessionUpdateEventSchema.safeParse(sends[0]).success
    ).toBe(true);
    // No audio before session.updated.
    const firstAudio = fixture.timeline.findIndex(
      (entry) => "sendAudio" in entry
    );
    expect(
      fixture.timeline.findIndex(
        (entry) =>
          "receive" in entry && entry.receive.type === "session.updated"
      )
    ).toBeLessThan(firstAudio);

    // The speech, then silence up to what the capture sent.
    const speech = wavPcm(
      readFileSync(path.join(FIXTURES_DIR, "dialog-16k-mono.wav"))
    );
    expect(speech.length).toBe(fixture.audio?.bytes);
    const sentBytes = fixture.timeline.reduce(
      (sum, entry) =>
        "sendAudio" in entry ? sum + entry.sendAudio.bytes : sum,
      0
    );
    expect(sentBytes).toBeGreaterThan(speech.length);
    const chunkBytes = fixture.audio?.chunkBytes ?? 0;
    const chunks: Buffer[] = [];
    for (let offset = 0; offset < speech.length; offset += chunkBytes) {
      chunks.push(
        speech.subarray(offset, Math.min(offset + chunkBytes, speech.length))
      );
    }

    const { socket, httpBaseURL } = await startSocketServer();
    let receivedByServer: unknown[] = [];
    socket.once("connection", (peer) => {
      receivedByServer = replayServer(peer, fixture.timeline);
    });
    const collector = eventCollector();
    const errors: Error[] = [];
    const connection = await createAlibaba({
      apiKey: "sk-fixture",
      baseURL: httpBaseURL,
    }).ws.apiWs.v1.live({
      params: { model: MODEL },
      onEvent: collector.onEvent,
      onError: (error) => errors.push(error),
    });
    connections.push(connection);

    const sentByClient: unknown[] = [];
    let receivesSoFar = 0;
    let chunkIndex = 0;
    for (const entry of fixture.timeline) {
      if ("receive" in entry) {
        receivesSoFar += 1;
        await collector.waitFor(receivesSoFar);
      } else if ("send" in entry) {
        connection.send(entry.send);
        sentByClient.push(entry.send);
      } else if ("sendAudio" in entry) {
        for (let i = 0; i < entry.sendAudio.chunks; i++) {
          const chunk = chunks[chunkIndex] ?? Buffer.alloc(chunkBytes);
          chunkIndex += 1;
          connection.sendAudio(chunk);
          sentByClient.push({
            type: "session.input_audio.append",
            audio: chunk.toString("base64"),
          });
        }
      }
    }
    connection.close();
    await connection.closed;

    expect(errors).toEqual([]);
    expect(receivedByServer).toEqual(sentByClient);
    const events = collector.events;
    expect(events).toEqual(
      fixture.timeline.flatMap((entry) =>
        "receive" in entry ? [entry.receive] : []
      )
    );

    expect(events[0]).toMatchObject({
      type: "session.created",
      session: { model: MODEL },
    });
    expect(
      events.find((event) => event.type === "session.updated")?.session
    ).toMatchObject({ model: "alpha", delegation: { type: "none" } });
    const textOf = (type: string) =>
      events
        .filter((event) => event.type === type)
        .map((event) => event.delta ?? "")
        .join("");
    expect(textOf("session.input_transcript.delta")).toContain(
      "welcome to the meeting"
    );
    expect(textOf("session.output_transcript.delta")).toContain(
      "timeline and deliverables"
    );
    expect(
      events.filter((event) => event.type === "session.output_audio.delta")
    ).toHaveLength(fixture.outputAudio?.events ?? -1);
    expect(events.at(-1)).toMatchObject({
      type: "session.closed",
      client_event_id: "evt_close",
      reason: "close_requested",
      usage: { seconds: 12.023, active_seconds: 12.023, paused_seconds: 0 },
    });
  });

  it("replays the captured unknown-model refusal as an AlibabaError with the DashScope code, then the server's drop", async () => {
    const fixture = loadTranscript(
      "alibaba-live-unknown-model.transcript.json"
    );
    const recorded = fixture.timeline[0];
    if (!recorded || !("error" in recorded)) {
      throw new Error("Expected the recorded refusal first");
    }
    const { socket, wsBaseURL } = await startSocketServer();
    socket.once("connection", (peer) => {
      replayServer(peer, fixture.timeline);
    });
    const errors: Error[] = [];
    let closedWith = 0;
    const connection = await connectAlibabaLive({
      apiKey: "sk-fixture",
      baseURL: wsBaseURL,
      params: { model: fixture.model },
      onEvent: () => undefined,
      onError: (error) => errors.push(error),
      onClose: (code) => {
        closedWith = code;
      },
    });
    connections.push(connection);
    await connection.closed;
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
    const { handshake } = loadTranscript(
      "alibaba-live-auth-error.transcript.json"
    );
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
      apiKey: "sk-invalid-live-probe",
      baseURL: `http://127.0.0.1:${address.port}/compatible-mode/v1`,
    });
    await expect(
      alibaba.ws.apiWs.v1.live({
        params: { model: MODEL },
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "AlibabaError",
      status: handshake.status,
      code: handshake.code,
      message: handshake.message,
      body: handshake.body,
    });
    await expect(
      alibaba.ws.apiWs.v1.live({
        params: { model: MODEL },
        signal: AbortSignal.abort(),
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      status: 499,
      message: "Live connection cancelled",
    });
  });

  it("treats a drop after session.closed as clean, and reports a drop without it and a bad frame", async () => {
    const { socket, wsBaseURL } = await startSocketServer();
    const run = async (play: (peer: WebSocket) => void) => {
      socket.once("connection", play);
      const errors: Error[] = [];
      const connection = await connectAlibabaLive({
        apiKey: "sk-fixture",
        baseURL: wsBaseURL,
        params: { model: MODEL },
        onEvent: () => undefined,
        onError: (error) => errors.push(error),
      });
      connections.push(connection);
      await connection.closed;
      expect(() =>
        connection.send({ type: "session.close", event_id: "evt_late" })
      ).toThrow("Live connection is closed");
      expect(() => connection.sendAudio(new Uint8Array(2))).toThrow(
        "Live connection is closed"
      );
      return errors;
    };
    const finalUsage = { seconds: 3, active_seconds: 3, paused_seconds: 0 };
    expect(
      await run((peer) => {
        peer.send(
          JSON.stringify({ type: "session.closed", usage: finalUsage })
        );
        setTimeout(() => peer.terminate(), 20);
      })
    ).toEqual([]);
    expect(
      await run((peer) => {
        peer.send(
          JSON.stringify({ type: "session.usage.updated", usage: finalUsage })
        );
        setTimeout(() => peer.terminate(), 20);
      })
    ).toMatchObject([
      { status: 502, message: "Live session closed with code 1006" },
    ]);
    expect(await run((peer) => peer.send("not json"))).toMatchObject([
      { status: 502, message: "Invalid live event" },
    ]);
  });
});
