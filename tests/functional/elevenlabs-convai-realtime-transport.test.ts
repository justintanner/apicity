import { readFileSync } from "node:fs";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { WebSocketServer, type WebSocket } from "ws";
import {
  ElevenLabsError,
  type ElevenLabsRealtimeClientEvent,
  type ElevenLabsRealtimeConnection,
  type ElevenLabsRealtimeServerEvent,
} from "@apicity/elevenlabs";
import {
  connectElevenLabsRealtime,
  elevenLabsRealtimeURL,
} from "../../packages/provider/elevenlabs/src/realtime";

type TimelineEntry =
  | { send: ElevenLabsRealtimeClientEvent }
  | { sendAudio: { chunks: number; bytes: number; sample_rate: number } }
  | { receive: ElevenLabsRealtimeServerEvent }
  | {
      receiveAudio: {
        type: string;
        chunks: number;
        bytes: number;
        response_id?: string;
        item_id?: string;
        output_index?: number;
        content_index?: number;
      };
    }
  | {
      error: {
        message: string;
        status?: number;
        body?: { closeCode: number; reason: string };
      };
    }
  | { close: { by: "client" | "server" } };

interface TranscriptFixture {
  source: string;
  capturedOn: string;
  model: string | null;
  sessionRequest?: Record<string, unknown>;
  audio: {
    fixture: string;
    input_format: string;
    bytes: number;
    chunkBytes: number;
  } | null;
  timeline: TimelineEntry[];
  scrubbed: string[];
}

const FIXTURES_DIR = path.resolve(process.cwd(), "tests/fixtures");
const SOCKET_PATH = "/v1/convai/realtime";

function loadTranscript(name: string): TranscriptFixture {
  return JSON.parse(
    readFileSync(path.join(FIXTURES_DIR, name), "utf8")
  ) as TranscriptFixture;
}

const success = loadTranscript(
  "elevenlabs-convai-realtime-v1-max.transcript.json"
);
const authError = loadTranscript(
  "elevenlabs-convai-realtime-auth-error.transcript.json"
);

function isClientEntry(entry: TimelineEntry): boolean {
  return "send" in entry || "sendAudio" in entry;
}

function splitBytes(total: number, chunks: number): number[] {
  const base = Math.floor(total / chunks);
  const rem = total - base * chunks;
  return Array.from({ length: chunks }, (_, i) => base + (i < rem ? 1 : 0));
}

// Replays the server side of a captured OpenAI-compatible Realtime timeline:
// sends server events before the first client action on connect, advances on
// each client event / audio chunk run, expands collapsed receiveAudio entries
// back into response.output_audio.delta frames with matching byte lengths, and
// closes with the recorded close code/reason when present.
function replayServer(peer: WebSocket, timeline: TimelineEntry[]): unknown[] {
  const received: unknown[] = [];
  let cursor = 0;
  let audioLeft = 0;
  const flush = () => {
    while (cursor < timeline.length && !isClientEntry(timeline[cursor])) {
      const entry = timeline[cursor];
      cursor += 1;
      if ("receive" in entry) {
        peer.send(JSON.stringify(entry.receive));
      } else if ("receiveAudio" in entry) {
        const sizes = splitBytes(
          entry.receiveAudio.bytes,
          entry.receiveAudio.chunks
        );
        for (const size of sizes) {
          peer.send(
            JSON.stringify({
              type: entry.receiveAudio.type,
              response_id: entry.receiveAudio.response_id,
              item_id: entry.receiveAudio.item_id,
              output_index: entry.receiveAudio.output_index,
              content_index: entry.receiveAudio.content_index,
              delta: Buffer.alloc(size).toString("base64"),
            })
          );
        }
      } else if ("error" in entry && entry.error.body) {
        peer.close(entry.error.body.closeCode, entry.error.body.reason);
        return;
      }
    }
  };
  peer.on("message", (data) => {
    const event = JSON.parse(data.toString()) as ElevenLabsRealtimeClientEvent;
    received.push(event);
    if (event.type === "input_audio_buffer.append") {
      if (audioLeft === 0) {
        const entry = timeline[cursor];
        if (!entry || !("sendAudio" in entry)) {
          throw new Error("Unexpected audio append in replay");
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

describe("ElevenLabs ConvAI Realtime WebSocket transport", () => {
  const connections: ElevenLabsRealtimeConnection[] = [];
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

  async function startRejectingHttpServer(status: number, body: string) {
    const server = createServer((_req, res) => {
      res.writeHead(status, { "Content-Type": "application/json" });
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

  describe("elevenLabsRealtimeURL", () => {
    it.each([
      [undefined, `wss://api.elevenlabs.io${SOCKET_PATH}`],
      ["https://api.elevenlabs.io", `wss://api.elevenlabs.io${SOCKET_PATH}`],
      ["https://api.elevenlabs.io/", `wss://api.elevenlabs.io${SOCKET_PATH}`],
      ["https://api.elevenlabs.io/v1", `wss://api.elevenlabs.io${SOCKET_PATH}`],
      [
        "https://api.eu.residency.elevenlabs.io",
        `wss://api.eu.residency.elevenlabs.io${SOCKET_PATH}`,
      ],
      [
        `https://api.us.elevenlabs.io${SOCKET_PATH}`,
        `wss://api.us.elevenlabs.io${SOCKET_PATH}`,
      ],
      ["http://127.0.0.1:8080", `ws://127.0.0.1:8080${SOCKET_PATH}`],
      ["ws://127.0.0.1:8080", `ws://127.0.0.1:8080${SOCKET_PATH}`],
      ["ws://127.0.0.1:8080/custom", "ws://127.0.0.1:8080/custom"],
    ] as const)("maps baseURL %s -> %s", (baseURL, expected) => {
      expect(elevenLabsRealtimeURL(baseURL)).toBe(expected);
    });

    it("refuses a baseURL that is not http(s) or ws(s) with ElevenLabsError 400", () => {
      for (const bad of ["not-a-url", "ftp://api.elevenlabs.io"]) {
        expect(() => elevenLabsRealtimeURL(bad)).toThrow(ElevenLabsError);
        try {
          elevenLabsRealtimeURL(bad);
        } catch (error) {
          expect((error as ElevenLabsError).status).toBe(400);
        }
      }
    });
  });

  it("replays the captured eleven_realtime_v1_max turn over connectElevenLabsRealtime", async () => {
    const kinds = success.timeline.map((entry) => Object.keys(entry)[0]);
    expect(kinds[0]).toBe("receive");
    expect(kinds.at(-1)).toBe("close");

    const audioSendEntries = success.timeline.flatMap((entry) =>
      "sendAudio" in entry ? [entry.sendAudio] : []
    );
    const sendChunks = audioSendEntries.reduce((n, e) => n + e.chunks, 0);
    const sendBytes = audioSendEntries.reduce((n, e) => n + e.bytes, 0);
    expect(sendBytes).toBe(success.audio?.bytes);
    expect(sendChunks).toBe(
      Math.ceil(sendBytes / (success.audio?.chunkBytes ?? 1))
    );

    const expectedAudioChunks = success.timeline.reduce(
      (n, e) => n + ("receiveAudio" in e ? e.receiveAudio.chunks : 0),
      0
    );
    const expectedAudioBytes = success.timeline.reduce(
      (n, e) => n + ("receiveAudio" in e ? e.receiveAudio.bytes : 0),
      0
    );
    const expectedNonAudioEvents = success.timeline.flatMap((entry) =>
      "receive" in entry ? [entry.receive] : []
    );

    const { socket, httpBaseURL } = await startSocketServer();
    let authHeader: string | undefined;
    let customHeader: string | undefined;
    let requestUrl = "";
    let receivedByServer: unknown[] = [];
    socket.once("connection", (peer, request) => {
      authHeader = request.headers.authorization;
      customHeader = request.headers["x-trace-test"] as string | undefined;
      requestUrl = request.url ?? "";
      receivedByServer = replayServer(peer, success.timeline);
    });

    const events: ElevenLabsRealtimeServerEvent[] = [];
    const errors: Error[] = [];
    const connection = await connectElevenLabsRealtime({
      clientSecret: "ek_fixture_client_secret",
      baseURL: httpBaseURL,
      headers: { "x-trace-test": "replay-1" },
      onEvent: (event) => events.push(event),
      onError: (error) => errors.push(error),
    });
    connections.push(connection);

    await expect.poll(() => events.length).toBeGreaterThanOrEqual(2);
    expect(events[0]?.type).toBe("session.created");
    expect(events[0]?.session?.model).toBe("eleven_realtime_v1_max");
    expect(events[1]?.type).toBe("conversation.created");

    const chunk = new Uint8Array(success.audio?.chunkBytes ?? 4800);
    for (const entry of success.timeline) {
      if ("sendAudio" in entry) {
        for (let i = 0; i < entry.sendAudio.chunks; i++) {
          connection.sendAudio(chunk);
        }
      } else if ("send" in entry) {
        connection.send(entry.send);
      }
    }

    const totalExpectedEvents =
      expectedNonAudioEvents.length + expectedAudioChunks;
    await expect
      .poll(() => events.length)
      .toBeGreaterThanOrEqual(totalExpectedEvents);

    const nonAudioEvents = events.filter(
      (e) => e.type !== "response.output_audio.delta"
    );
    const audioDeltaEvents = events.filter(
      (e) => e.type === "response.output_audio.delta"
    );
    expect(nonAudioEvents).toEqual(expectedNonAudioEvents);
    expect(audioDeltaEvents).toHaveLength(expectedAudioChunks);
    expect(
      audioDeltaEvents.reduce(
        (n, e) => n + Buffer.from(e.delta ?? "", "base64").length,
        0
      )
    ).toBe(expectedAudioBytes);

    const userTranscript = nonAudioEvents.find(
      (e) => e.type === "conversation.item.input_audio_transcription.completed"
    );
    expect(userTranscript?.transcript).toBe("Hello. Welcome to the meeting.");

    const assistantReply = nonAudioEvents
      .filter((e) => e.type === "response.output_audio_transcript.delta")
      .map((e) => e.delta ?? "")
      .join("");
    expect(assistantReply).toBe(
      "Hello! I am ready to join the meeting whenever you are."
    );

    connection.close();
    await connection.closed;

    expect(errors).toEqual([]);
    expect(authHeader).toBe("Bearer ek_fixture_client_secret");
    expect(customHeader).toBe("replay-1");
    expect(requestUrl).toBe(SOCKET_PATH);
    expect(receivedByServer).toHaveLength(sendChunks + 2);
    expect(receivedByServer[0]).toEqual({
      type: "input_audio_buffer.append",
      audio: Buffer.from(chunk).toString("base64"),
    });
    expect(receivedByServer.slice(-2)).toEqual([
      { type: "input_audio_buffer.commit" },
      { type: "response.create" },
    ]);

    expect(() =>
      connection.send({ type: "input_audio_buffer.commit" })
    ).toThrow(ElevenLabsError);
    expect(() => connection.sendAudio(new Uint8Array(4))).toThrow(
      ElevenLabsError
    );
  });

  it("replays the captured auth-error refusal: close 4001 mapped to HTTP 401", async () => {
    const recorded = authError.timeline.find((entry) => "error" in entry);
    if (!recorded || !("error" in recorded)) {
      throw new Error("auth-error fixture has no error entry");
    }
    expect(recorded.error.body?.closeCode).toBe(4001);

    const { socket, wsBaseURL } = await startSocketServer();
    socket.once("connection", (peer) => {
      replayServer(peer, authError.timeline);
    });

    const events: ElevenLabsRealtimeServerEvent[] = [];
    const errors: ElevenLabsError[] = [];
    let closed = false;
    const connection = await connectElevenLabsRealtime({
      clientSecret: "ek_invalid_apicity_probe",
      baseURL: wsBaseURL,
      onEvent: (event) => events.push(event),
      onError: (error) => errors.push(error as ElevenLabsError),
      onClose: () => {
        closed = true;
      },
    });
    connections.push(connection);
    await connection.closed;

    expect(closed).toBe(true);
    expect(events).toEqual([]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(ElevenLabsError);
    expect(errors[0]?.status).toBe(401);
    expect(errors[0]?.message).toBe("Authentication required");
    expect(errors[0]?.body).toEqual({
      closeCode: 4001,
      reason: "Authentication required",
    });
  });

  it("rejects an HTTP handshake refusal with ElevenLabsError carrying status and body", async () => {
    const url = await startRejectingHttpServer(
      403,
      JSON.stringify({ detail: { status: "realtime_not_enabled" } })
    );
    await expect(
      connectElevenLabsRealtime({
        clientSecret: "ek_test_secret",
        baseURL: url,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "ElevenLabsError",
      status: 403,
      body: { detail: { status: "realtime_not_enabled" } },
    });
  });

  it("handles normal close 1000 cleanly, reports non-1000 closes as 502, and rejects malformed or binary frames", async () => {
    const { socket, wsBaseURL } = await startSocketServer();

    socket.once("connection", (peer) => peer.close(1000, "session complete"));
    const normalErrors: Error[] = [];
    const normal = await connectElevenLabsRealtime({
      clientSecret: "ek_test_secret",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (error) => normalErrors.push(error),
    });
    connections.push(normal);
    await normal.closed;
    expect(normalErrors).toEqual([]);

    socket.once("connection", (peer) => peer.close(1011, "upstream reset"));
    const abnormalErrors: ElevenLabsError[] = [];
    const abnormal = await connectElevenLabsRealtime({
      clientSecret: "ek_test_secret",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (error) => abnormalErrors.push(error as ElevenLabsError),
    });
    connections.push(abnormal);
    await abnormal.closed;
    expect(abnormalErrors).toHaveLength(1);
    expect(abnormalErrors[0]?.status).toBe(502);
    expect(abnormalErrors[0]?.message).toBe("upstream reset");
    expect(abnormalErrors[0]?.body).toEqual({
      closeCode: 1011,
      reason: "upstream reset",
    });

    socket.once("connection", (peer) => {
      peer.send(JSON.stringify({ missingType: true }));
    });
    const invalidJsonErrors: Error[] = [];
    const invalidJsonEvents: unknown[] = [];
    const malformed = await connectElevenLabsRealtime({
      clientSecret: "ek_test_secret",
      baseURL: wsBaseURL,
      onEvent: (event) => invalidJsonEvents.push(event),
      onError: (error) => invalidJsonErrors.push(error),
    });
    connections.push(malformed);
    await malformed.closed;
    expect(invalidJsonEvents).toEqual([]);
    expect(invalidJsonErrors).toHaveLength(1);
    expect(invalidJsonErrors[0]?.message).toBe("Invalid realtime event");

    socket.once("connection", (peer) => {
      peer.send(Buffer.from([0, 1, 2, 3]), { binary: true });
    });
    const binaryErrors: Error[] = [];
    const binaryConn = await connectElevenLabsRealtime({
      clientSecret: "ek_test_secret",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (error) => binaryErrors.push(error),
    });
    connections.push(binaryConn);
    await binaryConn.closed;
    expect(binaryErrors).toHaveLength(1);
    expect(binaryErrors[0]?.message).toBe("Invalid realtime event");
  });

  it("rejects missing clientSecret with 400 and pre-aborted AbortSignal with 499", async () => {
    await expect(
      connectElevenLabsRealtime({
        clientSecret: "",
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "ElevenLabsError",
      status: 400,
      message: "Realtime requires a clientSecret",
    });

    const controller = new AbortController();
    controller.abort();
    await expect(
      connectElevenLabsRealtime({
        clientSecret: "ek_test_secret",
        signal: controller.signal,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "ElevenLabsError",
      status: 499,
      message: "Realtime connection cancelled",
    });

    expectTypeOf<ElevenLabsRealtimeConnection["sendAudio"]>()
      .parameter(0)
      .toEqualTypeOf<Uint8Array>();
  });
});
