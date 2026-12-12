import { readFileSync } from "node:fs";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { WebSocketServer, type WebSocket } from "ws";
import {
  createElevenLabs,
  ElevenLabsError,
  type ElevenLabsSpeechToTextRealtimeClientMessage,
  type ElevenLabsSpeechToTextRealtimeConnection,
  type ElevenLabsSpeechToTextRealtimeParams,
  type ElevenLabsSpeechToTextRealtimeServerMessage,
} from "@apicity/elevenlabs";
import {
  ElevenLabsSpeechToTextRealtimeModelSchema,
  ElevenLabsSpeechToTextRealtimeParamsSchema,
} from "@apicity/elevenlabs/zod";
import {
  connectElevenLabsSpeechToTextRealtime,
  elevenLabsSpeechToTextRealtimeSampleRate,
  elevenLabsSpeechToTextRealtimeURL,
} from "../../packages/provider/elevenlabs/src/realtime";

type TimelineEntry =
  | { send: ElevenLabsSpeechToTextRealtimeClientMessage }
  | { sendAudio: { chunks: number; bytes: number; sample_rate: number } }
  | { receive: ElevenLabsSpeechToTextRealtimeServerMessage }
  | {
      error: {
        message: string;
        status?: number;
        body?: {
          closeCode: number;
          reason: string;
          message_type?: string;
          error?: string;
        };
      };
    }
  | { close: { by: "client" | "server" } };

interface TranscriptFixture {
  source: string;
  capturedOn: string;
  model: string;
  params: ElevenLabsSpeechToTextRealtimeParams;
  audio: {
    fixture: string;
    audio_format: string;
    bytes: number;
    chunkBytes: number;
  } | null;
  timeline: TimelineEntry[];
  scrubbed: string[];
}

const FIXTURES_DIR = path.resolve(process.cwd(), "tests/fixtures");
const SOCKET_PATH = "/v1/speech-to-text/realtime";

function loadTranscript(name: string): TranscriptFixture {
  return JSON.parse(
    readFileSync(path.join(FIXTURES_DIR, name), "utf8")
  ) as TranscriptFixture;
}

const success = loadTranscript(
  "elevenlabs-speech-to-text-realtime-scribe-v3-live.transcript.json"
);
const notFound = loadTranscript(
  "elevenlabs-speech-to-text-realtime-not-found.transcript.json"
);

function isClientEntry(entry: TimelineEntry): boolean {
  return "send" in entry || "sendAudio" in entry;
}

// Plays the server side of a captured timeline: it sends the server messages
// that preceded the first client message on connect, then after each client
// step the messages that followed it, and closes the socket the way the
// server did. A run of audio chunks is one step.
function replayServer(peer: WebSocket, timeline: TimelineEntry[]): unknown[] {
  const received: unknown[] = [];
  let cursor = 0;
  let audioLeft = 0;
  const flush = () => {
    while (cursor < timeline.length && !isClientEntry(timeline[cursor])) {
      const entry = timeline[cursor];
      cursor += 1;
      if ("receive" in entry) peer.send(JSON.stringify(entry.receive));
      if ("error" in entry && entry.error.body) {
        peer.close(entry.error.body.closeCode, entry.error.body.reason);
        return;
      }
    }
  };
  peer.on("message", (data) => {
    const message = JSON.parse(
      data.toString()
    ) as ElevenLabsSpeechToTextRealtimeClientMessage;
    received.push(message);
    if (
      message.message_type === "input_audio_chunk" &&
      message.audio_base_64 !== ""
    ) {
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

describe("ElevenLabs realtime speech-to-text WebSocket transport", () => {
  const connections: ElevenLabsSpeechToTextRealtimeConnection[] = [];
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

  describe("elevenLabsSpeechToTextRealtimeURL", () => {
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
      expect(elevenLabsSpeechToTextRealtimeURL(undefined, baseURL)).toBe(
        expected
      );
    });

    it("serializes every documented query parameter, lists as repeated keys", () => {
      const built = new URL(
        elevenLabsSpeechToTextRealtimeURL({
          model_id: "scribe_v3_live",
          audio_format: "pcm_24000",
          num_channels: 2,
          use_multi_channel: true,
          language_code: "en",
          secondary_languages: ["fr", "de"],
          commit_strategy: "vad",
          vad_threshold: 0.4,
          vad_silence_threshold_secs: 1.5,
          min_speech_duration_ms: 100,
          min_silence_duration_ms: 200,
          include_timestamps: true,
          include_language_detection: false,
          keyterms: ["Apicity", "Scribe"],
          no_verbatim: true,
          multilang_mode: true,
          diarize: true,
          infer_speaker_names: true,
          entity_detection: ["pii", "pci"],
          entity_redaction_mode: "redacted",
          filter_background_audio: true,
          keepalive_interval_ms: 1000,
          enable_logging: false,
        })
      );
      expect(`${built.protocol}//${built.host}${built.pathname}`).toBe(
        `wss://api.elevenlabs.io${SOCKET_PATH}`
      );
      expect([...built.searchParams.keys()]).toEqual([
        "model_id",
        "audio_format",
        "num_channels",
        "use_multi_channel",
        "language_code",
        "secondary_languages",
        "secondary_languages",
        "commit_strategy",
        "vad_threshold",
        "vad_silence_threshold_secs",
        "min_speech_duration_ms",
        "min_silence_duration_ms",
        "include_timestamps",
        "include_language_detection",
        "keyterms",
        "keyterms",
        "no_verbatim",
        "multilang_mode",
        "diarize",
        "infer_speaker_names",
        "entity_detection",
        "entity_detection",
        "entity_redaction_mode",
        "filter_background_audio",
        "keepalive_interval_ms",
        "enable_logging",
      ]);
      expect(built.searchParams.get("model_id")).toBe("scribe_v3_live");
      expect(built.searchParams.getAll("secondary_languages")).toEqual([
        "fr",
        "de",
      ]);
      expect(built.searchParams.getAll("keyterms")).toEqual([
        "Apicity",
        "Scribe",
      ]);
      expect(built.searchParams.getAll("entity_detection")).toEqual([
        "pii",
        "pci",
      ]);
      expect(built.searchParams.get("include_language_detection")).toBe(
        "false"
      );
      expect(built.searchParams.get("enable_logging")).toBe("false");
      expect(built.searchParams.get("vad_threshold")).toBe("0.4");
    });

    it("sends a single entity_redaction string and a transcript_edit as one key each", () => {
      const built = new URL(
        elevenLabsSpeechToTextRealtimeURL({
          model_id: "scribe_v2_realtime",
          entity_redaction: "all",
        })
      );
      expect(built.searchParams.getAll("entity_redaction")).toEqual(["all"]);
      const edited = new URL(
        elevenLabsSpeechToTextRealtimeURL({
          model_id: "scribe_v3_live",
          transcript_edit: "Fix brand names",
        })
      );
      expect(edited.searchParams.get("transcript_edit")).toBe(
        "Fix brand names"
      );
    });

    it("refuses a baseURL that is not http(s) or ws(s) with ElevenLabsError 400", () => {
      for (const bad of ["not-a-url", "ftp://api.elevenlabs.io"]) {
        expect(() => elevenLabsSpeechToTextRealtimeURL(undefined, bad)).toThrow(
          ElevenLabsError
        );
        try {
          elevenLabsSpeechToTextRealtimeURL(undefined, bad);
        } catch (error) {
          expect((error as ElevenLabsError).status).toBe(400);
        }
      }
    });

    it.each([
      [undefined, 16000],
      ["pcm_8000", 8000],
      ["pcm_16000", 16000],
      ["pcm_44100", 44100],
      ["ulaw_8000", 8000],
    ] as const)("derives the chunk sample_rate of %s as %d", (format, rate) => {
      expect(elevenLabsSpeechToTextRealtimeSampleRate(format)).toBe(rate);
    });
  });

  it("replays the captured scribe_v3_live session through elevenlabs.ws.v1.speechToText.realtime", async () => {
    const kinds = success.timeline.map((entry) => Object.keys(entry)[0]);
    expect(kinds[0]).toBe("receive");
    expect(kinds.at(-1)).toBe("close");
    const audioEntries = success.timeline.flatMap((entry) =>
      "sendAudio" in entry ? [entry.sendAudio] : []
    );
    const chunks = audioEntries.reduce((n, entry) => n + entry.chunks, 0);
    const bytes = audioEntries.reduce((n, entry) => n + entry.bytes, 0);
    expect(bytes).toBe(success.audio?.bytes);
    expect(chunks).toBe(Math.ceil(bytes / (success.audio?.chunkBytes ?? 1)));

    const { socket, httpBaseURL } = await startSocketServer();
    let apiKeyHeader: string | undefined;
    let requestUrl = "";
    let receivedByServer: unknown[] = [];
    socket.once("connection", (peer, request) => {
      apiKeyHeader = request.headers["xi-api-key"] as string | undefined;
      requestUrl = request.url ?? "";
      receivedByServer = replayServer(peer, success.timeline);
    });

    const elevenlabs = createElevenLabs({
      apiKey: "elevenlabs-fixture-key",
      baseURL: httpBaseURL,
    });
    const messages: ElevenLabsSpeechToTextRealtimeServerMessage[] = [];
    const errors: Error[] = [];
    const connection = await elevenlabs.ws.v1.speechToText.realtime({
      params: success.params,
      onMessage: (message) => messages.push(message),
      onError: (error) => errors.push(error),
    });
    connections.push(connection);

    await expect.poll(() => messages.length).toBeGreaterThanOrEqual(1);
    expect(messages[0]?.message_type).toBe("session_started");
    expect(messages[0]?.config?.model_id).toBe("scribe_v3_live");

    const expectedReceives = success.timeline.flatMap((entry) =>
      "receive" in entry ? [entry.receive] : []
    );
    const chunk = new Uint8Array(success.audio?.chunkBytes ?? 3200);
    for (const entry of success.timeline) {
      if ("sendAudio" in entry) {
        for (let i = 0; i < entry.sendAudio.chunks; i++) {
          connection.sendAudio(chunk);
        }
      } else if ("send" in entry) {
        connection.commit();
      }
    }

    await expect
      .poll(() => messages.length)
      .toBeGreaterThanOrEqual(expectedReceives.length);
    expect(messages).toEqual(expectedReceives);
    const committed = messages.find(
      (message) => message.message_type === "committed_transcript"
    );
    expect(committed?.text).toBe("Hello. Welcome to the meeting.");

    connection.close();
    await connection.closed;
    expect(errors).toEqual([]);
    expect(apiKeyHeader).toBe("elevenlabs-fixture-key");
    expect(requestUrl).toBe(`${SOCKET_PATH}?model_id=scribe_v3_live`);
    expect(receivedByServer).toHaveLength(chunks + 1);
    expect(receivedByServer[0]).toEqual({
      message_type: "input_audio_chunk",
      audio_base_64: Buffer.from(chunk).toString("base64"),
      commit: false,
      sample_rate: 16000,
    });
    expect(receivedByServer.at(-1)).toEqual({
      message_type: "input_audio_chunk",
      audio_base_64: "",
      commit: true,
      sample_rate: 16000,
    });

    expect(() => connection.commit()).toThrow(ElevenLabsError);
    expect(() => connection.sendAudio(new Uint8Array(4))).toThrow(
      ElevenLabsError
    );
  });

  it("replays the captured unknown-model refusal: invalid_request, then close 1008", async () => {
    const recorded = notFound.timeline.find((entry) => "error" in entry);
    if (!recorded || !("error" in recorded)) {
      throw new Error("not-found fixture has no error entry");
    }
    expect(recorded.error.body?.closeCode).toBe(1008);

    const { socket, wsBaseURL } = await startSocketServer();
    socket.once("connection", (peer) => {
      replayServer(peer, notFound.timeline);
    });

    const messages: ElevenLabsSpeechToTextRealtimeServerMessage[] = [];
    const errors: ElevenLabsError[] = [];
    const connection = await connectElevenLabsSpeechToTextRealtime({
      apiKey: "elevenlabs-fixture-key",
      baseURL: wsBaseURL,
      params: notFound.params,
      onMessage: (message) => messages.push(message),
      onError: (error) => errors.push(error as ElevenLabsError),
    });
    connections.push(connection);
    await connection.closed;

    expect(messages).toEqual([
      {
        message_type: "invalid_request",
        error:
          "The model_id 'scribe_v99_live' is invalid. Supported models: 'scribe_v2_realtime', 'scribe_v3_live'.",
      },
    ]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(ElevenLabsError);
    expect(errors[0]?.message).toBe(recorded.error.message);
    expect(errors[0]?.code).toBe("invalid_request");
    expect(errors[0]?.body).toEqual(recorded.error.body);
  });

  it("rejects an HTTP handshake refusal with ElevenLabsError carrying status and body", async () => {
    const url = await startRejectingHttpServer(
      401,
      JSON.stringify({ detail: { status: "invalid_api_key" } })
    );
    await expect(
      connectElevenLabsSpeechToTextRealtime({
        apiKey: "bad-key",
        baseURL: url,
        params: { model_id: "scribe_v3_live" },
        onMessage: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "ElevenLabsError",
      status: 401,
      body: { detail: { status: "invalid_api_key" } },
    });
  });

  it("reports an abnormal close without an error message, and fails closed on invalid frames", async () => {
    const { socket, wsBaseURL } = await startSocketServer();
    socket.once("connection", (peer) => peer.close(1011, "internal error"));
    const errors: ElevenLabsError[] = [];
    const first = await connectElevenLabsSpeechToTextRealtime({
      apiKey: "elevenlabs-fixture-key",
      baseURL: wsBaseURL,
      params: { model_id: "scribe_v3_live" },
      onMessage: () => undefined,
      onError: (error) => errors.push(error as ElevenLabsError),
    });
    connections.push(first);
    await first.closed;
    expect(errors).toHaveLength(1);
    expect(errors[0]?.message).toBe("internal error");
    expect(errors[0]?.body).toEqual({
      closeCode: 1011,
      reason: "internal error",
    });

    socket.once("connection", (peer) => {
      peer.send(JSON.stringify({ text: "no message_type" }));
    });
    const invalid: Error[] = [];
    const messages: unknown[] = [];
    const second = await connectElevenLabsSpeechToTextRealtime({
      apiKey: "elevenlabs-fixture-key",
      baseURL: wsBaseURL,
      params: { model_id: "scribe_v3_live" },
      onMessage: (message) => messages.push(message),
      onError: (error) => invalid.push(error),
    });
    connections.push(second);
    await second.closed;
    expect(messages).toEqual([]);
    expect(invalid).toHaveLength(1);
    expect(invalid[0]?.message).toBe("Invalid realtime speech-to-text message");
  });

  it("sends update_keyterms and previous_text as given", async () => {
    const { socket, wsBaseURL } = await startSocketServer();
    const received: unknown[] = [];
    socket.once("connection", (peer) => {
      peer.on("message", (data) => {
        received.push(JSON.parse(data.toString()) as unknown);
      });
    });
    const connection = await connectElevenLabsSpeechToTextRealtime({
      apiKey: "elevenlabs-fixture-key",
      baseURL: wsBaseURL,
      params: { model_id: "scribe_v3_live", audio_format: "pcm_8000" },
      onMessage: () => undefined,
    });
    connections.push(connection);
    connection.sendAudio(new Uint8Array([1, 2, 3]), {
      previous_text: "Earlier context",
    });
    connection.sendAudio(new Uint8Array([4]), {
      commit: true,
      sample_rate: 22050,
    });
    connection.send({ message_type: "update_keyterms", keyterms: ["Scribe"] });
    await expect.poll(() => received.length).toBe(3);
    expect(received).toEqual([
      {
        message_type: "input_audio_chunk",
        audio_base_64: "AQID",
        commit: false,
        sample_rate: 8000,
        previous_text: "Earlier context",
      },
      {
        message_type: "input_audio_chunk",
        audio_base_64: "BA==",
        commit: true,
        sample_rate: 22050,
      },
      { message_type: "update_keyterms", keyterms: ["Scribe"] },
    ]);
  });

  it("cancels immediately when the AbortSignal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      connectElevenLabsSpeechToTextRealtime({
        apiKey: "elevenlabs-fixture-key",
        params: { model_id: "scribe_v3_live" },
        signal: controller.signal,
        onMessage: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "ElevenLabsError",
      status: 499,
      message: "Realtime speech-to-text connection cancelled",
    });
  });

  describe("ElevenLabsSpeechToTextRealtimeParamsSchema", () => {
    it("accepts the captured params and every documented option", () => {
      expect(
        ElevenLabsSpeechToTextRealtimeParamsSchema.safeParse(success.params)
          .success
      ).toBe(true);
      expect(
        ElevenLabsSpeechToTextRealtimeParamsSchema.safeParse({
          model_id: "scribe_v2_realtime",
          audio_format: "ulaw_8000",
          num_channels: 2,
          use_multi_channel: true,
          language_code: "en",
          secondary_languages: ["fr"],
          commit_strategy: "turn_prediction",
          vad_threshold: 0.4,
          vad_silence_threshold_secs: 1.5,
          min_speech_duration_ms: 100,
          min_silence_duration_ms: 100,
          include_timestamps: true,
          include_language_detection: true,
          keyterms: ["Apicity"],
          no_verbatim: true,
          multilang_mode: true,
          diarize: true,
          entity_detection: "all",
          entity_redaction: ["pii"],
          entity_redaction_mode: "entity_type",
          filter_background_audio: true,
          keepalive_interval_ms: 500,
          enable_logging: true,
        }).success
      ).toBe(true);
      expect(
        ElevenLabsSpeechToTextRealtimeModelSchema.safeParse("scribe_v4_live")
          .success
      ).toBe(true);
    });

    it.each([
      ["missing model_id", {}],
      ["a batch model id", { model_id: "scribe_v3" }],
      ["a misspelled model id", { model_id: "scribe_v3_lve" }],
      [
        "an unknown audio_format",
        { model_id: "scribe_v3_live", audio_format: "mp3" },
      ],
      ["num_channels < 1", { model_id: "scribe_v3_live", num_channels: 0 }],
      [
        "an unknown commit_strategy",
        { model_id: "scribe_v3_live", commit_strategy: "auto" },
      ],
      [
        "keepalive_interval_ms < 500",
        { model_id: "scribe_v3_live", keepalive_interval_ms: 499 },
      ],
      [
        "keepalive_interval_ms > 10000",
        { model_id: "scribe_v3_live", keepalive_interval_ms: 10001 },
      ],
      [
        "entity_redaction with transcript_edit",
        {
          model_id: "scribe_v3_live",
          entity_redaction: "pii",
          transcript_edit: "Fix names",
        },
      ],
      [
        "entity_redaction with infer_speaker_names",
        {
          model_id: "scribe_v3_live",
          entity_redaction: "pii",
          infer_speaker_names: true,
        },
      ],
      [
        "an empty entity_detection list",
        { model_id: "scribe_v3_live", entity_detection: [] },
      ],
    ])("rejects %s", (_label, params) => {
      expect(
        ElevenLabsSpeechToTextRealtimeParamsSchema.safeParse(params).success
      ).toBe(false);
    });

    it("exposes the params schema on the factory leaf", () => {
      const elevenlabs = createElevenLabs({ apiKey: "elevenlabs-type-check" });
      expect(elevenlabs.ws.v1.speechToText.realtime.schema).toBe(
        ElevenLabsSpeechToTextRealtimeParamsSchema
      );
      expectTypeOf<ElevenLabsSpeechToTextRealtimeConnection["sendAudio"]>()
        .parameter(0)
        .toEqualTypeOf<Uint8Array>();
    });
  });
});
