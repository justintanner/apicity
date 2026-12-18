import { readFileSync } from "node:fs";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocketServer, type WebSocket } from "ws";
import {
  createGoogle,
  googleLiveModelName,
  GoogleError,
  GoogleBidiGenerateContentSetupMessageSchema,
  GoogleLiveModelSchema,
  type GoogleBidiGenerateContentClientMessage,
  type GoogleBidiGenerateContentConnection,
  type GoogleBidiGenerateContentServerMessage,
} from "@apicity/google";
import {
  connectGoogleBidiGenerateContent,
  googleBidiGenerateContentURL,
} from "../../packages/provider/google/src/realtime";

type TimelineEntry =
  | { send: GoogleBidiGenerateContentClientMessage }
  | { sendAudio: { chunks: number; bytes: number; mimeType: string } }
  | { receive: GoogleBidiGenerateContentServerMessage }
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
  location: string;
  model: string;
  audio: {
    fixture: string;
    mimeType: string;
    bytes: number;
    chunkBytes: number;
    trailingSilenceChunks?: number;
  } | null;
  // Present when the fixture elides the model's audio: what was received.
  outputAudio?: { parts: number; bytes: number; mimeTypes: string[] };
  timeline: TimelineEntry[];
  scrubbed: string[];
}

const FIXTURES_DIR = path.resolve(process.cwd(), "tests/fixtures");
const SOCKET_PATH =
  "/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent";

function loadTranscript(name: string): TranscriptFixture {
  return JSON.parse(
    readFileSync(path.join(FIXTURES_DIR, name), "utf8")
  ) as TranscriptFixture;
}

function isClientEntry(entry: TimelineEntry): boolean {
  return "send" in entry || "sendAudio" in entry;
}

// Plays the server side of a captured timeline: after each client message it
// sends the server messages that followed it, and it closes the socket the way
// the server did.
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
    const message = JSON.parse(data.toString()) as {
      realtimeInput?: { audio?: unknown };
    };
    received.push(message);
    if (message.realtimeInput?.audio !== undefined) {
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

describe("Google Vertex Live API BidiGenerateContent WebSocket transport", () => {
  const connections: GoogleBidiGenerateContentConnection[] = [];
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

  // Plays the client side of a captured session through the factory leaf
  // against a local replay server, and returns what each side saw.
  async function replayThroughLeaf(fixture: TranscriptFixture) {
    const { socket, httpBaseURL } = await startSocketServer();
    let receivedByServer: unknown[] = [];
    let authorization = "";
    socket.once("connection", (peer, request) => {
      authorization = request.headers.authorization ?? "";
      receivedByServer = replayServer(peer, fixture.timeline);
    });

    const google = createGoogle({
      apiKey: "",
      oauthToken: "fixture-token",
      baseURL: httpBaseURL,
    });
    const events: GoogleBidiGenerateContentServerMessage[] = [];
    const errors: Error[] = [];
    const connection =
      await google.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent(
        fixture.location,
        {
          onEvent: (message) => events.push(message),
          onError: (error) => errors.push(error),
        }
      );
    connections.push(connection);

    const expectedReceives = fixture.timeline.flatMap((entry) =>
      "receive" in entry ? [entry.receive] : []
    );
    const sentByClient: unknown[] = [];
    let receivesSoFar = 0;
    for (const entry of fixture.timeline) {
      if ("receive" in entry) {
        receivesSoFar += 1;
        await expect
          .poll(() => events.length)
          .toBeGreaterThanOrEqual(receivesSoFar);
      } else if ("send" in entry) {
        connection.send(entry.send);
        sentByClient.push(entry.send);
      } else if ("sendAudio" in entry) {
        for (let i = 0; i < entry.sendAudio.chunks; i++) {
          const audio = {
            realtimeInput: {
              audio: { mimeType: entry.sendAudio.mimeType, data: "AAAA" },
            },
          };
          connection.send(audio);
          sentByClient.push(audio);
        }
      }
    }
    connection.close();
    await connection.closed;
    return {
      authorization,
      errors,
      events,
      expectedReceives,
      receivedByServer,
      sentByClient,
    };
  }

  // The server accepted the setup before the first audio message was sent,
  // the setup validates, and the audio entries add up to the input audio.
  function expectSetupBeforeAudio(fixture: TranscriptFixture) {
    const kinds = fixture.timeline.map((entry) =>
      "send" in entry && "setup" in entry.send
        ? "setup"
        : "receive" in entry && entry.receive.setupComplete
          ? "setupComplete"
          : "sendAudio" in entry
            ? "audio"
            : "other"
    );
    expect(kinds.indexOf("setup")).toBe(0);
    expect(kinds.indexOf("setupComplete")).toBe(1);
    expect(kinds.indexOf("audio")).toBe(2);
    const setup = fixture.timeline[0];
    if (!("send" in setup)) throw new Error("Expected setup first");
    expect(
      GoogleBidiGenerateContentSetupMessageSchema.safeParse(setup.send).success
    ).toBe(true);
    return fixture.timeline.flatMap((entry) =>
      "sendAudio" in entry ? [entry.sendAudio] : []
    );
  }

  it("maps each location to its Live API host and refuses an unsafe location", async () => {
    expect(googleBidiGenerateContentURL("us")).toBe(
      `wss://aiplatform.us.rep.googleapis.com${SOCKET_PATH}`
    );
    expect(googleBidiGenerateContentURL("eu")).toBe(
      `wss://aiplatform.eu.rep.googleapis.com${SOCKET_PATH}`
    );
    expect(googleBidiGenerateContentURL("global")).toBe(
      `wss://aiplatform.googleapis.com${SOCKET_PATH}`
    );
    expect(googleBidiGenerateContentURL("us-central1")).toBe(
      `wss://us-central1-aiplatform.googleapis.com${SOCKET_PATH}`
    );
    expect(googleBidiGenerateContentURL("us", "http://127.0.0.1:9999/v1")).toBe(
      `ws://127.0.0.1:9999${SOCKET_PATH}`
    );
    expect(googleBidiGenerateContentURL("us", "https://proxy.example/v1")).toBe(
      `wss://proxy.example${SOCKET_PATH}`
    );
    expect(googleBidiGenerateContentURL("us", "ws://127.0.0.1:9/")).toBe(
      `ws://127.0.0.1:9${SOCKET_PATH}`
    );
    expect(
      googleBidiGenerateContentURL("us", "ws://127.0.0.1:9/custom/socket?x=1")
    ).toBe("ws://127.0.0.1:9/custom/socket?x=1");

    for (const bad of ["ftp://aiplatform.googleapis.com", "not a url"]) {
      expect(() => googleBidiGenerateContentURL("us", bad)).toThrow(
        "Invalid Live API baseURL"
      );
    }

    const { socket, httpBaseURL } = await startSocketServer();
    let connectionsSeen = 0;
    socket.on("connection", () => {
      connectionsSeen += 1;
    });
    const google = createGoogle({ apiKey: "key", baseURL: httpBaseURL });
    for (const bad of [
      "",
      "US",
      "evil.example/",
      "us@attacker.example",
      "us.attacker.example#",
    ]) {
      expect(() => googleBidiGenerateContentURL(bad)).toThrow(GoogleError);
      await expect(
        google.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent(
          bad,
          { onEvent: () => undefined }
        )
      ).rejects.toMatchObject({ name: "GoogleError", status: 400 });
    }
    expect(connectionsSeen).toBe(0);
  });

  it("sends a Bearer token with oauthToken and x-goog-api-key without it", async () => {
    const { socket, httpBaseURL } = await startSocketServer();
    const seen: Array<{
      authorization?: string;
      apiKey?: string;
      path?: string;
    }> = [];
    socket.on("connection", (_peer, request) => {
      seen.push({
        authorization: request.headers.authorization,
        apiKey: request.headers["x-goog-api-key"] as string | undefined,
        path: request.url,
      });
    });

    const withToken = createGoogle({
      apiKey: "express-key",
      oauthToken: "oauth-token",
      baseURL: httpBaseURL,
    });
    const first =
      await withToken.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent(
        "us",
        { onEvent: () => undefined }
      );
    connections.push(first);
    await expect.poll(() => seen.length).toBe(1);

    const withKey = createGoogle({
      apiKey: "express-key",
      baseURL: httpBaseURL,
    });
    const second =
      await withKey.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent(
        "global",
        { onEvent: () => undefined, headers: { "x-extra": "1" } }
      );
    connections.push(second);
    await expect.poll(() => seen.length).toBe(2);

    expect(seen[0]).toEqual({
      authorization: "Bearer oauth-token",
      apiKey: undefined,
      path: SOCKET_PATH,
    });
    expect(seen[1]).toEqual({
      authorization: undefined,
      apiKey: "express-key",
      path: SOCKET_PATH,
    });
  });

  it("parses JSON in text and binary frames and surfaces close codes and bad frames", async () => {
    const { socket, wsBaseURL } = await startSocketServer();
    socket.once("connection", (peer) => {
      peer.send(JSON.stringify({ setupComplete: { sessionId: "text" } }));
      peer.send(
        Buffer.from(JSON.stringify({ setupComplete: { sessionId: "binary" } })),
        { binary: true }
      );
      setTimeout(() => peer.close(1008, "Publisher model was not found"), 20);
    });

    const events: GoogleBidiGenerateContentServerMessage[] = [];
    const errors: Error[] = [];
    const order: string[] = [];
    const connection = await connectGoogleBidiGenerateContent({
      location: "us",
      apiKey: "key",
      baseURL: wsBaseURL,
      onEvent: (message) => events.push(message),
      onError: (error) => {
        errors.push(error);
        order.push("error");
      },
      onClose: () => order.push("close"),
    });
    connections.push(connection);
    await connection.closed;

    expect(events).toEqual([
      { setupComplete: { sessionId: "text" } },
      { setupComplete: { sessionId: "binary" } },
    ]);
    expect(order).toEqual(["error", "close"]);
    expect(errors[0]).toBeInstanceOf(GoogleError);
    expect(errors[0]).toMatchObject({
      status: 502,
      message: "Publisher model was not found",
      body: { closeCode: 1008, reason: "Publisher model was not found" },
    });
    expect(() =>
      connection.send({ realtimeInput: { audioStreamEnd: true } })
    ).toThrow("closed");

    socket.once("connection", (peer) => {
      peer.send("not json");
    });
    const badErrors: Error[] = [];
    const bad = await connectGoogleBidiGenerateContent({
      location: "us",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (error) => badErrors.push(error),
    });
    connections.push(bad);
    await bad.closed;
    expect(badErrors).toHaveLength(1);
    expect(badErrors[0]).toMatchObject({
      status: 502,
      message: "Invalid Live API message",
    });

    socket.once("connection", (peer) => {
      peer.send(JSON.stringify(["array"]));
    });
    const arrayErrors: Error[] = [];
    const arrayFrame = await connectGoogleBidiGenerateContent({
      location: "us",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (error) => arrayErrors.push(error),
    });
    connections.push(arrayFrame);
    await arrayFrame.closed;
    expect(arrayErrors[0]).toMatchObject({ status: 502 });

    // A normal server close (1000) and a caller close are not errors.
    socket.once("connection", (peer) => {
      setTimeout(() => peer.close(1000), 20);
    });
    const normalErrors: Error[] = [];
    const normal = await connectGoogleBidiGenerateContent({
      location: "us",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (error) => normalErrors.push(error),
    });
    await normal.closed;
    const callerErrors: Error[] = [];
    const caller = await connectGoogleBidiGenerateContent({
      location: "us",
      baseURL: wsBaseURL,
      onEvent: () => undefined,
      onError: (error) => callerErrors.push(error),
    });
    caller.close();
    await caller.closed;
    expect(normalErrors).toEqual([]);
    expect(callerErrors).toEqual([]);
  });

  it("rejects an HTTP answer to the upgrade with its status, and an aborted connect with 499", async () => {
    const server = createServer((_request, response) => {
      response.writeHead(404, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: { code: 404 } }));
    });
    httpServers.push(server);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected TCP address");
    }
    await expect(
      connectGoogleBidiGenerateContent({
        location: "us",
        baseURL: `http://127.0.0.1:${address.port}`,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      name: "GoogleError",
      status: 404,
      message: "Live API handshake failed with HTTP 404",
      body: { error: { code: 404 } },
    });

    const controller = new AbortController();
    controller.abort();
    await expect(
      connectGoogleBidiGenerateContent({
        location: "us",
        baseURL: `http://127.0.0.1:${address.port}`,
        signal: controller.signal,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({ status: 499 });
  });

  it("names Live models by resource name and validates the setup message", () => {
    expect(googleLiveModelName("gemini-transcribe-live-1")).toBe(
      "publishers/google/models/gemini-transcribe-live-1"
    );
    const name = googleLiveModelName("gemini-transcribe-live-1", {
      project: "my-project",
      location: "us",
    });
    expect(name).toBe(
      "projects/my-project/locations/us/publishers/google/models/gemini-transcribe-live-1"
    );
    expect(() => googleLiveModelName("")).toThrow(GoogleError);
    expect(() =>
      googleLiveModelName("gemini-transcribe-live-1", {
        project: "p",
        location: "us/../x",
      })
    ).toThrow(GoogleError);

    expect(GoogleLiveModelSchema.options[0].options).toEqual([
      "gemini-transcribe-live-1",
      "gemini-3.5-transcribe-live",
      "gemini-3.5-transcribe-live-preview",
      "gemini-3.8-live",
    ]);
    expect(
      GoogleLiveModelSchema.safeParse("gemini-3.5-transcribe-live").success
    ).toBe(true);
    expect(
      GoogleLiveModelSchema.safeParse("gemini-3.5-transcribe-live-preview")
        .success
    ).toBe(true);
    expect(GoogleLiveModelSchema.safeParse("gemini-3.8-live").success).toBe(
      true
    );
    expect(GoogleLiveModelSchema.safeParse("gpt-4o").success).toBe(false);
    expect(
      GoogleBidiGenerateContentSetupMessageSchema.safeParse({
        setup: {
          model: googleLiveModelName("gemini-3.5-transcribe-live", {
            project: "my-project",
            location: "global",
          }),
          generationConfig: { responseModalities: ["TEXT"] },
          realtimeInputConfig: {
            automaticActivityDetection: { disabled: true },
          },
          inputAudioTranscription: {
            mode: "SMART",
            languageCodes: ["en-US", "it-IT"],
            customVocabulary: ["apicity"],
            sourceText: "Draft agenda: 1. Q3 metrics",
          },
        },
      }).success
    ).toBe(true);
    expect(
      GoogleBidiGenerateContentSetupMessageSchema.safeParse({
        setup: {
          model: googleLiveModelName("gemini-3.8-live", {
            project: "my-project",
            location: "us-central1",
          }),
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } },
            },
          },
          systemInstruction: { parts: [{ text: "Be brief." }] },
          outputAudioTranscription: {},
        },
      }).success
    ).toBe(true);

    const schema = GoogleBidiGenerateContentSetupMessageSchema;
    for (const model of [
      name,
      "publishers/google/models/gemini-transcribe-live-1",
    ]) {
      expect(
        schema.safeParse({
          setup: {
            model,
            generationConfig: { responseModalities: ["TEXT"] },
            inputAudioTranscription: { languageCodes: ["en-US"] },
            realtimeInputConfig: {
              automaticActivityDetection: {
                endOfSpeechSensitivity: "END_SENSITIVITY_HIGH",
                silenceDurationMs: 300,
              },
            },
          },
        }).success
      ).toBe(true);
    }
    for (const model of [
      "gemini-transcribe-live-1",
      "models/gemini-transcribe-live-1",
      "projects/p/locations/US/publishers/google/models/gemini-transcribe-live-1",
    ]) {
      expect(schema.safeParse({ setup: { model } }).success).toBe(false);
    }
    expect(
      schema.safeParse({
        setup: { model: name },
        realtimeInput: { audioStreamEnd: true },
      }).success
    ).toBe(false);
    expect(
      createGoogle({ apiKey: "key" }).ws.google.cloud.aiplatform.v1
        .llmBidiService.bidiGenerateContent.schema
    ).toBe(GoogleBidiGenerateContentSetupMessageSchema);
  });

  it("replays the captured gemini-transcribe-live-1 session over google.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent", async () => {
    const fixture = loadTranscript(
      "google-bidi-generate-content-transcribe-live-1.transcript.json"
    );
    expect(fixture.scrubbed).toEqual([]);
    expect(JSON.stringify(fixture)).not.toMatch(/ya29\.|Bearer\s|AIza/);
    expect(fixture.model).toBe("gemini-transcribe-live-1");

    const audioEntries = expectSetupBeforeAudio(fixture);
    expect(audioEntries.reduce((sum, entry) => sum + entry.bytes, 0)).toBe(
      fixture.audio?.bytes
    );

    const {
      authorization,
      errors,
      events,
      expectedReceives,
      receivedByServer,
      sentByClient,
    } = await replayThroughLeaf(fixture);

    expect(authorization).toBe("Bearer fixture-token");
    expect(errors).toEqual([]);
    expect(receivedByServer).toEqual(sentByClient);
    expect(events).toEqual(expectedReceives);

    const final = events.find(
      (message) => message.serverContent?.inputTranscription?.text
    );
    expect(final?.serverContent?.inputTranscription).toMatchObject({
      text: "Hello, welcome to the meeting. Today, we will discuss the project timeline and deliverables.",
      languageCode: "en",
    });
    const usage = events.find(
      (message) => message.usageMetadata
    )?.usageMetadata;
    expect(usage).toMatchObject({
      promptTokenCount: 149,
      candidatesTokenCount: 18,
      promptTokensDetails: [{ modality: "AUDIO", tokenCount: 149 }],
      candidatesTokensDetails: [{ modality: "TEXT", tokenCount: 18 }],
    });
  });

  it("replays the captured gemini-3.5-transcribe-live global session over google.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent", async () => {
    const fixture = loadTranscript(
      "google-bidi-generate-content-gemini-3-5-transcribe-live.transcript.json"
    );
    expect(fixture.scrubbed).toEqual([]);
    expect(JSON.stringify(fixture)).not.toMatch(/ya29\.|Bearer\s|AIza/);
    expect(fixture.model).toBe("gemini-3.5-transcribe-live");
    expect(fixture.location).toBe("global");
    expect(fixture.source).toBe(
      `wss://aiplatform.googleapis.com${SOCKET_PATH}`
    );

    const audioEntries = expectSetupBeforeAudio(fixture);
    expect(audioEntries.reduce((sum, entry) => sum + entry.bytes, 0)).toBe(
      fixture.audio?.bytes
    );

    const {
      authorization,
      errors,
      events,
      expectedReceives,
      receivedByServer,
      sentByClient,
    } = await replayThroughLeaf(fixture);

    expect(authorization).toBe("Bearer fixture-token");
    expect(errors).toEqual([]);
    expect(receivedByServer).toEqual(sentByClient);
    expect(events).toEqual(expectedReceives);

    expect(
      events.filter(
        (message) => message.serverContent?.interimInputTranscription?.text
      ).length
    ).toBeGreaterThan(0);
    const final = events.find(
      (message) => message.serverContent?.inputTranscription?.text
    );
    expect(final?.serverContent?.inputTranscription).toMatchObject({
      text: "Hello, welcome to the meeting. Today, we will discuss the project timeline and deliverables.",
    });
    expect(
      events.some((message) => message.serverContent?.generationComplete)
    ).toBe(true);
    const usage = events.find(
      (message) => message.usageMetadata
    )?.usageMetadata;
    expect(usage).toEqual({
      promptTokenCount: 149,
      candidatesTokenCount: 18,
      totalTokenCount: 167,
      promptTokensDetails: [{ modality: "AUDIO", tokenCount: 149 }],
      candidatesTokensDetails: [{ modality: "TEXT", tokenCount: 18 }],
    });
  });

  it("replays the captured gemini-3.8-live spoken turn: 24 kHz audio parts, transcript, turnComplete and usage", async () => {
    const fixture = loadTranscript(
      "google-bidi-generate-content-gemini-3-8-live.transcript.json"
    );
    expect(fixture.scrubbed).toEqual([
      "serverContent.modelTurn.parts.inlineData.data",
    ]);
    expect(JSON.stringify(fixture)).not.toMatch(/ya29\.|Bearer\s|AIza/);
    expect(fixture.model).toBe("gemini-3.8-live");

    // Speech plus trailing silence, then audioStreamEnd.
    const audioEntries = expectSetupBeforeAudio(fixture);
    const chunkBytes = fixture.audio?.chunkBytes ?? 0;
    const silenceBytes =
      (fixture.audio?.trailingSilenceChunks ?? 0) * chunkBytes;
    expect(silenceBytes).toBeGreaterThan(0);
    expect(audioEntries.reduce((sum, entry) => sum + entry.bytes, 0)).toBe(
      (fixture.audio?.bytes ?? 0) + silenceBytes
    );
    const setup = fixture.timeline[0];
    if (!("send" in setup) || !("setup" in setup.send)) {
      throw new Error("Expected setup first");
    }
    expect(setup.send.setup.generationConfig?.responseModalities).toEqual([
      "AUDIO",
    ]);
    const sends = fixture.timeline.flatMap((entry) =>
      "send" in entry ? [entry.send] : []
    );
    expect(sends[sends.length - 1]).toEqual({
      realtimeInput: { audioStreamEnd: true },
    });

    const {
      authorization,
      errors,
      events,
      expectedReceives,
      receivedByServer,
      sentByClient,
    } = await replayThroughLeaf(fixture);

    expect(authorization).toBe("Bearer fixture-token");
    expect(errors).toEqual([]);
    expect(receivedByServer).toEqual(sentByClient);
    expect(events).toEqual(expectedReceives);

    // The model's reply: elided audio parts whose count the fixture states.
    const audioParts = events.flatMap(
      (message) =>
        message.serverContent?.modelTurn?.parts?.flatMap((part) =>
          part.inlineData ? [part.inlineData] : []
        ) ?? []
    );
    expect(audioParts).toHaveLength(fixture.outputAudio?.parts ?? -1);
    expect(fixture.outputAudio).toEqual({
      parts: 11,
      bytes: 80642,
      mimeTypes: ["audio/pcm;rate=24000"],
    });
    for (const part of audioParts) {
      expect(part).toEqual({ mimeType: "audio/pcm;rate=24000", data: "AAAA" });
    }
    expect(
      events
        .map(
          (message) => message.serverContent?.outputTranscription?.text ?? ""
        )
        .join("")
    ).toBe("Thank you, I am ready to begin.");
    expect(
      events.findIndex((message) => message.serverContent?.generationComplete)
    ).toBeLessThan(
      events.findIndex((message) => message.serverContent?.turnComplete)
    );
    const usage = events.find(
      (message) => message.usageMetadata
    )?.usageMetadata;
    expect(usage).toEqual({
      promptTokenCount: 162,
      candidatesTokenCount: 56,
      totalTokenCount: 419,
      promptTokensDetails: [
        { modality: "AUDIO", tokenCount: 156 },
        { modality: "TEXT", tokenCount: 6 },
      ],
      candidatesTokensDetails: [
        { modality: "AUDIO", tokenCount: 47 },
        { modality: "TEXT", tokenCount: 9 },
      ],
      thoughtsTokenCount: 201,
    });
  });

  it.each([
    ["gemini-transcribe-live-404", "google-bidi-generate-content-not-found"],
    [
      "gemini-3.5-transcribe-live-404",
      "google-bidi-generate-content-gemini-3-5-transcribe-live-not-found",
    ],
    [
      "gemini-3.8-live-404",
      "google-bidi-generate-content-gemini-3-8-live-not-found",
    ],
  ])(
    "replays the captured unknown-model setup for %s as a 1008 close that reaches onError",
    async (model, name) => {
      const fixture = loadTranscript(`${name}.transcript.json`);
      expect(fixture.model).toBe(model);
      expect(fixture.scrubbed).toEqual([]);
      expect(fixture.audio).toBeNull();
      const recorded = fixture.timeline.find((entry) => "error" in entry);
      if (!recorded || !("error" in recorded) || !recorded.error.body) {
        throw new Error("Expected a recorded close");
      }
      expect(recorded.error.body.closeCode).toBe(1008);
      expect(recorded.error.body.reason).toMatch(/^Publisher model .* was not/);

      const { socket, wsBaseURL } = await startSocketServer();
      socket.once("connection", (peer) => {
        replayServer(peer, fixture.timeline);
      });
      const events: GoogleBidiGenerateContentServerMessage[] = [];
      const errors: Error[] = [];
      let closedByServer = false;
      const connection = await connectGoogleBidiGenerateContent({
        location: fixture.location,
        oauthToken: "fixture-token",
        baseURL: wsBaseURL,
        onEvent: (message) => events.push(message),
        onError: (error) => errors.push(error),
        onClose: () => {
          closedByServer = true;
        },
      });
      connections.push(connection);
      const setup = fixture.timeline[0];
      if (!("send" in setup)) throw new Error("Expected setup first");
      connection.send(setup.send);
      await connection.closed;

      expect(closedByServer).toBe(true);
      expect(events).toEqual([]);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toBeInstanceOf(GoogleError);
      expect(errors[0]).toMatchObject({
        status: recorded.error.status,
        message: recorded.error.message,
        body: recorded.error.body,
      });
    }
  );
});
