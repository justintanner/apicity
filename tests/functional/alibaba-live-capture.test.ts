import { expect, it } from "vitest";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  AlibabaError,
  createAlibaba,
  type AlibabaLiveClientEvent,
  type AlibabaLiveConnection,
  type AlibabaLiveServerEvent,
  type AlibabaLiveSessionUpdateEvent,
} from "@apicity/alibaba";
import { AlibabaLiveSessionUpdateEventSchema } from "@apicity/alibaba/zod";

// Opt-in: ALIBABA_RUN_LIVE=1 runs the free probes (an unknown model, then a
// refused key), and ALIBABA_RUN_LIVE_BILLED=1 runs the one billed voice
// session. Run through `op run --env-file=.env --` so DASHSCOPE_API_KEY and
// DASHSCOPE_WORKSPACE_ID resolve (a China (Beijing) workspace). The workspace
// ID names an account: `scrub` replaces it, and everything derived from it,
// before anything is written, and the key never goes into a transcript, an
// evidence file or a log line.
const PROBES_ENABLED = process.env.ALIBABA_RUN_LIVE === "1";
const BILLED_ENABLED = process.env.ALIBABA_RUN_LIVE_BILLED === "1";
const WRITE_FIXTURES = process.env.ALIBABA_WRITE_FIXTURES === "1";
const EVIDENCE_DIR = process.env.ALIBABA_LIVE_EVIDENCE_DIR;

const PLACEHOLDER_ID = "llm-xxxxxxxxxxxxxxxx";
const SOURCE_URL = `wss://${PLACEHOLDER_ID}.cn-beijing.maas.aliyuncs.com/api-ws/v1/live`;
const MODEL = "qwen-audio-4-live";
const UNKNOWN_MODEL = "qwen-audio-4-live-bogus";
const AUDIO_FIXTURE_REL = "tests/fixtures/dialog-16k-mono.wav";
// 20 ms of 16 kHz mono 16-bit PCM, the frame size of Alibaba's quickstart.
const AUDIO_CHUNK_BYTES = 640;
const AUDIO_CHUNK_INTERVAL_MS = 20;
// Silence sent after the speech while the reply arrives, at most.
const MAX_SILENCE_MS = 7_000;
// The reply counts as finished after this long without a transcript delta.
const REPLY_QUIET_MS = 1_200;
// An open session bills, so the socket is dropped after this whatever happens.
const HARD_LIMIT_MS = 30_000;
// The fixture keeps each output audio event but not its audio.
const ELIDED_AUDIO = "AAAA";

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

function credentials(): { apiKey: string; workspaceId: string } {
  const apiKey = process.env.DASHSCOPE_API_KEY;
  const workspaceId = process.env.DASHSCOPE_WORKSPACE_ID;
  if (!apiKey) throw new Error("DASHSCOPE_API_KEY is required");
  if (!workspaceId || !/^[a-z]+-[a-z0-9]+$/i.test(workspaceId)) {
    throw new Error("DASHSCOPE_WORKSPACE_ID is required (llm-… or ws-…)");
  }
  return { apiKey, workspaceId };
}

// Replaces the workspace ID, its bare suffix and every workspaceIdHash value.
function scrub(value: unknown): unknown {
  const { apiKey, workspaceId } = credentials();
  const suffix = workspaceId.slice(workspaceId.indexOf("-") + 1);
  const hashes: string[] = [];
  JSON.stringify(value, (key, child: unknown) => {
    if (/workspace_?id_?hash/i.test(key) && typeof child === "string" && child)
      hashes.push(child);
    return child;
  });
  const text = (input: string) => {
    let output = input;
    for (const [secret, placeholder] of [
      [workspaceId, PLACEHOLDER_ID],
      [suffix, PLACEHOLDER_ID.slice(4)],
      ...hashes.map((hash) => [hash, "WORKSPACE_ID_HASH"]),
    ]) {
      const pattern = new RegExp(
        secret.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "gi"
      );
      output = output.replace(pattern, placeholder);
    }
    return output;
  };
  const scrubbed = text(JSON.stringify(value));
  for (const secret of [apiKey, suffix]) {
    if (scrubbed.toLowerCase().includes(secret.toLowerCase())) {
      throw new Error("scrub left an account value behind; nothing written");
    }
  }
  return JSON.parse(scrubbed) as unknown;
}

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
    await sleep(20);
  }
  return predicate();
}

async function writeEvidence(name: string, data: unknown): Promise<void> {
  if (!EVIDENCE_DIR) return;
  await mkdir(EVIDENCE_DIR, { recursive: true });
  await writeFile(
    path.join(EVIDENCE_DIR, name),
    JSON.stringify(scrub(data), null, 2) + "\n",
    "utf8"
  );
}

async function writeFixture(name: string, data: unknown): Promise<void> {
  if (!WRITE_FIXTURES) return;
  await writeFile(
    new URL(`../fixtures/${name}`, import.meta.url),
    JSON.stringify(scrub(data), null, 2) + "\n",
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

function handshakeOf(error: unknown) {
  expect(error).toBeInstanceOf(AlibabaError);
  const refused = error as AlibabaError;
  return {
    status: refused.status,
    code: refused.code ?? null,
    message: refused.message,
    body: refused.body,
  };
}

interface Session {
  timeline: TimelineEntry[];
  received: AlibabaLiveServerEvent[];
  errors: Error[];
  isClosed: () => boolean;
  has: (...types: string[]) => boolean;
  send: (event: AlibabaLiveClientEvent) => void;
  sendAudio: (data: Buffer) => void;
  stop: () => Promise<void>;
}

async function openSession(apiKey: string, model: string): Promise<Session> {
  const { workspaceId } = credentials();
  const alibaba = createAlibaba({
    apiKey,
    baseURL: `https://${workspaceId}.cn-beijing.maas.aliyuncs.com/compatible-mode/v1`,
  });
  const timeline: TimelineEntry[] = [];
  const received: AlibabaLiveServerEvent[] = [];
  const errors: Error[] = [];
  let closed = false;
  let clientClosed = false;
  const connection: AlibabaLiveConnection = await alibaba.ws.apiWs.v1.live({
    params: { model },
    signal: AbortSignal.timeout(HARD_LIMIT_MS),
    onEvent: (event) => {
      received.push(event);
      timeline.push({ receive: event });
    },
    onError: (error) => {
      errors.push(error);
      const { status, code, body } = error as AlibabaError;
      timeline.push({
        error: {
          message: error.message,
          ...(status === undefined ? {} : { status }),
          ...(code === undefined ? {} : { code }),
          ...(body === undefined || body === null ? {} : { body }),
        },
      });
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
    has: (...types) =>
      closed || received.some((event) => types.includes(event.type)),
    send(event) {
      timeline.push({ send: event });
      connection.send(event);
    },
    sendAudio(data) {
      const last = timeline[timeline.length - 1];
      if (last && "sendAudio" in last) {
        last.sendAudio.chunks += 1;
        last.sendAudio.bytes += data.length;
      } else {
        timeline.push({ sendAudio: { chunks: 1, bytes: data.length } });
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

it.runIf(PROBES_ENABLED)(
  "verifies the free Qwen-Audio-Live probes: an unknown model on the workspace host, then a refused key",
  { timeout: 120_000 },
  async () => {
    const { apiKey } = credentials();

    // P1: a model the socket does not serve. It is refused at the upgrade or
    // with an event; record whichever happens.
    let p1: Session | undefined;
    let refusedModel: unknown;
    try {
      p1 = await openSession(apiKey, UNKNOWN_MODEL);
    } catch (error) {
      refusedModel = error;
    }
    if (p1) {
      const session = p1;
      await waitForCondition(
        () =>
          session.errors.length > 0 || session.has("error", "session.created"),
        15_000
      );
      await waitForCondition(() => session.isClosed(), 3_000);
      await session.stop();
    }
    const unknownModel = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: UNKNOWN_MODEL,
      audio: null,
      ...(refusedModel === undefined
        ? {}
        : { handshake: handshakeOf(refusedModel) }),
      timeline: p1?.timeline ?? [],
      scrubbed: ["workspace id"],
    };
    await writeEvidence("ac-3idkli-p1-unknown-model.json", unknownModel);
    await writeFixture(
      "alibaba-live-unknown-model.transcript.json",
      unknownModel
    );

    // P2: an invalid key.
    let p2: Session | undefined;
    let refusedKey: unknown;
    try {
      p2 = await openSession("sk-invalid-live-probe", MODEL);
    } catch (error) {
      refusedKey = error;
    }
    await p2?.stop();
    const authError = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: MODEL,
      audio: null,
      handshake: refusedKey === undefined ? null : handshakeOf(refusedKey),
      timeline: p2?.timeline ?? [],
      scrubbed: ["workspace id"],
    };
    await writeEvidence("ac-3idkli-p2-invalid-key.json", authError);
    await writeFixture("alibaba-live-auth-error.transcript.json", authError);
  }
);

it.runIf(BILLED_ENABLED)(
  "answers dialog-16k-mono.wav out loud in one qwen-audio-4-live alpha session and reports its seconds in session.closed (billed, guarded by session.updated)",
  { timeout: 90_000 },
  async () => {
    const { apiKey } = credentials();
    const pcm = wavPcm(
      await readFile(
        new URL("../fixtures/dialog-16k-mono.wav", import.meta.url)
      )
    );
    const update: AlibabaLiveSessionUpdateEvent = {
      type: "session.update",
      event_id: "evt_update",
      session: {
        model: "alpha",
        modalities: ["audio", "text"],
        instructions:
          "You are a meeting assistant. When the caller stops speaking, reply at once in one short English sentence.",
        input_audio_format: "pcm",
        output_audio_format: "pcm",
        delegation: { type: "none" },
      },
    };
    expect(AlibabaLiveSessionUpdateEventSchema.safeParse(update).success).toBe(
      true
    );

    const startedAt = Date.now();
    const session = await openSession(apiKey, MODEL);
    let accepted = false;
    let lastTranscriptAt = 0;
    let transcripts = 0;
    try {
      // Guard: no audio before the server has accepted the configuration.
      await waitForCondition(
        () => session.errors.length > 0 || session.has("session.created"),
        5_000
      );
      if (!session.isClosed()) session.send(update);
      await waitForCondition(
        () =>
          session.errors.length > 0 || session.has("session.updated", "error"),
        8_000
      );
      accepted =
        session.errors.length === 0 &&
        session.received.some((event) => event.type === "session.updated") &&
        !session.received.some((event) => event.type === "error");

      if (accepted) {
        // Speech, then silence until the reply has arrived: the model is full
        // duplex and hears the pause only as streamed silence.
        const silence = Buffer.alloc(AUDIO_CHUNK_BYTES);
        const speechChunks = Math.ceil(pcm.length / AUDIO_CHUNK_BYTES);
        const maxChunks =
          speechChunks + Math.ceil(MAX_SILENCE_MS / AUDIO_CHUNK_INTERVAL_MS);
        const streamStart = Date.now();
        for (let index = 0; index < maxChunks; index += 1) {
          if (session.isClosed() || session.errors.length > 0) break;
          if (session.received.some((event) => event.type === "error")) break;
          session.sendAudio(
            index < speechChunks
              ? pcm.subarray(
                  index * AUDIO_CHUNK_BYTES,
                  Math.min((index + 1) * AUDIO_CHUNK_BYTES, pcm.length)
                )
              : silence
          );
          const seen = session.received.filter(
            (event) => event.type === "session.output_transcript.delta"
          ).length;
          if (seen > transcripts) {
            transcripts = seen;
            lastTranscriptAt = Date.now();
          }
          if (
            index >= speechChunks &&
            transcripts > 0 &&
            Date.now() - lastTranscriptAt > REPLY_QUIET_MS
          )
            break;
          const due = streamStart + (index + 1) * AUDIO_CHUNK_INTERVAL_MS;
          if (due > Date.now()) await sleep(due - Date.now());
        }
      }
    } finally {
      // End the session on the server, which stops the billing and states the
      // final usage; drop the socket if it does not answer.
      if (!session.isClosed()) {
        session.send({ type: "session.close", event_id: "evt_close" });
        await waitForCondition(() => session.has("session.closed"), 5_000);
        await waitForCondition(() => session.isClosed(), 2_500);
      }
      await session.stop();
    }

    const wallSeconds = Math.round((Date.now() - startedAt) / 100) / 10;
    const output = elideOutputAudio(session.timeline);
    const closedEvent = session.received.find(
      (event) => event.type === "session.closed"
    );
    const transcript = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: MODEL,
      audio: {
        fixture: AUDIO_FIXTURE_REL,
        format: "pcm",
        sample_rate: 16000,
        bytes: pcm.length,
        chunkBytes: AUDIO_CHUNK_BYTES,
      },
      outputAudio: { events: output.events, bytes: output.bytes },
      wallSeconds,
      timeline: output.timeline,
      scrubbed: ["workspace id", "session.output_audio.delta.delta"],
    };
    await writeEvidence("ac-3idkli-billed-session.json", {
      ...transcript,
      timeline: session.timeline,
    });
    await writeFixture(
      "alibaba-live-qwen-audio-4-live.transcript.json",
      transcript
    );

    expect(accepted).toBe(true);
    expect(session.errors).toEqual([]);
    expect(output.events).toBeGreaterThan(0);
    expect(transcripts).toBeGreaterThan(0);
    expect(closedEvent?.reason).toBe("close_requested");
    expect(closedEvent?.usage?.active_seconds).toBeGreaterThan(0);
  }
);
