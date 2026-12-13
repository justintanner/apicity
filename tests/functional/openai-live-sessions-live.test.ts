import { expect, it } from "vitest";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  createOpenAi,
  OpenAiError,
  type OpenAiLiveClientEvent,
  type OpenAiLiveConnection,
  type OpenAiLiveServerEvent,
  type OpenAiLiveSessionStartEvent,
} from "@apicity/openai";
import { OpenAiLiveSessionStartEventSchema } from "@apicity/openai/zod";

// Opt-in: OPENAI_RUN_LIVE=1 runs the free probes (a refused key and an
// unknown model; no session starts), and OPENAI_RUN_LIVE_BILLED=1 also runs
// the one billed GPT-Live session. Run through `op run --env-file=.env --` so
// OPENAI_API_KEY resolves. The key never goes into a transcript, an evidence
// file or a log line.
const LIVE_ENABLED = process.env.OPENAI_RUN_LIVE === "1";
const BILLED_ENABLED = process.env.OPENAI_RUN_LIVE_BILLED === "1";
const WRITE_FIXTURES = process.env.OPENAI_WRITE_FIXTURES === "1";
const EVIDENCE_DIR = process.env.OPENAI_LIVE_EVIDENCE_DIR;

const SOURCE_URL = "wss://api.openai.com/v1/live/sessions";
const MODEL = "gpt-live-1";
const AUDIO_FIXTURE_REL = "tests/fixtures/dialog-16k-mono.wav";
const AUDIO_FORMAT = { type: "audio/pcm", rate: 16000 } as const;
// 100 ms of 16 kHz mono 16-bit PCM.
const AUDIO_CHUNK_BYTES = 3200;
const AUDIO_CHUNK_INTERVAL_MS = 100;
// Trailing silence keeps the input stream running while the model answers.
const MAX_SILENCE_CHUNKS = 120;
// The fixture keeps each output audio event but not its audio.
const ELIDED_AUDIO = "AAAA";

type TimelineEntry =
  | { send: OpenAiLiveClientEvent }
  | { sendAudio: { chunks: number; bytes: number; silence: boolean } }
  | { receive: OpenAiLiveServerEvent }
  | { error: { message: string; status?: number; body?: unknown } }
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
  received: OpenAiLiveServerEvent[];
  errors: Error[];
  isClosed: () => boolean;
  connection: OpenAiLiveConnection;
  send: (event: OpenAiLiveClientEvent) => void;
  sendAudio: (data: Buffer, silence: boolean) => void;
  stop: () => Promise<void>;
}

async function openSession(
  openai: ReturnType<typeof createOpenAi>
): Promise<Session> {
  const timeline: TimelineEntry[] = [];
  const received: OpenAiLiveServerEvent[] = [];
  const errors: Error[] = [];
  let closed = false;
  let clientClosed = false;
  const connection = await openai.ws.v1.live.sessions({
    onEvent: (event) => {
      received.push(event);
      timeline.push({ receive: event });
    },
    onError: (error) => {
      errors.push(error);
      timeline.push(errorEntry(error));
    },
    onClose: (code, reason) => {
      closed = true;
      timeline.push({
        close: { by: clientClosed ? "client" : "server", code, reason },
      });
    },
  });
  return {
    timeline,
    received,
    errors,
    isClosed: () => closed,
    connection,
    send(event) {
      timeline.push({ send: event });
      connection.send(event);
    },
    sendAudio(data, silence) {
      const last = timeline[timeline.length - 1];
      if (last && "sendAudio" in last && last.sendAudio.silence === silence) {
        last.sendAudio.chunks += 1;
        last.sendAudio.bytes += data.length;
      } else {
        timeline.push({
          sendAudio: { chunks: 1, bytes: data.length, silence },
        });
      }
      connection.send({
        type: "session.input_audio.append",
        audio: data.toString("base64"),
      });
    },
    async stop() {
      if (!closed) clientClosed = true;
      connection.close();
      await connection.closed;
    },
  };
}

// Output audio is kept as events with a placeholder payload; the byte count
// of what was received is stated beside the timeline.
function elideOutputAudio(timeline: TimelineEntry[]): {
  timeline: TimelineEntry[];
  events: number;
  bytes: number;
} {
  let events = 0;
  let bytes = 0;
  const elided = timeline.map((entry) => {
    if (
      "receive" in entry &&
      entry.receive.type === "session.output_audio.delta" &&
      typeof entry.receive.delta === "string"
    ) {
      events += 1;
      bytes += Buffer.from(entry.receive.delta, "base64").length;
      return { receive: { ...entry.receive, delta: ELIDED_AUDIO } };
    }
    return entry;
  });
  return { timeline: elided, events, bytes };
}

it.runIf(LIVE_ENABLED)(
  "verifies the free GPT-Live probes: a refused key and an unknown model",
  { timeout: 120_000 },
  async () => {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is required");

    // P1: an invalid key is refused with HTTP 401 at the upgrade.
    const refused = createOpenAi({ apiKey: "sk-invalid-live-probe" });
    let handshake: unknown;
    try {
      await refused.ws.v1.live.sessions({ onEvent: () => undefined });
    } catch (error) {
      handshake = error;
    }
    expect(handshake).toBeInstanceOf(OpenAiError);
    const p1 = handshake as OpenAiError;
    const authError = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: null,
      audio: null,
      handshake: {
        status: p1.status,
        code: p1.code ?? null,
        message: p1.message,
        body: p1.body,
      },
      timeline: [],
      scrubbed: [] as string[],
    };
    await writeEvidence("p1-invalid-key.json", authError);
    await writeFixture("openai-live-sessions-auth-error.transcript.json", {
      ...authError,
    });
    expect(p1.status).toBe(401);
    expect(p1.code).toBe("invalid_api_key");

    // P2: session.start naming a model that does not exist.
    const openai = createOpenAi({ apiKey });
    const p2 = await openSession(openai);
    const start: OpenAiLiveSessionStartEvent = {
      type: "session.start",
      event_id: "evt_start",
      session: { model: "gpt-live-404" },
    };
    expect(OpenAiLiveSessionStartEventSchema.safeParse(start).success).toBe(
      true
    );
    p2.send(start);
    await waitForCondition(() => p2.isClosed(), 20_000);
    await p2.stop();
    const notFound = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: "gpt-live-404",
      audio: null,
      timeline: p2.timeline,
      scrubbed: [] as string[],
    };
    await writeEvidence("p2-unknown-model.json", notFound);
    await writeFixture(
      "openai-live-sessions-unknown-model.transcript.json",
      notFound
    );
    expect(p2.received.some((e) => e.type === "session.started")).toBe(false);
    expect(p2.received.find((e) => e.type === "error")?.error?.code).toBe(
      "invalid_model"
    );
  }
);

it.runIf(LIVE_ENABLED && BILLED_ENABLED)(
  "answers dialog-16k-mono.wav on a gpt-live-1 WebSocket session and reports usage in session.closed (billed, guarded by session.started)",
  { timeout: 180_000 },
  async () => {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is required");
    const openai = createOpenAi({ apiKey });
    const pcm = wavPcm(
      await readFile(
        new URL("../fixtures/dialog-16k-mono.wav", import.meta.url)
      )
    );
    const start: OpenAiLiveSessionStartEvent = {
      type: "session.start",
      event_id: "evt_start",
      session: {
        model: MODEL,
        instructions:
          "You are a meeting assistant. Reply to the caller in one short sentence.",
        audio: { format: AUDIO_FORMAT, output: { voice: "marin" } },
      },
    };
    expect(OpenAiLiveSessionStartEventSchema.safeParse(start).success).toBe(
      true
    );

    const session = await openSession(openai);
    const startedAt = Date.now();
    let closedAt = 0;
    try {
      session.send(start);
      // Guard: no audio before the server has started the session.
      await waitForCondition(
        () =>
          session.isClosed() ||
          session.received.some(
            (e) => e.type === "session.started" || e.type === "error"
          ),
        20_000
      );
      if (!session.received.some((e) => e.type === "session.started")) {
        await writeEvidence("billed-start-stopped.json", {
          timestamp: new Date().toISOString(),
          timeline: session.timeline,
        });
        throw new Error(
          "STOP RULE: session.start was not accepted (audio sent: 0 bytes)"
        );
      }

      for (let offset = 0; offset < pcm.length; offset += AUDIO_CHUNK_BYTES) {
        if (session.isClosed() || session.errors.length > 0) break;
        session.sendAudio(
          pcm.subarray(
            offset,
            Math.min(offset + AUDIO_CHUNK_BYTES, pcm.length)
          ),
          false
        );
        await sleep(AUDIO_CHUNK_INTERVAL_MS);
      }

      // Keep the input running with silence until the model has answered
      // and its output has gone quiet for a second.
      const silence = Buffer.alloc(AUDIO_CHUNK_BYTES);
      let lastOutput = 0;
      let seen = session.received.length;
      for (let i = 0; i < MAX_SILENCE_CHUNKS; i++) {
        if (session.isClosed() || session.errors.length > 0) break;
        if (session.received.length !== seen) {
          seen = session.received.length;
          if (
            session.received.some(
              (e) =>
                e.type === "session.output_audio.delta" ||
                e.type === "session.output_transcript.delta"
            )
          ) {
            lastOutput = Date.now();
          }
        }
        if (lastOutput > 0 && Date.now() - lastOutput > 1_000) break;
        session.sendAudio(silence, true);
        await sleep(AUDIO_CHUNK_INTERVAL_MS);
      }

      if (!session.isClosed()) {
        session.send({ type: "session.close", event_id: "evt_close" });
        await waitForCondition(
          () =>
            session.isClosed() ||
            session.received.some((e) => e.type === "session.closed"),
          15_000
        );
        closedAt = Date.now();
        // Let the server end the socket after session.closed.
        await waitForCondition(() => session.isClosed(), 5_000);
      }
    } finally {
      await session.stop();
    }

    const output = elideOutputAudio(session.timeline);
    const closedEvent = session.received.find(
      (e) => e.type === "session.closed"
    );
    const transcript = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: MODEL,
      audio: {
        fixture: AUDIO_FIXTURE_REL,
        format: AUDIO_FORMAT,
        bytes: pcm.length,
        chunkBytes: AUDIO_CHUNK_BYTES,
      },
      outputAudio: { events: output.events, bytes: output.bytes },
      wallSeconds:
        closedAt > 0 ? Math.round((closedAt - startedAt) / 100) / 10 : null,
      timeline: output.timeline,
      scrubbed: ["session.output_audio.delta.delta"],
    };
    await writeEvidence("billed-session.json", {
      ...transcript,
      timeline: session.timeline,
    });
    await writeFixture(
      "openai-live-sessions-gpt-live-1.transcript.json",
      transcript
    );

    expect(JSON.stringify(transcript)).not.toContain(apiKey);
    expect(session.errors).toEqual([]);
    expect(output.events).toBeGreaterThan(0);
    expect(closedEvent?.reason).toBe("close_requested");
    expect(closedEvent?.usage?.seconds).toBeGreaterThan(0);
  }
);
