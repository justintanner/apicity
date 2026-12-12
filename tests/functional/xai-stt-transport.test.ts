import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { WebSocketServer } from "ws";
import {
  createXai,
  XaiError,
  type XaiSttStreamingClientEvent,
  type XaiSttStreamingConnection,
  type XaiSttStreamingParams,
  type XaiSttStreamingServerEvent,
} from "@apicity/xai";
import {
  XAI_GROK_VOICE_TRANSCRIBE_2_0,
  XaiSttStreamingParamsSchema,
} from "@apicity/xai/zod";
import {
  connectXaiStt,
  xaiSttURL,
} from "../../packages/provider/xai/src/realtime";

interface SuccessTranscriptFixture {
  source: string;
  capturedOn: string;
  model: string;
  params: XaiSttStreamingParams;
  audio: {
    fixture: string;
    encoding: string;
    sample_rate: number;
    bytes: number;
    chunkBytes: number;
  };
  client: Array<
    XaiSttStreamingClientEvent | { binary: { frames: number; bytes: number } }
  >;
  server: XaiSttStreamingServerEvent[];
  scrubbed: string[];
}

interface NotFoundTranscriptFixture {
  source: string;
  capturedOn: string;
  model: string;
  params: XaiSttStreamingParams;
  audio: null;
  handshake: {
    status: number;
    body: Record<string, unknown>;
  };
  client: XaiSttStreamingClientEvent[];
  server: XaiSttStreamingServerEvent[];
  scrubbed: string[];
}

const successFixture = JSON.parse(
  readFileSync(
    new URL(
      "../fixtures/xai-stt-grok-voice-transcribe-2-0.transcript.json",
      import.meta.url
    ),
    "utf8"
  )
) as SuccessTranscriptFixture;

const notFoundFixture = JSON.parse(
  readFileSync(
    new URL("../fixtures/xai-stt-not-found.transcript.json", import.meta.url),
    "utf8"
  )
) as NotFoundTranscriptFixture;

describe("xAI streaming STT WebSocket transport", () => {
  const connections: XaiSttStreamingConnection[] = [];
  const wsServers: WebSocketServer[] = [];
  const httpServers: Server[] = [];

  afterEach(async () => {
    for (const connection of connections.splice(0)) connection.close();
    for (const server of wsServers.splice(0)) {
      for (const client of server.clients) client.terminate();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    for (const server of httpServers.splice(0)) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  async function startWsServer() {
    const server = new WebSocketServer({ port: 0, host: "127.0.0.1" });
    wsServers.push(server);
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected TCP address");
    }
    return {
      server,
      port: address.port,
      httpBaseURL: `http://127.0.0.1:${address.port}/v1`,
      wsBaseURL: `ws://127.0.0.1:${address.port}/v1/stt`,
    };
  }

  async function startRejectingHttpServer(
    status: number,
    body: string,
    contentType: string
  ) {
    const server = createServer((_req, res) => {
      res.writeHead(status, { "Content-Type": contentType });
      res.end(body);
    });
    httpServers.push(server);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected TCP address");
    }
    return `ws://127.0.0.1:${address.port}/v1/stt`;
  }

  describe("xaiSttURL", () => {
    it.each([
      [undefined, undefined, "wss://api.x.ai/v1/stt"],
      [undefined, "https://api.x.ai/v1", "wss://api.x.ai/v1/stt"],
      [undefined, "https://api.x.ai/v1/", "wss://api.x.ai/v1/stt"],
      [undefined, "https://us.api.x.ai/v1", "wss://us.api.x.ai/v1/stt"],
      [undefined, "https://api.x.ai", "wss://api.x.ai/v1/stt"],
      [undefined, "https://api.x.ai/", "wss://api.x.ai/v1/stt"],
      [undefined, "https://api.x.ai/v1/stt", "wss://api.x.ai/v1/stt"],
      [undefined, "http://127.0.0.1:8080/v1", "ws://127.0.0.1:8080/v1/stt"],
      [undefined, "ws://127.0.0.1:8080", "ws://127.0.0.1:8080/v1/stt"],
      [undefined, "ws://127.0.0.1:8080/", "ws://127.0.0.1:8080/v1/stt"],
      [
        undefined,
        "ws://127.0.0.1:8080/custom/stt",
        "ws://127.0.0.1:8080/custom/stt",
      ],
    ] as const)("maps baseURL %s -> %s", (params, baseURL, expected) => {
      expect(xaiSttURL(params, baseURL)).toBe(expected);
    });

    it("serializes all documented query parameters including repeated keyterm and redact", () => {
      const built = new URL(
        xaiSttURL({
          model: XAI_GROK_VOICE_TRANSCRIBE_2_0,
          encoding: "pcm",
          sample_rate: 16000,
          interim_results: true,
          endpointing: 500,
          language: "en",
          format: true,
          multichannel: true,
          channels: 2,
          diarize: true,
          keyterm: ["Understand The Universe", "Grok"],
          filler_words: false,
          smart_turn: 0.7,
          smart_turn_timeout: 3000,
          vad_threshold: 0.25,
          redact: ["pii", "pci"],
        })
      );

      expect(`${built.protocol}//${built.host}${built.pathname}`).toBe(
        "wss://api.x.ai/v1/stt"
      );
      expect(built.searchParams.get("model")).toBe("grok-voice-transcribe-2.0");
      expect(built.searchParams.get("encoding")).toBe("pcm");
      expect(built.searchParams.get("sample_rate")).toBe("16000");
      expect(built.searchParams.get("interim_results")).toBe("true");
      expect(built.searchParams.get("endpointing")).toBe("500");
      expect(built.searchParams.get("language")).toBe("en");
      expect(built.searchParams.get("format")).toBe("true");
      expect(built.searchParams.get("multichannel")).toBe("true");
      expect(built.searchParams.get("channels")).toBe("2");
      expect(built.searchParams.get("diarize")).toBe("true");
      expect(built.searchParams.getAll("keyterm")).toEqual([
        "Understand The Universe",
        "Grok",
      ]);
      expect(built.searchParams.get("filler_words")).toBe("false");
      expect(built.searchParams.get("smart_turn")).toBe("0.7");
      expect(built.searchParams.get("smart_turn_timeout")).toBe("3000");
      expect(built.searchParams.get("vad_threshold")).toBe("0.25");
      expect(built.searchParams.getAll("redact")).toEqual(["pii", "pci"]);
    });

    it("accepts a single redact string and omits empty language", () => {
      const built = new URL(xaiSttURL({ language: "", redact: "ssn" }));
      expect(built.searchParams.has("language")).toBe(false);
      expect(built.searchParams.getAll("redact")).toEqual(["ssn"]);
    });

    it("rejects invalid baseURLs with XaiError 400", () => {
      for (const bad of ["not-a-url", "ftp://api.x.ai/v1/stt"]) {
        expect(() => xaiSttURL(undefined, bad)).toThrow(XaiError);
        try {
          xaiSttURL(undefined, bad);
        } catch (err) {
          expect((err as XaiError).status).toBe(400);
        }
      }
    });
  });

  it("replays the real grok-voice-transcribe-2.0 streaming session through xai.ws.v1.stt", async () => {
    const { server, httpBaseURL } = await startWsServer();
    let authorization = "";
    let requestUrl = "";
    const receivedBinaryBytes: number[] = [];
    const receivedControl: unknown[] = [];

    server.once("connection", (peer, request) => {
      authorization = request.headers.authorization ?? "";
      requestUrl = request.url ?? "";
      const [created, ...rest] = successFixture.server;
      peer.send(JSON.stringify(created));

      let partialCursor = 0;
      const partials = rest.filter((e) => e.type !== "transcript.done");
      const doneEvent = rest.find((e) => e.type === "transcript.done");

      peer.on("message", (data, isBinary) => {
        if (isBinary) {
          const buf = Buffer.isBuffer(data)
            ? data
            : Buffer.from(data as ArrayBuffer);
          receivedBinaryBytes.push(buf.length);
          if (partialCursor < partials.length) {
            peer.send(JSON.stringify(partials[partialCursor++]));
          }
          return;
        }
        const parsed = JSON.parse(
          data.toString()
        ) as XaiSttStreamingClientEvent;
        receivedControl.push(parsed);
        if (parsed.type === "audio.done") {
          while (partialCursor < partials.length) {
            peer.send(JSON.stringify(partials[partialCursor++]));
          }
          if (doneEvent) {
            peer.send(JSON.stringify(doneEvent));
          }
          peer.close(1000);
        }
      });
    });

    const provider = createXai({
      apiKey: "xai-fixture-key",
      baseURL: httpBaseURL,
    });
    const events: XaiSttStreamingServerEvent[] = [];
    const errors: Error[] = [];
    let closedFlag = false;

    const connection = await provider.ws.v1.stt({
      params: successFixture.params,
      onEvent: (event) => events.push(event),
      onError: (err) => errors.push(err),
      onClose: () => {
        closedFlag = true;
      },
    });
    connections.push(connection);

    await expect.poll(() => events.length).toBeGreaterThanOrEqual(1);
    expect(events[0]).toEqual(successFixture.server[0]);

    const chunk = new Uint8Array(3200);
    connection.sendAudio(chunk);
    connection.sendAudio(chunk);
    connection.send({ type: "finalize" });
    connection.send({ type: "audio.done" });

    await connection.closed;
    expect(closedFlag).toBe(true);
    expect(errors).toEqual([]);
    expect(authorization).toBe("Bearer xai-fixture-key");
    expect(requestUrl).toBe(
      "/v1/stt?model=grok-voice-transcribe-2.0&encoding=pcm&sample_rate=16000&interim_results=true&language=en"
    );
    expect(receivedBinaryBytes).toEqual([3200, 3200]);
    expect(receivedControl).toEqual([
      { type: "finalize" },
      { type: "audio.done" },
    ]);
    expect(events).toEqual(successFixture.server);

    const utteranceFinal = events.find(
      (e) => e.type === "transcript.partial" && e.speech_final === true
    );
    expect(utteranceFinal?.text).toContain("Hello, welcome to the meeting.");
    expect(utteranceFinal?.language).toBe("en");

    const done = events.find((e) => e.type === "transcript.done");
    expect(done?.duration).toBeGreaterThan(0);
    expect(done?.duration).toBe(5.952);

    expect(() => connection.send({ type: "audio.done" })).toThrow(XaiError);
    expect(() => connection.sendAudio(new Uint8Array(4))).toThrow(XaiError);
  });

  it("replays the real 404 not-found handshake rejection for an unknown model", async () => {
    const baseURL = await startRejectingHttpServer(
      notFoundFixture.handshake.status,
      JSON.stringify(notFoundFixture.handshake.body),
      "application/json"
    );

    await expect(
      connectXaiStt({
        apiKey: "xai-fixture-key",
        baseURL,
        params: notFoundFixture.params,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "XaiError",
      status: 404,
      body: notFoundFixture.handshake.body,
    });
  });

  it("rejects 401 unauthorized and 400 plain-text handshake responses with XaiError", async () => {
    const unauthorizedUrl = await startRejectingHttpServer(
      401,
      JSON.stringify({ error: "Invalid API key" }),
      "application/json"
    );
    await expect(
      connectXaiStt({
        apiKey: "bad-key",
        baseURL: unauthorizedUrl,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "XaiError",
      status: 401,
      body: { error: "Invalid API key" },
    });

    const badQueryUrl = await startRejectingHttpServer(
      400,
      "Failed to deserialize query string: encoding: unknown variant `bogus`",
      "text/plain"
    );
    await expect(
      connectXaiStt({
        apiKey: "xai-fixture-key",
        baseURL: badQueryUrl,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "XaiError",
      status: 400,
      body: "Failed to deserialize query string: encoding: unknown variant `bogus`",
    });
  });

  it("delivers server error events and fails closed on invalid frames", async () => {
    const { server, wsBaseURL } = await startWsServer();
    server.once("connection", (peer) => {
      peer.send(
        JSON.stringify({
          type: "error",
          message: 'Invalid message: expected {"type": "audio.done"}',
        })
      );
      peer.send(Buffer.from([0x00, 0x01, 0x02]), { binary: true });
    });

    const events: XaiSttStreamingServerEvent[] = [];
    const errors: Error[] = [];
    const conn = await connectXaiStt({
      apiKey: "xai-fixture-key",
      baseURL: wsBaseURL,
      onEvent: (event) => events.push(event),
      onError: (err) => errors.push(err),
    });
    connections.push(conn);

    await conn.closed;
    expect(events).toEqual([
      {
        type: "error",
        message: 'Invalid message: expected {"type": "audio.done"}',
      },
    ]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(XaiError);
    expect((errors[0] as XaiError).status).toBe(502);
    expect(errors[0]?.message).toBe("Invalid STT event");
  });

  it("cancels immediately when AbortSignal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      connectXaiStt({
        apiKey: "xai-fixture-key",
        signal: controller.signal,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "XaiError",
      status: 499,
      message: "STT connection cancelled",
    });
  });

  describe("XaiSttStreamingParamsSchema", () => {
    it("accepts empty defaults and all documented streaming STT options", () => {
      expect(XaiSttStreamingParamsSchema.safeParse({}).success).toBe(true);
      expect(
        XaiSttStreamingParamsSchema.safeParse({
          model: XAI_GROK_VOICE_TRANSCRIBE_2_0,
          encoding: "pcm",
          sample_rate: 16000,
          interim_results: true,
          endpointing: 400,
          language: "en",
          format: true,
          multichannel: true,
          channels: 2,
          diarize: true,
          keyterm: ["Understand The Universe"],
          filler_words: false,
          smart_turn: 0.7,
          smart_turn_timeout: 3000,
          vad_threshold: 0.2,
          redact: ["pii", "pci"],
        }).success
      ).toBe(true);
      expect(
        XaiSttStreamingParamsSchema.safeParse({
          model: XAI_GROK_VOICE_TRANSCRIBE_2_0,
          encoding: "opus",
          interim_results: true,
          redact: "ssn",
        }).success
      ).toBe(true);
    });

    it.each([
      ["empty model", { model: "" }],
      ["invalid encoding", { encoding: "mp3" }],
      ["unsupported sample_rate", { sample_rate: 12000 }],
      ["endpointing < 0", { endpointing: -1 }],
      ["endpointing > 5000", { endpointing: 5001 }],
      ["channels < 1", { channels: 0 }],
      ["channels > 8", { channels: 9 }],
      ["multichannel without channels", { multichannel: true }],
      ["multichannel with channels=1", { multichannel: true, channels: 1 }],
      [
        "multichannel with opus",
        { encoding: "opus", multichannel: true, channels: 2 },
      ],
      ["opus with channels=2", { encoding: "opus", channels: 2 }],
      ["format without language", { format: true }],
      ["format with empty language", { format: true, language: "" }],
      ["smart_turn < 0", { smart_turn: -0.1 }],
      ["smart_turn > 1", { smart_turn: 1.1 }],
      ["smart_turn_timeout < 1", { smart_turn_timeout: 0 }],
      ["smart_turn_timeout > 5000", { smart_turn_timeout: 5001 }],
      ["vad_threshold < 0", { vad_threshold: -0.1 }],
      ["vad_threshold > 1", { vad_threshold: 1.1 }],
      [
        "keyterm > 100 items",
        { keyterm: Array.from({ length: 101 }, (_, i) => `k${i}`) },
      ],
      ["keyterm item > 50 chars", { keyterm: ["a".repeat(51)] }],
      ["empty redact string", { redact: "" }],
      ["empty redact item", { redact: ["pii", ""] }],
    ])("rejects %s", (_label, params) => {
      expect(XaiSttStreamingParamsSchema.safeParse(params).success).toBe(false);
    });

    it("exposes typed streaming STT contracts on @apicity/xai", () => {
      const provider = createXai({ apiKey: "xai-type-check" });
      expect(provider.ws.v1.stt.schema).toBe(XaiSttStreamingParamsSchema);
      expectTypeOf<XaiSttStreamingConnection["sendAudio"]>().toEqualTypeOf<
        (chunk: Uint8Array) => void
      >();
    });
  });
});
