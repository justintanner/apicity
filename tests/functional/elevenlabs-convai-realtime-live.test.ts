import { expect, it } from "vitest";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  createElevenLabs,
  ElevenLabsError,
  type ElevenLabsCreateRealtimeClientSecretRequest,
  type ElevenLabsRealtimeClientEvent,
  type ElevenLabsRealtimeConnection,
  type ElevenLabsRealtimeServerEvent,
} from "@apicity/elevenlabs";
import { connectElevenLabsRealtime } from "../../packages/provider/elevenlabs/src/realtime";

// Opt-in: ELEVENLABS_RUN_CONVAI_REALTIME_LIVE=1 runs the free auth-error probe
// (invalid client secret, no audio), and
// ELEVENLABS_RUN_CONVAI_REALTIME_LIVE_BILLED=1 also runs the one minimal billed
// Eleven Realtime v1 Max session. Run through `op run --env-file=.env --` so
// ELEVENLABS_API_KEY resolves; neither the API key nor the ephemeral client
// secret ever goes into a transcript, an evidence file, or a log line.
const LIVE_ENABLED = process.env.ELEVENLABS_RUN_CONVAI_REALTIME_LIVE === "1";
const BILLED_ENABLED =
  process.env.ELEVENLABS_RUN_CONVAI_REALTIME_LIVE_BILLED === "1";
const WRITE_FIXTURES = process.env.ELEVENLABS_WRITE_FIXTURES === "1";
const EVIDENCE_DIR = process.env.ELEVENLABS_CONVAI_REALTIME_LIVE_EVIDENCE_DIR;

const SOURCE_URL = "wss://api.elevenlabs.io/v1/convai/realtime";
const MODEL = "eleven_realtime_v1_max" as const;
const AUDIO_FIXTURE_REL = "tests/fixtures/dialog-16k-mono.wav";
const INPUT_SAMPLE_RATE = 16_000;
const OUTPUT_SAMPLE_RATE = 24_000;
// 100 ms of 24 kHz mono 16-bit PCM.
const AUDIO_CHUNK_BYTES = 4800;
// Bursty pacing streams ahead of wall time using the audio clock.
const AUDIO_CHUNK_INTERVAL_MS = 20;
// Stream the first 1.8 s of speech ("Hello. Welcome...") plus 0.6 s silence.
const SPEECH_SECONDS = 1.8;
const TRAILING_SILENCE_SECONDS = 0.6;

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

function scrubSecrets(value: unknown, secrets: string[]): unknown {
  if (typeof value === "string") {
    let out = value;
    for (const secret of secrets) {
      if (secret && out.includes(secret)) {
        out = out.split(secret).join("<redacted>");
      }
    }
    out = out.replace(/\bek_[A-Za-z0-9_-]{8,}\b/g, "ek_redacted_client_secret");
    return out;
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubSecrets(item, secrets));
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = scrubSecrets(item, secrets);
    }
    return out;
  }
  return value;
}

async function writeEvidence(
  name: string,
  data: unknown,
  secrets: string[]
): Promise<void> {
  if (!EVIDENCE_DIR) return;
  await writeFile(
    path.join(EVIDENCE_DIR, name),
    JSON.stringify(scrubSecrets(data, secrets), null, 2) + "\n",
    "utf8"
  );
}

async function writeFixture(
  name: string,
  data: unknown,
  secrets: string[]
): Promise<void> {
  if (!WRITE_FIXTURES) return;
  await writeFile(
    new URL(`../fixtures/${name}`, import.meta.url),
    JSON.stringify(scrubSecrets(data, secrets), null, 2) + "\n",
    "utf8"
  );
}

// Extract the raw PCM data chunk from a canonical 16-bit WAV file.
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

// Linear 3:2 upsample from 16 kHz mono PCM16 to 24 kHz mono PCM16.
function upsample16kTo24kPcm16(pcm16k: Buffer): Buffer {
  const inSamples = Math.floor(pcm16k.length / 2);
  const outSamples = Math.floor(
    (inSamples * OUTPUT_SAMPLE_RATE) / INPUT_SAMPLE_RATE
  );
  const out = Buffer.alloc(outSamples * 2);
  for (let i = 0; i < outSamples; i++) {
    const pos = (i * INPUT_SAMPLE_RATE) / OUTPUT_SAMPLE_RATE;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = pcm16k.readInt16LE(Math.min(idx, inSamples - 1) * 2);
    const s1 = pcm16k.readInt16LE(Math.min(idx + 1, inSamples - 1) * 2);
    const sample = Math.max(
      -32768,
      Math.min(32767, Math.round(s0 + (s1 - s0) * frac))
    );
    out.writeInt16LE(sample, i * 2);
  }
  return out;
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

function isAudioDeltaEvent(event: ElevenLabsRealtimeServerEvent): boolean {
  return (
    (event.type === "response.output_audio.delta" ||
      event.type === "response.audio.delta") &&
    typeof event.delta === "string"
  );
}

interface RealtimeLiveSession {
  timeline: TimelineEntry[];
  events: ElevenLabsRealtimeServerEvent[];
  errors: Error[];
  audioDeltaChunks: number;
  audioDeltaBytes: number;
  isClosed: () => boolean;
  send: (event: ElevenLabsRealtimeClientEvent) => void;
  sendAudio: (chunk: Uint8Array) => void;
  stop: () => Promise<void>;
}

async function openRealtimeSession(
  clientSecret: string
): Promise<RealtimeLiveSession> {
  const timeline: TimelineEntry[] = [];
  const events: ElevenLabsRealtimeServerEvent[] = [];
  const errors: Error[] = [];
  let audioDeltaChunks = 0;
  let audioDeltaBytes = 0;
  let closed = false;
  let clientClosed = false;

  const connection: ElevenLabsRealtimeConnection =
    await connectElevenLabsRealtime({
      clientSecret,
      onEvent: (event) => {
        events.push(event);
        if (isAudioDeltaEvent(event)) {
          const decodedBytes = Buffer.from(event.delta ?? "", "base64").length;
          audioDeltaChunks += 1;
          audioDeltaBytes += decodedBytes;
          const last = timeline[timeline.length - 1];
          if (
            last &&
            "receiveAudio" in last &&
            last.receiveAudio.type === event.type &&
            last.receiveAudio.response_id === event.response_id &&
            last.receiveAudio.item_id === event.item_id
          ) {
            last.receiveAudio.chunks += 1;
            last.receiveAudio.bytes += decodedBytes;
          } else {
            timeline.push({
              receiveAudio: {
                type: event.type,
                chunks: 1,
                bytes: decodedBytes,
                ...(event.response_id === undefined
                  ? {}
                  : { response_id: event.response_id }),
                ...(event.item_id === undefined
                  ? {}
                  : { item_id: event.item_id }),
                ...(typeof event.output_index === "number"
                  ? { output_index: event.output_index }
                  : {}),
                ...(event.content_index === undefined
                  ? {}
                  : { content_index: event.content_index }),
              },
            });
          }
        } else {
          timeline.push({ receive: event });
        }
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

  return {
    timeline,
    events,
    errors,
    get audioDeltaChunks() {
      return audioDeltaChunks;
    },
    get audioDeltaBytes() {
      return audioDeltaBytes;
    },
    isClosed: () => closed,
    send(event) {
      timeline.push({ send: event });
      connection.send(event);
    },
    sendAudio(chunk) {
      const last = timeline[timeline.length - 1];
      if (last && "sendAudio" in last) {
        last.sendAudio.chunks += 1;
        last.sendAudio.bytes += chunk.length;
      } else {
        timeline.push({
          sendAudio: {
            chunks: 1,
            bytes: chunk.length,
            sample_rate: OUTPUT_SAMPLE_RATE,
          },
        });
      }
      connection.sendAudio(chunk);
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

async function readUsageStats(apiKey: string) {
  const now = Date.now();
  const hourStart = Math.floor(now / 3_600_000) * 3_600_000;
  const startUnix = hourStart - 2 * 3_600_000;
  const endUnix = now + 60_000;
  const query = async (extra: string) => {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/usage/character-stats?start_unix=${startUnix}&end_unix=${endUnix}&aggregation_interval=hour&${extra}`,
      { headers: { "xi-api-key": apiKey } }
    );
    const text = await res.text();
    let body: unknown = text;
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      // keep raw text
    }
    return { status: res.status, body };
  };
  const [product, model, minutes] = await Promise.all([
    query("breakdown_type=product_type"),
    query("breakdown_type=model"),
    query("breakdown_type=product_type&metric=minutes_used"),
  ]);
  return { startUnix, endUnix, product, model, minutes };
}

function requireKey(): string {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    throw new Error("ELEVENLABS_API_KEY is required for the live test");
  }
  return apiKey;
}

it.runIf(LIVE_ENABLED)(
  "captures the free realtime auth-error probe (invalid client secret -> close 4001)",
  { timeout: 60_000 },
  async () => {
    const apiKey = requireKey();
    const session = await openRealtimeSession("ek_invalid_apicity_probe");
    await waitForCondition(() => session.isClosed(), 10_000);
    await session.stop();

    const fixture = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: null,
      audio: null,
      timeline: session.timeline,
      scrubbed: ["clientSecret"],
    };

    await writeEvidence(
      "ac-g1k43r-step3b-ws-auth-error.json",
      {
        timestamp: new Date().toISOString(),
        errors: session.errors.map((e) => ({
          message: e.message,
          status: e instanceof ElevenLabsError ? e.status : undefined,
          body: e instanceof ElevenLabsError ? e.body : undefined,
        })),
        fixture,
      },
      [apiKey]
    );

    expect(session.events).toEqual([]);
    expect(session.errors).toHaveLength(1);
    expect(session.errors[0]).toBeInstanceOf(ElevenLabsError);
    expect((session.errors[0] as ElevenLabsError).status).toBe(401);

    await writeFixture(
      "elevenlabs-convai-realtime-auth-error.transcript.json",
      fixture,
      [apiKey]
    );
  }
);

it.runIf(LIVE_ENABLED && BILLED_ENABLED)(
  "captures one minimal billed eleven_realtime_v1_max session",
  { timeout: 120_000 },
  async () => {
    const apiKey = requireKey();
    const elevenlabs = createElevenLabs({ apiKey });
    const quotaBefore = await readQuota(elevenlabs);

    const requestBody: ElevenLabsCreateRealtimeClientSecretRequest = {
      session: {
        type: "realtime",
        model: MODEL,
        instructions: "Reply with one short word only.",
        output_modalities: ["audio"],
        audio: {
          input: {
            format: { type: "audio/pcm", rate: OUTPUT_SAMPLE_RATE },
            pacing: "bursty",
            turn_detection: null,
          },
          output: {
            format: { type: "audio/pcm" },
            voice: "brian",
          },
        },
        max_duration_seconds: 60,
      },
      expires_after: {
        anchor: "created_at",
        seconds: 60,
      },
    };

    const minted =
      await elevenlabs.post.v1.convai.realtime.clientSecrets(requestBody);
    const secrets = [apiKey, minted.value];

    const wav = await readFile(
      new URL("../fixtures/dialog-16k-mono.wav", import.meta.url)
    );
    const pcm16k = wavPcm(wav).subarray(
      0,
      Math.floor(SPEECH_SECONDS * INPUT_SAMPLE_RATE) * 2
    );
    const speech24k = upsample16kTo24kPcm16(pcm16k);
    const silence24k = Buffer.alloc(
      Math.floor(TRAILING_SILENCE_SECONDS * OUTPUT_SAMPLE_RATE) * 2
    );
    const pcm24k = Buffer.concat([speech24k, silence24k]);

    const connectedAt = Date.now();
    const session = await openRealtimeSession(minted.value);
    let closedAt = connectedAt;
    try {
      // STOP RULE: wait for session.created before sending any audio.
      // If auth fails with close 4001 before session.created, abort at $0 cost.
      const ready = await waitForCondition(
        () =>
          session.isClosed() ||
          session.events.some((e) => e.type === "session.created"),
        10_000
      );
      if (!ready || !session.events.some((e) => e.type === "session.created")) {
        throw new Error(
          `No session.created before audio: ${JSON.stringify(
            scrubSecrets(session.timeline, secrets)
          )}`
        );
      }

      for (
        let offset = 0;
        offset < pcm24k.length;
        offset += AUDIO_CHUNK_BYTES
      ) {
        if (session.isClosed()) break;
        session.sendAudio(
          pcm24k.subarray(
            offset,
            Math.min(offset + AUDIO_CHUNK_BYTES, pcm24k.length)
          )
        );
        await sleep(AUDIO_CHUNK_INTERVAL_MS);
      }

      if (!session.isClosed()) {
        session.send({ type: "input_audio_buffer.commit" });
        session.send({ type: "response.create" });
      }

      let lastReplyEventAt = 0;
      await waitForCondition(() => {
        if (session.isClosed()) return true;
        if (
          session.events.some(
            (e) => e.type === "response.done" || e.type === "error"
          )
        ) {
          return true;
        }
        const hasAudioAndTranscript =
          session.audioDeltaBytes > 0 &&
          session.events.some(
            (e) => e.type === "response.output_audio_transcript.delta"
          );
        if (hasAudioAndTranscript) {
          if (lastReplyEventAt === 0) lastReplyEventAt = Date.now();
          if (Date.now() - lastReplyEventAt >= 2_500) return true;
        }
        return false;
      }, 20_000);
      await sleep(500);
    } finally {
      await session.stop();
      closedAt = Date.now();
    }

    await sleep(5_000);
    const [quotaAfter, usageStats] = await Promise.all([
      readQuota(elevenlabs),
      readUsageStats(apiKey),
    ]);

    const transcript = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: MODEL,
      sessionRequest: requestBody.session,
      audio: {
        fixture: AUDIO_FIXTURE_REL,
        input_format: "audio/pcm;rate=24000",
        bytes: pcm24k.length,
        chunkBytes: AUDIO_CHUNK_BYTES,
      },
      timeline: session.timeline,
      scrubbed: ["clientSecret"],
    };

    await writeEvidence(
      "ac-g1k43r-step4-billed-session.json",
      {
        timestamp: new Date().toISOString(),
        connectedDurationMs: closedAt - connectedAt,
        quotaBefore,
        quotaAfter,
        creditsCharged:
          quotaAfter.character_count - quotaBefore.character_count,
        audioDeltaChunks: session.audioDeltaChunks,
        audioDeltaBytes: session.audioDeltaBytes,
        errors: session.errors.map((e) => e.message),
        mintedSession: minted.session,
        transcript,
      },
      secrets
    );
    await writeEvidence(
      "ac-g1k43r-step5-usage-receipt.json",
      usageStats,
      secrets
    );

    expect(session.errors).toEqual([]);
    expect(session.events.some((e) => e.type === "session.created")).toBe(true);
    expect(
      session.events.some(
        (e) =>
          e.type === "conversation.item.input_audio_transcription.completed"
      )
    ).toBe(true);
    expect(
      session.events.some(
        (e) => e.type === "response.output_audio_transcript.delta"
      )
    ).toBe(true);
    expect(session.audioDeltaBytes).toBeGreaterThan(0);

    await writeFixture(
      "elevenlabs-convai-realtime-v1-max.transcript.json",
      transcript,
      secrets
    );
  }
);
