import { expect, it } from "vitest";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  createElevenLabs,
  ElevenLabsError,
  type ElevenLabsSpeechToTextRealtimeClientMessage,
  type ElevenLabsSpeechToTextRealtimeConnection,
  type ElevenLabsSpeechToTextRealtimeParams,
  type ElevenLabsSpeechToTextRealtimeServerMessage,
} from "@apicity/elevenlabs";

// Opt-in: ELEVENLABS_RUN_STT_LIVE=1 runs the free probes (no audio is sent),
// and ELEVENLABS_RUN_STT_LIVE_BILLED=1 also runs the one minimal billed
// realtime session. Run through `op run --env-file=.env --` so
// ELEVENLABS_API_KEY resolves; the key never goes into a transcript, an
// evidence file or a log line. The receipt is the free
// GET /v1/user/subscription character_count, read before and after.
const LIVE_ENABLED = process.env.ELEVENLABS_RUN_STT_LIVE === "1";
const BILLED_ENABLED = process.env.ELEVENLABS_RUN_STT_LIVE_BILLED === "1";
const WRITE_FIXTURES = process.env.ELEVENLABS_WRITE_FIXTURES === "1";
const EVIDENCE_DIR = process.env.ELEVENLABS_STT_LIVE_EVIDENCE_DIR;

const SOURCE_URL = "wss://api.elevenlabs.io/v1/speech-to-text/realtime";
const MODEL = "scribe_v3_live";
// A well-formed id on the documented model_id enum that upstream does not
// serve: a free probe.
const BOGUS_MODEL = "scribe_v99_live";
const AUDIO_FIXTURE_REL = "tests/fixtures/dialog-16k-mono.wav";
const SAMPLE_RATE = 16_000;
// 100 ms of 16 kHz mono 16-bit PCM.
const AUDIO_CHUNK_BYTES = 3200;
const AUDIO_CHUNK_INTERVAL_MS = 100;
// The minimal billed session streams the first 2 s of the fixture.
const BILLED_AUDIO_BYTES = 2 * SAMPLE_RATE * 2;

type TimelineEntry =
  | { send: ElevenLabsSpeechToTextRealtimeClientMessage }
  | { sendAudio: { chunks: number; bytes: number; sample_rate: number } }
  | { receive: ElevenLabsSpeechToTextRealtimeServerMessage }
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
  received: ElevenLabsSpeechToTextRealtimeServerMessage[];
  errors: Error[];
  isClosed: () => boolean;
  commit: () => void;
  sendAudio: (data: Buffer) => void;
  stop: () => Promise<void>;
}

interface HandshakeRefusal {
  refused: true;
  status: number;
  message: string;
  body: unknown;
}

async function openSession(
  elevenlabs: ReturnType<typeof createElevenLabs>,
  params: ElevenLabsSpeechToTextRealtimeParams
): Promise<Session | HandshakeRefusal> {
  const timeline: TimelineEntry[] = [];
  const received: ElevenLabsSpeechToTextRealtimeServerMessage[] = [];
  const errors: Error[] = [];
  let closed = false;
  let clientClosed = false;
  let connection: ElevenLabsSpeechToTextRealtimeConnection;
  try {
    connection = await elevenlabs.ws.v1.speechToText.realtime({
      params,
      onMessage: (message) => {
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
    });
  } catch (error) {
    if (error instanceof ElevenLabsError) {
      return {
        refused: true,
        status: error.status,
        message: error.message,
        body: error.body,
      };
    }
    throw error;
  }
  return {
    timeline,
    received,
    errors,
    isClosed: () => closed,
    commit() {
      timeline.push({
        send: {
          message_type: "input_audio_chunk",
          audio_base_64: "",
          commit: true,
          sample_rate: SAMPLE_RATE,
        },
      });
      connection.commit();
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
            sample_rate: SAMPLE_RATE,
          },
        });
      }
      connection.sendAudio(data);
    },
    async stop() {
      if (!closed) clientClosed = true;
      connection.close();
      await connection.closed;
    },
  };
}

async function readQuota(elevenlabs: ReturnType<typeof createElevenLabs>) {
  const subscription = await elevenlabs.v1.user.subscription();
  return {
    tier: subscription.tier,
    character_count: subscription.character_count,
    character_limit: subscription.character_limit,
  };
}

function requireKey(): string {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    throw new Error("ELEVENLABS_API_KEY is required for the live test");
  }
  return apiKey;
}

it.runIf(LIVE_ENABLED)(
  "verifies the free realtime STT probes: unknown model and session_started without audio",
  { timeout: 120_000 },
  async () => {
    const elevenlabs = createElevenLabs({ apiKey: requireKey() });
    const quotaBefore = await readQuota(elevenlabs);
    await writeEvidence("ac-miw1y4-step1-precall.json", {
      timestamp: new Date().toISOString(),
      quota: quotaBefore,
    });

    // P1: a well-formed but unserved model id, no audio.
    const bogusParams: ElevenLabsSpeechToTextRealtimeParams = {
      model_id: BOGUS_MODEL,
    };
    const bogus = await openSession(elevenlabs, bogusParams);
    let bogusRecord: Record<string, unknown>;
    if ("refused" in bogus) {
      bogusRecord = { handshake: bogus };
    } else {
      await waitForCondition(
        () => bogus.isClosed() || bogus.received.length > 0,
        8_000
      );
      await waitForCondition(() => bogus.isClosed(), 3_000);
      await bogus.stop();
      bogusRecord = {
        timeline: bogus.timeline,
        errors: bogus.errors.map((e) => e.message),
      };
    }
    await writeEvidence("ac-miw1y4-step2-bogus-model.json", {
      timestamp: new Date().toISOString(),
      params: bogusParams,
      ...bogusRecord,
    });

    // P2: the real model, wait for session_started, close without audio.
    const readyParams: ElevenLabsSpeechToTextRealtimeParams = {
      model_id: MODEL,
    };
    const ready = await openSession(elevenlabs, readyParams);
    if ("refused" in ready) {
      throw new Error(`Handshake refused: ${JSON.stringify(ready)}`);
    }
    await waitForCondition(
      () => ready.isClosed() || ready.received.length > 0,
      10_000
    );
    await ready.stop();
    const quotaAfter = await readQuota(elevenlabs);
    await writeEvidence("ac-miw1y4-step3-ready-handshake.json", {
      timestamp: new Date().toISOString(),
      params: readyParams,
      timeline: ready.timeline,
      errors: ready.errors.map((e) => e.message),
      quotaBefore,
      quotaAfter,
    });

    expect(ready.received[0]?.message_type).toBe("session_started");

    await writeFixture(
      "elevenlabs-speech-to-text-realtime-not-found.transcript.json",
      {
        source: SOURCE_URL,
        capturedOn: new Date().toISOString().slice(0, 10),
        model: BOGUS_MODEL,
        params: bogusParams,
        audio: null,
        ...bogusRecord,
        scrubbed: [] as string[],
      }
    );
  }
);

it.runIf(LIVE_ENABLED && BILLED_ENABLED)(
  "captures one minimal billed scribe_v3_live session",
  { timeout: 120_000 },
  async () => {
    const elevenlabs = createElevenLabs({ apiKey: requireKey() });
    const quotaBefore = await readQuota(elevenlabs);

    const wav = await readFile(
      new URL("../fixtures/dialog-16k-mono.wav", import.meta.url)
    );
    const pcm = wavPcm(wav).subarray(0, BILLED_AUDIO_BYTES);
    const params: ElevenLabsSpeechToTextRealtimeParams = { model_id: MODEL };

    const session = await openSession(elevenlabs, params);
    if ("refused" in session) {
      throw new Error(`Handshake refused: ${JSON.stringify(session)}`);
    }
    try {
      // STOP RULE: no audio until the server has started the session.
      const started = await waitForCondition(
        () =>
          session.isClosed() ||
          session.received.some((m) => m.message_type !== undefined),
        15_000
      );
      if (!started || session.received[0]?.message_type !== "session_started") {
        throw new Error(
          `No session_started before audio: ${JSON.stringify(session.timeline)}`
        );
      }

      for (let offset = 0; offset < pcm.length; offset += AUDIO_CHUNK_BYTES) {
        if (session.isClosed()) break;
        session.sendAudio(
          pcm.subarray(offset, Math.min(offset + AUDIO_CHUNK_BYTES, pcm.length))
        );
        await sleep(AUDIO_CHUNK_INTERVAL_MS);
      }
      if (!session.isClosed()) session.commit();

      await waitForCondition(
        () =>
          session.isClosed() ||
          session.received.some(
            (m) =>
              m.message_type === "committed_transcript" ||
              typeof m.error === "string"
          ),
        20_000
      );
      // Let any trailing companion message arrive before closing.
      await sleep(1_000);
    } finally {
      await session.stop();
    }

    // The quota moves after the session ends; give it a moment.
    await sleep(5_000);
    const quotaAfter = await readQuota(elevenlabs);
    const transcript = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: MODEL,
      params,
      audio: {
        fixture: AUDIO_FIXTURE_REL,
        audio_format: "pcm_16000",
        bytes: pcm.length,
        chunkBytes: AUDIO_CHUNK_BYTES,
      },
      timeline: session.timeline,
      scrubbed: [] as string[],
    };
    await writeEvidence("ac-miw1y4-step4-billed-session.json", {
      timestamp: new Date().toISOString(),
      quotaBefore,
      quotaAfter,
      creditsCharged: quotaAfter.character_count - quotaBefore.character_count,
      errors: session.errors.map((e) => e.message),
      transcript,
    });

    expect(session.errors).toEqual([]);
    const committed = session.received.find(
      (m) => m.message_type === "committed_transcript"
    );
    expect(committed?.text?.trim().length ?? 0).toBeGreaterThan(0);

    await writeFixture(
      "elevenlabs-speech-to-text-realtime-scribe-v3-live.transcript.json",
      transcript
    );
  }
);
