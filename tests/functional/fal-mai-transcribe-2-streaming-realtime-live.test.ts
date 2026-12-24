import { expect, it } from "vitest";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  createFal,
  FalError,
  type FalMaiTranscribe2StreamingRealtimeClientEvent,
  type FalMaiTranscribe2StreamingRealtimeConnection,
  type FalMaiTranscribe2StreamingRealtimeServerEvent,
} from "@apicity/fal";

// Opt-in: FAL_RUN_MAI_REALTIME_LIVE=1 runs the free bad-auth probe, and
// FAL_RUN_MAI_REALTIME_LIVE_BILLED=1 also runs the one minimal billed realtime
// session ($0.00015/s, ~7 s = $0.00105 USD). Run through
// `op run --env-file=.env --` so FAL_API_KEY resolves; the key never goes into
// a transcript, an evidence file, or a log line.
const LIVE_ENABLED = process.env.FAL_RUN_MAI_REALTIME_LIVE === "1";
const BILLED_ENABLED = process.env.FAL_RUN_MAI_REALTIME_LIVE_BILLED === "1";
const WRITE_FIXTURES = process.env.FAL_WRITE_FIXTURES === "1";
const EVIDENCE_DIR = process.env.FAL_MAI_REALTIME_LIVE_EVIDENCE_DIR;

const SOURCE_URL =
  "wss://fal.run/microsoft/mai-transcribe-2-streaming/realtime";
const ENDPOINT_ID = "microsoft/mai-transcribe-2-streaming/realtime";
const AUDIO_FIXTURE_REL = "tests/fixtures/dialog-16k-mono.wav";
const SAMPLE_RATE = 16_000;
// 100 ms of 16 kHz mono 16-bit PCM.
const AUDIO_CHUNK_BYTES = 3200;
const AUDIO_CHUNK_INTERVAL_MS = 80;

type TimelineEntry =
  | { send: FalMaiTranscribe2StreamingRealtimeClientEvent }
  | { sendAudio: { chunks: number; bytes: number; sampleRate: number } }
  | {
      receive: {
        wire: "binary-msgpack" | "text-json";
        payload: Record<string, unknown>;
      };
    }
  | {
      error: {
        message: string;
        status?: number;
        type?: string;
        body?: unknown;
      };
    }
  | { close: { by: "client" | "server"; code: number; reason: string } };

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

function requireKey(): string {
  const apiKey = process.env.FAL_API_KEY;
  if (!apiKey) {
    throw new Error("FAL_API_KEY is required for the live test");
  }
  return apiKey;
}

it.runIf(LIVE_ENABLED)(
  "verifies the free bad-auth refusal on MAI-Transcribe-2-Streaming realtime",
  { timeout: 60_000 },
  async () => {
    const fal = createFal({ apiKey: "invalid-id:invalid-secret" });
    const events: FalMaiTranscribe2StreamingRealtimeServerEvent[] = [];
    const errors: FalError[] = [];
    let closed = false;

    const connection = await fal.ws.microsoft.maiTranscribe2Streaming.realtime({
      onEvent: (event) => events.push(event),
      onError: (err) => errors.push(err as FalError),
      onClose: () => {
        closed = true;
      },
    });
    await waitForCondition(() => closed, 15_000);
    await connection.closed;

    expect(events).toEqual([]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(FalError);
    expect(errors[0]?.status).toBe(401);
    expect(errors[0]?.type).toBe("authorization_error");

    await writeEvidence("mai-transcribe-2-streaming-realtime-bad-auth.json", {
      timestamp: new Date().toISOString(),
      errors: errors.map((e) => ({
        message: e.message,
        status: e.status,
        type: e.type,
        body: e.body,
      })),
    });
  }
);

it.runIf(LIVE_ENABLED && BILLED_ENABLED)(
  "captures one minimal billed MAI-Transcribe-2-Streaming realtime session",
  { timeout: 120_000 },
  async () => {
    const fal = createFal({ apiKey: requireKey() });
    const wav = await readFile(
      new URL("../fixtures/dialog-16k-mono.wav", import.meta.url)
    );
    const pcm = wavPcm(wav);

    const timeline: TimelineEntry[] = [];
    const events: FalMaiTranscribe2StreamingRealtimeServerEvent[] = [];
    const errors: Error[] = [];
    let closed = false;
    let clientClosed = false;

    const connection: FalMaiTranscribe2StreamingRealtimeConnection =
      await fal.ws.microsoft.maiTranscribe2Streaming.realtime({
        onEvent: (event) => {
          events.push(event);
          timeline.push({
            receive: { wire: "binary-msgpack", payload: event },
          });
        },
        onError: (err) => {
          errors.push(err);
          const falErr = err as FalError;
          timeline.push({
            error: {
              message: err.message,
              status: falErr.status,
              type: falErr.type,
              body: falErr.body,
            },
          });
        },
        onClose: () => {
          closed = true;
          timeline.push({
            close: {
              by: clientClosed ? "client" : "server",
              code: 1000,
              reason: "done",
            },
          });
        },
      });

    try {
      const created = await waitForCondition(
        () => closed || events.some((e) => e.type === "session.created"),
        20_000
      );
      if (!created || closed) {
        throw new Error(
          `No session.created received: ${JSON.stringify(timeline)}`
        );
      }

      const updateEvent: FalMaiTranscribe2StreamingRealtimeClientEvent = {
        type: "session.update",
        session: {
          type: "transcription",
          audio: {
            input: {
              format: { type: "audio/pcm", rate: SAMPLE_RATE },
              transcription: { language: "en" },
            },
          },
        },
      };
      timeline.push({ send: updateEvent });
      connection.send(updateEvent);

      let chunks = 0;
      for (let offset = 0; offset < pcm.length; offset += AUDIO_CHUNK_BYTES) {
        if (closed) break;
        const chunk = pcm.subarray(
          offset,
          Math.min(offset + AUDIO_CHUNK_BYTES, pcm.length)
        );
        connection.sendAudio(chunk);
        chunks += 1;
        await sleep(AUDIO_CHUNK_INTERVAL_MS);
      }
      timeline.push({
        sendAudio: { chunks, bytes: pcm.length, sampleRate: SAMPLE_RATE },
      });

      if (!closed) {
        timeline.push({ send: { type: "input_audio_buffer.commit" } });
        connection.commit();
      }

      await waitForCondition(
        () =>
          closed ||
          events.some(
            (e) =>
              e.type ===
                "conversation.item.input_audio_transcription.completed" ||
              e.type === "error"
          ),
        20_000
      );
    } finally {
      if (!closed) clientClosed = true;
      connection.close();
      await connection.closed;
    }

    const completed = events.find(
      (e) => e.type === "conversation.item.input_audio_transcription.completed"
    );
    expect(errors).toEqual([]);
    expect(completed?.transcript?.trim().length ?? 0).toBeGreaterThan(0);

    const transcript = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      endpointId: ENDPOINT_ID,
      model: "MAI-Transcribe-2-Streaming",
      audio: {
        fixture: AUDIO_FIXTURE_REL,
        sampleRate: SAMPLE_RATE,
        bytes: pcm.length,
        chunkBytes: AUDIO_CHUNK_BYTES,
        chunks: Math.ceil(pcm.length / AUDIO_CHUNK_BYTES),
      },
      timeline,
      transcript: completed?.transcript,
      scrubbed: ["Authorization header"],
    };

    await writeEvidence("mai-transcribe-2-streaming-realtime-live.json", {
      timestamp: new Date().toISOString(),
      errors: errors.map((e) => e.message),
      transcript,
    });
    await writeFixture(
      "fal-mai-transcribe-2-streaming-realtime.transcript.json",
      transcript
    );
  }
);
