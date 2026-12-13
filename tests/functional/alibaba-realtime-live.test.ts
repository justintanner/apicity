import { expect, it } from "vitest";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  AlibabaError,
  createAlibaba,
  type AlibabaRealtimeClientEvent,
  type AlibabaRealtimeConnection,
  type AlibabaRealtimeServerEvent,
  type AlibabaRealtimeSessionUpdateEvent,
} from "@apicity/alibaba";
import { AlibabaRealtimeSessionUpdateEventSchema } from "@apicity/alibaba/zod";

// Opt-in: ALIBABA_RUN_REALTIME_LIVE=1 runs the free probes (the models list,
// a refused key, an unknown model and a session opened and closed before any
// audio), and ALIBABA_RUN_REALTIME_LIVE_BILLED=1 also runs the one billed
// voice turn. Run through `op run --env-file=.env --` so DASHSCOPE_API_KEY
// resolves (a China (Beijing) key, served on dashscope.aliyuncs.com). The key
// never goes into a transcript, an evidence file or a log line.
const LIVE_ENABLED = process.env.ALIBABA_RUN_REALTIME_LIVE === "1";
const BILLED_ENABLED = process.env.ALIBABA_RUN_REALTIME_LIVE_BILLED === "1";
const WRITE_FIXTURES = process.env.ALIBABA_WRITE_FIXTURES === "1";
const EVIDENCE_DIR = process.env.ALIBABA_REALTIME_EVIDENCE_DIR;

const SOURCE_URL = "wss://dashscope.aliyuncs.com/api-ws/v1/realtime";
const MODEL = "qwen-audio-3.0-realtime-plus";
const UNKNOWN_MODEL = "qwen-audio-3.0-realtime-bogus";
const AUDIO_FIXTURE_REL = "tests/fixtures/dialog-16k-mono.wav";
// 100 ms of 16 kHz mono 16-bit PCM, the chunk size the user guide recommends.
const AUDIO_CHUNK_BYTES = 3200;
const AUDIO_CHUNK_INTERVAL_MS = 100;
// The fixture keeps each output audio event but not its audio.
const ELIDED_AUDIO = "AAAA";

type TimelineEntry =
  | { send: AlibabaRealtimeClientEvent }
  | { sendAudio: { chunks: number; bytes: number } }
  | { receive: AlibabaRealtimeServerEvent }
  | {
      error: {
        message: string;
        status?: number;
        code?: string;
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
  received: AlibabaRealtimeServerEvent[];
  errors: Error[];
  isClosed: () => boolean;
  send: (event: AlibabaRealtimeClientEvent) => void;
  sendAudio: (data: Buffer) => void;
  stop: () => Promise<void>;
}

async function openSession(
  alibaba: ReturnType<typeof createAlibaba>,
  model: string
): Promise<Session> {
  const timeline: TimelineEntry[] = [];
  const received: AlibabaRealtimeServerEvent[] = [];
  const errors: Error[] = [];
  let closed = false;
  let clientClosed = false;
  const connection: AlibabaRealtimeConnection =
    await alibaba.ws.apiWs.v1.realtime({
      params: { model },
      onEvent: (event) => {
        received.push(event);
        timeline.push({ receive: event });
      },
      onError: (error) => {
        errors.push(error);
        const detail = error as Error & {
          status?: number;
          code?: string;
          body?: unknown;
        };
        timeline.push({
          error: {
            message: error.message,
            ...(detail.status === undefined ? {} : { status: detail.status }),
            ...(detail.code === undefined ? {} : { code: detail.code }),
            ...(detail.body === undefined || detail.body === null
              ? {}
              : { body: detail.body }),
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
      entry.receive.type === "response.audio.delta" &&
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
  "verifies the free DashScope Realtime probes: models list, a refused key, an unknown model, and a session closed before any audio",
  { timeout: 120_000 },
  async () => {
    const apiKey = process.env.DASHSCOPE_API_KEY;
    if (!apiKey) throw new Error("DASHSCOPE_API_KEY is required");
    const alibaba = createAlibaba({ apiKey });

    // P0: the key is alive and lists the model.
    const models = await alibaba.get.compatibleMode.v1.models();
    const listed = models.data.some((model) => model.id === MODEL);
    await writeEvidence("ac-4jyrtz-p0-models.json", {
      timestamp: new Date().toISOString(),
      modelCount: models.data.length,
      listsModel: listed,
    });
    expect(listed).toBe(true);

    // P1: an invalid key is refused at the upgrade.
    let refusedKey: unknown;
    try {
      await createAlibaba({
        apiKey: "sk-invalid-realtime-probe",
      }).ws.apiWs.v1.realtime({
        params: { model: MODEL },
        onEvent: () => undefined,
      });
    } catch (error) {
      refusedKey = error;
    }
    const authError = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: MODEL,
      audio: null,
      handshake: handshakeOf(refusedKey),
      timeline: [],
      scrubbed: [] as string[],
    };
    await writeEvidence("ac-4jyrtz-p1-invalid-key.json", authError);
    await writeFixture(
      "alibaba-realtime-auth-error.transcript.json",
      authError
    );

    // P2: a model the socket does not serve. It is refused at the upgrade or
    // with an error event; record whichever happens.
    let p2: Session | undefined;
    let refusedModel: unknown;
    try {
      p2 = await openSession(alibaba, UNKNOWN_MODEL);
    } catch (error) {
      refusedModel = error;
    }
    if (p2) {
      await waitForCondition(
        () =>
          p2.isClosed() ||
          p2.received.some(
            (e) => e.type === "error" || e.type === "session.created"
          ),
        15_000
      );
      await sleep(1_000);
      await p2.stop();
    }
    const notFound = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: UNKNOWN_MODEL,
      audio: null,
      ...(refusedModel === undefined
        ? {}
        : { handshake: handshakeOf(refusedModel) }),
      timeline: p2?.timeline ?? [],
      scrubbed: [] as string[],
    };
    await writeEvidence("ac-4jyrtz-p2-unknown-model.json", notFound);
    await writeFixture(
      "alibaba-realtime-unknown-model.transcript.json",
      notFound
    );
    expect(refusedModel).toBeUndefined();
    expect(p2?.received).toEqual([]);
    expect(p2?.errors[0]).toBeInstanceOf(AlibabaError);
    expect(p2?.errors[0]).toMatchObject({
      status: 400,
      code: "InvalidParameter",
      message: "Model not exist.",
    });

    // P3: the model opens a session on this host; close it before any
    // client event, so nothing is billed.
    const p3 = await openSession(alibaba, MODEL);
    await waitForCondition(
      () =>
        p3.isClosed() ||
        p3.received.some(
          (e) => e.type === "session.created" || e.type === "error"
        ),
      15_000
    );
    await p3.stop();
    await writeEvidence("ac-4jyrtz-p3-session-created.json", {
      timestamp: new Date().toISOString(),
      timeline: p3.timeline,
    });
    expect(p3.errors).toEqual([]);
    expect(
      p3.received.find((e) => e.type === "session.created")?.session?.model
    ).toBe(MODEL);
  }
);

it.runIf(LIVE_ENABLED && BILLED_ENABLED)(
  "answers dialog-16k-mono.wav out loud on a qwen-audio-3.0-realtime-plus push-to-talk turn and reports usage in response.done (billed, guarded by session.updated)",
  { timeout: 180_000 },
  async () => {
    const apiKey = process.env.DASHSCOPE_API_KEY;
    if (!apiKey) throw new Error("DASHSCOPE_API_KEY is required");
    const alibaba = createAlibaba({ apiKey });
    const pcm = wavPcm(
      await readFile(
        new URL("../fixtures/dialog-16k-mono.wav", import.meta.url)
      )
    );
    const update: AlibabaRealtimeSessionUpdateEvent = {
      type: "session.update",
      session: {
        modalities: ["audio", "text"],
        voice: "longanqian",
        instructions:
          "You are a meeting assistant. Reply to the caller in one short English sentence.",
        input_audio_format: "pcm",
        output_audio_format: "pcm",
        turn_detection: null,
      },
    };
    expect(
      AlibabaRealtimeSessionUpdateEventSchema.safeParse(update).success
    ).toBe(true);

    const session = await openSession(alibaba, MODEL);
    const startedAt = Date.now();
    let doneAt = 0;
    try {
      // Guard: no client event before session.created, and no audio before
      // the server has accepted the session configuration.
      await waitForCondition(
        () =>
          session.isClosed() ||
          session.received.some(
            (e) => e.type === "session.created" || e.type === "error"
          ),
        15_000
      );
      if (!session.received.some((e) => e.type === "session.created")) {
        await writeEvidence("ac-4jyrtz-billed-stopped.json", {
          timestamp: new Date().toISOString(),
          timeline: session.timeline,
        });
        throw new Error(
          "STOP RULE: no session.created (client events sent: 0, audio sent: 0 bytes)"
        );
      }
      session.send(update);
      await waitForCondition(
        () =>
          session.isClosed() ||
          session.received.some(
            (e) => e.type === "session.updated" || e.type === "error"
          ),
        15_000
      );
      if (
        !session.received.some((e) => e.type === "session.updated") ||
        session.received.some((e) => e.type === "error")
      ) {
        await writeEvidence("ac-4jyrtz-billed-stopped.json", {
          timestamp: new Date().toISOString(),
          timeline: session.timeline,
        });
        throw new Error(
          "STOP RULE: session.update was not accepted (audio sent: 0 bytes)"
        );
      }

      for (let offset = 0; offset < pcm.length; offset += AUDIO_CHUNK_BYTES) {
        if (session.isClosed() || session.errors.length > 0) break;
        session.sendAudio(
          pcm.subarray(offset, Math.min(offset + AUDIO_CHUNK_BYTES, pcm.length))
        );
        await sleep(AUDIO_CHUNK_INTERVAL_MS);
      }
      if (!session.isClosed() && session.errors.length === 0) {
        session.send({ type: "input_audio_buffer.commit" });
        session.send({ type: "response.create" });
        await waitForCondition(
          () =>
            session.isClosed() ||
            session.received.some(
              (e) => e.type === "response.done" || e.type === "error"
            ),
          60_000
        );
        doneAt = Date.now();
        // Collect any trailing events before closing.
        await sleep(500);
      }
    } finally {
      await session.stop();
    }

    const output = elideOutputAudio(session.timeline);
    const done = session.received.find((e) => e.type === "response.done");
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
      wallSeconds:
        doneAt > 0 ? Math.round((doneAt - startedAt) / 100) / 10 : null,
      timeline: output.timeline,
      scrubbed: ["response.audio.delta.delta"],
    };
    await writeEvidence("ac-4jyrtz-billed-session.json", {
      ...transcript,
      timeline: session.timeline,
    });
    await writeFixture(
      "alibaba-realtime-qwen-audio-3-0-realtime-plus.transcript.json",
      transcript
    );

    expect(JSON.stringify(transcript)).not.toContain(apiKey);
    expect(session.errors).toEqual([]);
    expect(output.events).toBeGreaterThan(0);
    expect(done?.response?.status).toBe("completed");
    expect(
      done?.response?.usage?.input_tokens_details?.audio_tokens
    ).toBeGreaterThan(0);
    expect(
      done?.response?.usage?.output_tokens_details?.audio_tokens
    ).toBeGreaterThan(0);
  }
);
