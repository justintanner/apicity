import { expect, it } from "vitest";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  createGoogle,
  googleLiveModelName,
  GoogleBidiGenerateContentSetupMessageSchema,
  type GoogleBidiGenerateContentClientMessage,
  type GoogleBidiGenerateContentConnection,
  type GoogleBidiGenerateContentServerMessage,
  type GoogleBidiGenerateContentSetupMessage,
} from "@apicity/google";
import { mintServiceAccountAuth } from "../google-service-account";

// Opt-in: GOOGLE_RUN_LIVE=1 runs the free probes (no audio is sent), and
// GOOGLE_RUN_LIVE_BILLED=1 also runs the one billed transcription session.
// GOOGLE_RUN_LIVE_S2S=1 runs the gemini-3.8-live free probes instead, and
// GOOGLE_RUN_LIVE_S2S_BILLED=1 also runs its one billed spoken turn.
// Run through `op run --env-file=.env --` so GOOGLE_SERVICE_ACCOUNT_JSON (and
// GOOGLE_API_KEY for the express-mode probe) resolve. The OAuth token never
// goes into a transcript, an evidence file or a log line.
const LIVE_ENABLED = process.env.GOOGLE_RUN_LIVE === "1";
const BILLED_ENABLED = process.env.GOOGLE_RUN_LIVE_BILLED === "1";
const S2S_ENABLED = process.env.GOOGLE_RUN_LIVE_S2S === "1";
const S2S_BILLED_ENABLED = process.env.GOOGLE_RUN_LIVE_S2S_BILLED === "1";
const TRANSCRIBE_3_5_ENABLED =
  process.env.GOOGLE_RUN_LIVE_TRANSCRIBE_3_5 === "1";
const TRANSCRIBE_3_5_BILLED_ENABLED =
  process.env.GOOGLE_RUN_LIVE_TRANSCRIBE_3_5_BILLED === "1";
const WRITE_FIXTURES = process.env.GOOGLE_WRITE_FIXTURES === "1";
const EVIDENCE_DIR = process.env.GOOGLE_LIVE_EVIDENCE_DIR;

const LOCATION = "us";
const MODEL = "gemini-transcribe-live-1";
const TRANSCRIBE_3_5_LOCATION =
  process.env.GOOGLE_LIVE_TRANSCRIBE_3_5_LOCATION ?? "global";
const TRANSCRIBE_3_5_MODEL = "gemini-3.5-transcribe-live";
const TRANSCRIBE_3_5_PREVIEW_MODEL = "gemini-3.5-transcribe-live-preview";
const SOCKET_PATH =
  "/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent";
const SOURCE_URL = `wss://aiplatform.${LOCATION}.rep.googleapis.com${SOCKET_PATH}`;
const liveSourceUrl = (location: string) =>
  location === "global"
    ? `wss://aiplatform.googleapis.com${SOCKET_PATH}`
    : location === "us" || location === "eu"
      ? `wss://aiplatform.${location}.rep.googleapis.com${SOCKET_PATH}`
      : `wss://${location}-aiplatform.googleapis.com${SOCKET_PATH}`;
const AUDIO_FIXTURE_REL = "tests/fixtures/dialog-16k-mono.wav";
const AUDIO_MIME_TYPE = "audio/pcm;rate=16000";
// 100 ms of 16 kHz mono 16-bit PCM.
const AUDIO_CHUNK_BYTES = 3200;
const AUDIO_CHUNK_INTERVAL_MS = 100;
const S2S_MODEL = "gemini-3.8-live";
// Trailing silence after the speech helps voice activity detection end the
// user's turn before audioStreamEnd.
const S2S_SILENCE_CHUNKS = 10;
// The fixture keeps each output audio part but not its audio.
const ELIDED_AUDIO = "AAAA";

type TimelineEntry =
  | { send: GoogleBidiGenerateContentClientMessage }
  | { sendAudio: { chunks: number; bytes: number; mimeType: string } }
  | { receive: GoogleBidiGenerateContentServerMessage }
  | { error: { message: string; status?: number; body?: unknown } }
  | { close: { by: "client" | "server" } };

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForCondition(
  predicate: () => boolean,
  timeoutMs: number
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await sleep(50);
  }
  return predicate();
}

async function writeEvidence(name: string, data: unknown): Promise<void> {
  if (!EVIDENCE_DIR) return;
  await writeFile(
    path.join(EVIDENCE_DIR, name),
    JSON.stringify(data, null, 2) + "\n",
    "utf8"
  );
}

async function writeFixture(name: string, data: unknown): Promise<void> {
  if (!WRITE_FIXTURES) return;
  await writeFile(
    new URL(`../fixtures/${name}`, import.meta.url),
    JSON.stringify(data, null, 2) + "\n",
    "utf8"
  );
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

function errorEntry(error: Error): TimelineEntry {
  const detail = error as Error & { status?: number; body?: unknown };
  return {
    error: {
      message: error.message,
      ...(detail.status === undefined ? {} : { status: detail.status }),
      ...(detail.body === undefined || detail.body === null
        ? {}
        : { body: detail.body }),
    },
  };
}

interface Session {
  timeline: TimelineEntry[];
  received: GoogleBidiGenerateContentServerMessage[];
  errors: Error[];
  isClosed: () => boolean;
  connection: GoogleBidiGenerateContentConnection;
  send: (message: GoogleBidiGenerateContentClientMessage) => void;
  sendAudio: (data: Buffer) => void;
  stop: () => Promise<void>;
}

async function openSession(
  google: ReturnType<typeof createGoogle>,
  location: string
): Promise<Session> {
  const timeline: TimelineEntry[] = [];
  const received: GoogleBidiGenerateContentServerMessage[] = [];
  const errors: Error[] = [];
  let closed = false;
  let clientClosed = false;
  const connection =
    await google.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent(
      location,
      {
        onEvent: (message) => {
          received.push(message);
          timeline.push({ receive: message });
        },
        onError: (error) => {
          errors.push(error);
          timeline.push(errorEntry(error));
        },
        onClose: () => {
          closed = true;
          timeline.push({ close: { by: clientClosed ? "client" : "server" } });
        },
      }
    );
  return {
    timeline,
    received,
    errors,
    isClosed: () => closed,
    connection,
    send(message) {
      timeline.push({ send: message });
      connection.send(message);
    },
    sendAudio(data) {
      const last = timeline[timeline.length - 1];
      if (last && "sendAudio" in last) {
        last.sendAudio.chunks += 1;
        last.sendAudio.bytes += data.length;
      } else {
        timeline.push({
          sendAudio: {
            chunks: 1,
            bytes: data.length,
            mimeType: AUDIO_MIME_TYPE,
          },
        });
      }
      connection.send({
        realtimeInput: {
          audio: { mimeType: AUDIO_MIME_TYPE, data: data.toString("base64") },
        },
      });
    },
    async stop() {
      if (!closed) clientClosed = true;
      connection.close();
      await connection.closed;
    },
  };
}

function transcriptionSetup(
  model: string
): GoogleBidiGenerateContentSetupMessage {
  return {
    setup: {
      model,
      generationConfig: { responseModalities: ["TEXT"] },
      inputAudioTranscription: {},
    },
  };
}

// A spoken conversation: audio out with its transcript, one short sentence.
function conversationSetup(
  model: string
): GoogleBidiGenerateContentSetupMessage {
  return {
    setup: {
      model,
      generationConfig: { responseModalities: ["AUDIO"] },
      systemInstruction: {
        parts: [{ text: "Reply with one short sentence." }],
      },
      outputAudioTranscription: {},
    },
  };
}

// Output audio is kept as parts with a placeholder payload; the part count
// and the bytes received are stated beside the timeline.
function elideOutputAudio(timeline: TimelineEntry[]): {
  timeline: TimelineEntry[];
  parts: number;
  bytes: number;
  mimeTypes: string[];
} {
  let parts = 0;
  let bytes = 0;
  const mimeTypes = new Set<string>();
  const elided = timeline.map((entry): TimelineEntry => {
    const turn = "receive" in entry && entry.receive.serverContent?.modelTurn;
    if (!turn || !Array.isArray(turn.parts)) return entry;
    return {
      receive: {
        ...entry.receive,
        serverContent: {
          ...entry.receive.serverContent,
          modelTurn: {
            ...turn,
            parts: turn.parts.map((part) => {
              const inline = part.inlineData;
              if (!inline || typeof inline.data !== "string") return part;
              parts += 1;
              bytes += Buffer.from(inline.data, "base64").length;
              mimeTypes.add(inline.mimeType);
              return { ...part, inlineData: { ...inline, data: ELIDED_AUDIO } };
            }),
          },
        },
      },
    };
  });
  return { timeline: elided, parts, bytes, mimeTypes: [...mimeTypes] };
}

it.runIf(LIVE_ENABLED)(
  "verifies the free Live API probes: handshake, unknown-model setup, and setupComplete without audio",
  { timeout: 120_000 },
  async () => {
    const { oauthToken, project } = await mintServiceAccountAuth();
    const google = createGoogle({ apiKey: "", oauthToken });

    // P1: open on the us multi-region with the OAuth token, send nothing.
    const p1 = await openSession(google, LOCATION);
    await waitForCondition(() => p1.isClosed(), 3_000);
    const p1ClosedByServer = p1.isClosed();
    await p1.stop();
    await writeEvidence("p1-handshake.json", {
      timestamp: new Date().toISOString(),
      source: SOURCE_URL,
      closedByServer: p1ClosedByServer,
      timeline: p1.timeline,
    });
    expect(p1.errors).toEqual([]);
    expect(p1ClosedByServer).toBe(false);

    // P2: a setup naming a model that does not exist.
    const bogusModel = googleLiveModelName("gemini-transcribe-live-404", {
      project,
      location: LOCATION,
    });
    const p2 = await openSession(google, LOCATION);
    p2.send(transcriptionSetup(bogusModel));
    await waitForCondition(
      () => p2.isClosed() || p2.received.some((m) => m.setupComplete),
      20_000
    );
    await p2.stop();
    const notFound = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      location: LOCATION,
      model: "gemini-transcribe-live-404",
      audio: null,
      timeline: p2.timeline,
      scrubbed: [] as string[],
    };
    await writeEvidence("p2-unknown-model.json", notFound);
    await writeFixture(
      "google-bidi-generate-content-not-found.transcript.json",
      notFound
    );
    expect(p2.received.some((m) => m.setupComplete)).toBe(false);
    expect(p2.errors.length).toBeGreaterThan(0);

    // P3: the real setup, then close without sending audio (settles v1).
    const p3 = await openSession(google, LOCATION);
    p3.send(
      transcriptionSetup(
        googleLiveModelName(MODEL, { project, location: LOCATION })
      )
    );
    await waitForCondition(
      () => p3.isClosed() || p3.received.some((m) => m.setupComplete),
      20_000
    );
    const setupComplete = p3.received.some((m) => m.setupComplete);
    await p3.stop();
    await writeEvidence("p3-setup-complete.json", {
      timestamp: new Date().toISOString(),
      source: SOURCE_URL,
      setupComplete,
      timeline: p3.timeline,
    });
    expect(p3.errors).toEqual([]);
    expect(setupComplete).toBe(true);

    // P4 (informational): the same handshake and setup with only the
    // express-mode API key on the global endpoint.
    const apiKey = process.env.GOOGLE_API_KEY;
    if (apiKey) {
      const express = createGoogle({ apiKey });
      const p4 = await openSession(express, "global");
      p4.send(transcriptionSetup(googleLiveModelName(MODEL)));
      await waitForCondition(
        () => p4.isClosed() || p4.received.some((m) => m.setupComplete),
        20_000
      );
      const expressSetupComplete = p4.received.some((m) => m.setupComplete);
      await p4.stop();
      await writeEvidence("p4-express-mode-global.json", {
        timestamp: new Date().toISOString(),
        setupComplete: expressSetupComplete,
        timeline: p4.timeline,
      });
    }
  }
);

it.runIf(LIVE_ENABLED && BILLED_ENABLED)(
  "transcribes dialog-16k-mono.wav with gemini-transcribe-live-1 (billed, guarded by setupComplete)",
  { timeout: 120_000 },
  async () => {
    const { oauthToken, project } = await mintServiceAccountAuth();
    const google = createGoogle({ apiKey: "", oauthToken });
    const pcm = wavPcm(
      await readFile(
        new URL("../fixtures/dialog-16k-mono.wav", import.meta.url)
      )
    );
    const setup = transcriptionSetup(
      googleLiveModelName(MODEL, { project, location: LOCATION })
    );
    expect(
      GoogleBidiGenerateContentSetupMessageSchema.safeParse(setup).success
    ).toBe(true);

    const session = await openSession(google, LOCATION);
    try {
      session.send(setup);
      // Guard: no audio before the server has accepted the setup.
      await waitForCondition(
        () =>
          session.isClosed() || session.received.some((m) => m.setupComplete),
        20_000
      );
      if (
        session.isClosed() ||
        !session.received.some((m) => m.setupComplete)
      ) {
        await writeEvidence("billed-setup-stopped.json", {
          timestamp: new Date().toISOString(),
          timeline: session.timeline,
        });
        throw new Error(
          "STOP RULE: setup was not accepted (audio sent: 0 bytes)"
        );
      }

      for (let offset = 0; offset < pcm.length; offset += AUDIO_CHUNK_BYTES) {
        if (session.isClosed() || session.errors.length > 0) break;
        session.sendAudio(
          pcm.subarray(offset, Math.min(offset + AUDIO_CHUNK_BYTES, pcm.length))
        );
        await sleep(AUDIO_CHUNK_INTERVAL_MS);
      }
      if (!session.isClosed()) {
        session.send({ realtimeInput: { audioStreamEnd: true } });
      }

      // Wait for a final transcription and the usage report, then for the
      // stream to go quiet.
      await waitForCondition(
        () =>
          session.isClosed() ||
          (session.received.some(
            (m) => m.serverContent?.inputTranscription?.text
          ) &&
            session.received.some((m) => m.usageMetadata)),
        30_000
      );
      let seen = -1;
      while (!session.isClosed() && seen !== session.received.length) {
        seen = session.received.length;
        await sleep(3_000);
      }
    } finally {
      await session.stop();
    }

    const transcript = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      location: LOCATION,
      model: MODEL,
      audio: {
        fixture: AUDIO_FIXTURE_REL,
        mimeType: AUDIO_MIME_TYPE,
        bytes: pcm.length,
        chunkBytes: AUDIO_CHUNK_BYTES,
      },
      timeline: session.timeline,
      scrubbed: [] as string[],
    };
    await writeEvidence("billed-session.json", transcript);
    await writeFixture(
      "google-bidi-generate-content-transcribe-live-1.transcript.json",
      transcript
    );

    expect(session.errors).toEqual([]);
    const transcriptText = session.received
      .map((m) => m.serverContent?.inputTranscription?.text ?? "")
      .join("");
    expect(transcriptText.toLowerCase()).toContain("meeting");
    expect(session.received.some((m) => m.usageMetadata)).toBe(true);
  }
);

it.runIf(S2S_ENABLED)(
  "verifies the free gemini-3.8-live probes: unknown-model setup and setupComplete without audio",
  { timeout: 120_000 },
  async () => {
    const { oauthToken, project } = await mintServiceAccountAuth();
    const google = createGoogle({ apiKey: "", oauthToken });

    // S1: a conversation setup naming a model that does not exist.
    const s1 = await openSession(google, LOCATION);
    s1.send(
      conversationSetup(
        googleLiveModelName(`${S2S_MODEL}-404`, { project, location: LOCATION })
      )
    );
    await waitForCondition(
      () => s1.isClosed() || s1.received.some((m) => m.setupComplete),
      20_000
    );
    await s1.stop();
    await writeEvidence("s1-unknown-model.json", {
      timestamp: new Date().toISOString(),
      source: SOURCE_URL,
      model: `${S2S_MODEL}-404`,
      timeline: s1.timeline,
    });
    expect(s1.received.some((m) => m.setupComplete)).toBe(false);
    expect(s1.errors.length).toBeGreaterThan(0);

    // S2: the real conversation setup, closed without sending audio.
    const s2 = await openSession(google, LOCATION);
    s2.send(
      conversationSetup(
        googleLiveModelName(S2S_MODEL, { project, location: LOCATION })
      )
    );
    await waitForCondition(
      () => s2.isClosed() || s2.received.some((m) => m.setupComplete),
      20_000
    );
    const setupComplete = s2.received.some((m) => m.setupComplete);
    await s2.stop();
    await writeEvidence("s2-setup-complete.json", {
      timestamp: new Date().toISOString(),
      source: SOURCE_URL,
      model: S2S_MODEL,
      setupComplete,
      timeline: s2.timeline,
    });
    expect(s2.errors).toEqual([]);
    expect(setupComplete).toBe(true);
  }
);

it.runIf(S2S_ENABLED && S2S_BILLED_ENABLED)(
  "answers dialog-16k-mono.wav out loud with gemini-3.8-live (billed, guarded by setupComplete)",
  { timeout: 120_000 },
  async () => {
    const { oauthToken, project } = await mintServiceAccountAuth();
    const google = createGoogle({ apiKey: "", oauthToken });
    const pcm = wavPcm(
      await readFile(
        new URL("../fixtures/dialog-16k-mono.wav", import.meta.url)
      )
    );
    const setup = conversationSetup(
      googleLiveModelName(S2S_MODEL, { project, location: LOCATION })
    );
    expect(
      GoogleBidiGenerateContentSetupMessageSchema.safeParse(setup).success
    ).toBe(true);

    const startedAt = Date.now();
    const session = await openSession(google, LOCATION);
    try {
      session.send(setup);
      // Guard: no audio before the server has accepted the setup.
      await waitForCondition(
        () =>
          session.isClosed() || session.received.some((m) => m.setupComplete),
        20_000
      );
      if (
        session.isClosed() ||
        !session.received.some((m) => m.setupComplete)
      ) {
        await writeEvidence("s2s-billed-setup-stopped.json", {
          timestamp: new Date().toISOString(),
          timeline: session.timeline,
        });
        throw new Error(
          "STOP RULE: setup was not accepted (audio sent: 0 bytes)"
        );
      }

      const silence = Buffer.alloc(AUDIO_CHUNK_BYTES);
      const chunks: Buffer[] = [];
      for (let offset = 0; offset < pcm.length; offset += AUDIO_CHUNK_BYTES) {
        chunks.push(
          pcm.subarray(offset, Math.min(offset + AUDIO_CHUNK_BYTES, pcm.length))
        );
      }
      for (let i = 0; i < S2S_SILENCE_CHUNKS; i++) chunks.push(silence);
      for (const chunk of chunks) {
        if (session.isClosed() || session.errors.length > 0) break;
        session.sendAudio(chunk);
        await sleep(AUDIO_CHUNK_INTERVAL_MS);
      }
      if (!session.isClosed()) {
        session.send({ realtimeInput: { audioStreamEnd: true } });
      }

      // Wait for the end of the model's turn and the usage report, then for
      // the stream to go quiet.
      await waitForCondition(
        () =>
          session.isClosed() ||
          (session.received.some((m) => m.serverContent?.turnComplete) &&
            session.received.some((m) => m.usageMetadata)),
        45_000
      );
      let seen = -1;
      while (!session.isClosed() && seen !== session.received.length) {
        seen = session.received.length;
        await sleep(3_000);
      }
    } finally {
      await session.stop();
    }

    const output = elideOutputAudio(session.timeline);
    const transcript = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      location: LOCATION,
      model: S2S_MODEL,
      audio: {
        fixture: AUDIO_FIXTURE_REL,
        mimeType: AUDIO_MIME_TYPE,
        bytes: pcm.length,
        chunkBytes: AUDIO_CHUNK_BYTES,
        trailingSilenceChunks: S2S_SILENCE_CHUNKS,
      },
      outputAudio: {
        parts: output.parts,
        bytes: output.bytes,
        mimeTypes: output.mimeTypes,
      },
      wallSeconds: Math.round((Date.now() - startedAt) / 100) / 10,
      timeline: output.timeline,
      scrubbed: ["serverContent.modelTurn.parts.inlineData.data"],
    };
    await writeEvidence("s2s-billed-session.json", {
      ...transcript,
      timeline: session.timeline,
    });
    await writeFixture(
      "google-bidi-generate-content-gemini-3-8-live.transcript.json",
      transcript
    );

    expect(JSON.stringify(transcript)).not.toContain(oauthToken);
    expect(session.errors).toEqual([]);
    expect(output.parts).toBeGreaterThan(0);
    const spoken = session.received
      .map((m) => m.serverContent?.outputTranscription?.text ?? "")
      .join("");
    expect(spoken.trim().length).toBeGreaterThan(0);
    expect(session.received.some((m) => m.serverContent?.turnComplete)).toBe(
      true
    );
    expect(session.received.some((m) => m.usageMetadata)).toBe(true);
  }
);

it.runIf(TRANSCRIBE_3_5_ENABLED)(
  "verifies the free gemini-3.5-transcribe-live probes: unknown-model setup and setupComplete on global and us without audio",
  { timeout: 120_000 },
  async () => {
    const { oauthToken, project } = await mintServiceAccountAuth();
    const google = createGoogle({ apiKey: "", oauthToken });
    const source = liveSourceUrl(TRANSCRIBE_3_5_LOCATION);

    // T1: a setup naming a model that does not exist (free probe).
    const bogusId = `${TRANSCRIBE_3_5_MODEL}-404`;
    const t1 = await openSession(google, TRANSCRIBE_3_5_LOCATION);
    t1.send(
      transcriptionSetup(
        googleLiveModelName(bogusId, {
          project,
          location: TRANSCRIBE_3_5_LOCATION,
        })
      )
    );
    await waitForCondition(
      () => t1.isClosed() || t1.received.some((m) => m.setupComplete),
      20_000
    );
    await t1.stop();
    const notFound = {
      source,
      capturedOn: new Date().toISOString().slice(0, 10),
      location: TRANSCRIBE_3_5_LOCATION,
      model: bogusId,
      audio: null,
      timeline: t1.timeline,
      scrubbed: [] as string[],
    };
    await writeEvidence("t1-3-5-unknown-model.json", notFound);
    await writeFixture(
      "google-bidi-generate-content-gemini-3-5-transcribe-live-not-found.transcript.json",
      notFound
    );
    expect(t1.received.some((m) => m.setupComplete)).toBe(false);
    expect(t1.errors.length).toBeGreaterThan(0);

    // T2: real setup on global, closed without sending audio.
    const t2 = await openSession(google, "global");
    t2.send(
      transcriptionSetup(
        googleLiveModelName(TRANSCRIBE_3_5_MODEL, {
          project,
          location: "global",
        })
      )
    );
    await waitForCondition(
      () => t2.isClosed() || t2.received.some((m) => m.setupComplete),
      20_000
    );
    const globalSetupComplete = t2.received.some((m) => m.setupComplete);
    await t2.stop();
    await writeEvidence("t2-3-5-setup-global.json", {
      timestamp: new Date().toISOString(),
      source: liveSourceUrl("global"),
      model: TRANSCRIBE_3_5_MODEL,
      setupComplete: globalSetupComplete,
      timeline: t2.timeline,
    });
    expect(t2.errors).toEqual([]);
    expect(globalSetupComplete).toBe(true);

    // T3: real setup on us multi-region, closed without sending audio.
    const t3 = await openSession(google, "us");
    t3.send(
      transcriptionSetup(
        googleLiveModelName(TRANSCRIBE_3_5_MODEL, {
          project,
          location: "us",
        })
      )
    );
    await waitForCondition(
      () => t3.isClosed() || t3.received.some((m) => m.setupComplete),
      20_000
    );
    const usSetupComplete = t3.received.some((m) => m.setupComplete);
    await t3.stop();
    await writeEvidence("t3-3-5-setup-us.json", {
      timestamp: new Date().toISOString(),
      source: liveSourceUrl("us"),
      model: TRANSCRIBE_3_5_MODEL,
      setupComplete: usSetupComplete,
      timeline: t3.timeline,
    });
    expect(t3.errors).toEqual([]);
    expect(usSetupComplete).toBe(true);

    // T4 (informational): preview alias on global, closed without audio.
    const t4 = await openSession(google, "global");
    t4.send(
      transcriptionSetup(
        googleLiveModelName(TRANSCRIBE_3_5_PREVIEW_MODEL, {
          project,
          location: "global",
        })
      )
    );
    await waitForCondition(
      () => t4.isClosed() || t4.received.some((m) => m.setupComplete),
      20_000
    );
    const previewSetupComplete = t4.received.some((m) => m.setupComplete);
    await t4.stop();
    await writeEvidence("t4-3-5-preview-setup-global.json", {
      timestamp: new Date().toISOString(),
      source: liveSourceUrl("global"),
      model: TRANSCRIBE_3_5_PREVIEW_MODEL,
      setupComplete: previewSetupComplete,
      timeline: t4.timeline,
    });

    // T5 (informational): express-mode API key on global, closed without audio.
    const apiKey = process.env.GOOGLE_API_KEY;
    if (apiKey) {
      const express = createGoogle({ apiKey });
      const t5 = await openSession(express, "global");
      t5.send(transcriptionSetup(googleLiveModelName(TRANSCRIBE_3_5_MODEL)));
      await waitForCondition(
        () => t5.isClosed() || t5.received.some((m) => m.setupComplete),
        20_000
      );
      const expressSetupComplete = t5.received.some((m) => m.setupComplete);
      await t5.stop();
      await writeEvidence("t5-3-5-express-mode-global.json", {
        timestamp: new Date().toISOString(),
        source: liveSourceUrl("global"),
        model: TRANSCRIBE_3_5_MODEL,
        setupComplete: expressSetupComplete,
        timeline: t5.timeline,
      });
    }
  }
);

it.runIf(TRANSCRIBE_3_5_ENABLED && TRANSCRIBE_3_5_BILLED_ENABLED)(
  "transcribes dialog-16k-mono.wav with gemini-3.5-transcribe-live (billed, guarded by setupComplete)",
  { timeout: 120_000 },
  async () => {
    const { oauthToken, project } = await mintServiceAccountAuth();
    const google = createGoogle({ apiKey: "", oauthToken });
    const pcm = wavPcm(
      await readFile(
        new URL("../fixtures/dialog-16k-mono.wav", import.meta.url)
      )
    );
    const setup = transcriptionSetup(
      googleLiveModelName(TRANSCRIBE_3_5_MODEL, {
        project,
        location: TRANSCRIBE_3_5_LOCATION,
      })
    );
    expect(
      GoogleBidiGenerateContentSetupMessageSchema.safeParse(setup).success
    ).toBe(true);

    const session = await openSession(google, TRANSCRIBE_3_5_LOCATION);
    try {
      session.send(setup);
      // Guard: no audio before the server has accepted the setup.
      await waitForCondition(
        () =>
          session.isClosed() || session.received.some((m) => m.setupComplete),
        20_000
      );
      if (
        session.isClosed() ||
        !session.received.some((m) => m.setupComplete)
      ) {
        await writeEvidence("t-3-5-billed-setup-stopped.json", {
          timestamp: new Date().toISOString(),
          timeline: session.timeline,
        });
        throw new Error(
          "STOP RULE: setup was not accepted (audio sent: 0 bytes)"
        );
      }

      for (let offset = 0; offset < pcm.length; offset += AUDIO_CHUNK_BYTES) {
        if (session.isClosed() || session.errors.length > 0) break;
        session.sendAudio(
          pcm.subarray(offset, Math.min(offset + AUDIO_CHUNK_BYTES, pcm.length))
        );
        await sleep(AUDIO_CHUNK_INTERVAL_MS);
      }
      if (!session.isClosed()) {
        session.send({ realtimeInput: { audioStreamEnd: true } });
      }

      // Wait for a final transcription and the usage report, then for the
      // stream to go quiet.
      await waitForCondition(
        () =>
          session.isClosed() ||
          (session.received.some(
            (m) => m.serverContent?.inputTranscription?.text
          ) &&
            session.received.some((m) => m.usageMetadata)),
        30_000
      );
      let seen = -1;
      while (!session.isClosed() && seen !== session.received.length) {
        seen = session.received.length;
        await sleep(3_000);
      }
    } finally {
      await session.stop();
    }

    const transcript = {
      source: liveSourceUrl(TRANSCRIBE_3_5_LOCATION),
      capturedOn: new Date().toISOString().slice(0, 10),
      location: TRANSCRIBE_3_5_LOCATION,
      model: TRANSCRIBE_3_5_MODEL,
      audio: {
        fixture: AUDIO_FIXTURE_REL,
        mimeType: AUDIO_MIME_TYPE,
        bytes: pcm.length,
        chunkBytes: AUDIO_CHUNK_BYTES,
      },
      timeline: session.timeline,
      scrubbed: [] as string[],
    };
    await writeEvidence("t-3-5-billed-session.json", transcript);
    await writeFixture(
      "google-bidi-generate-content-gemini-3-5-transcribe-live.transcript.json",
      transcript
    );

    expect(JSON.stringify(transcript)).not.toContain(oauthToken);
    expect(session.errors).toEqual([]);
    const transcriptText = session.received
      .map((m) => m.serverContent?.inputTranscription?.text ?? "")
      .join("");
    expect(transcriptText.toLowerCase()).toContain("meeting");
    expect(session.received.some((m) => m.usageMetadata)).toBe(true);
  }
);
