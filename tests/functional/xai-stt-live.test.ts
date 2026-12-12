import { expect, it } from "vitest";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createXai, XaiError } from "@apicity/xai";
import type {
  XaiSttStreamingClientEvent,
  XaiSttStreamingConnection,
  XaiSttStreamingParams,
  XaiSttStreamingServerEvent,
} from "@apicity/xai";

// Opt-in: XAI_RUN_STT_LIVE=1 runs the free probes (no audio is sent), and
// XAI_RUN_STT_LIVE_BILLED=1 also runs the one minimal billed streaming STT
// capture. Run through `op run --env-file=.env --` so XAI_API_KEY (and
// XAI_MANAGEMENT_API_KEY for the optional balance read) resolve from 1Password.
const LIVE_ENABLED = process.env.XAI_RUN_STT_LIVE === "1";
const BILLED_ENABLED = process.env.XAI_RUN_STT_LIVE_BILLED === "1";
const WRITE_FIXTURES = process.env.XAI_WRITE_FIXTURES === "1";
const EVIDENCE_DIR = process.env.XAI_STT_LIVE_EVIDENCE_DIR;

const SOURCE_URL = "wss://api.x.ai/v1/stt";
const MODEL = "grok-voice-transcribe-2.0";
const BOGUS_MODEL = "grok-voice-transcribe-2.0-bogus";
const AUDIO_FIXTURE_REL = "tests/fixtures/dialog-16k-mono.wav";
// 100 ms of 16 kHz mono 16-bit PCM = 3,200 bytes.
const AUDIO_CHUNK_BYTES = 3200;
const AUDIO_CHUNK_INTERVAL_MS = 100;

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

// Extract raw PCM samples from a canonical 16-bit WAV file (its `data` chunk).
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

interface ProbeOutcome {
  params: Record<string, unknown>;
  handshakeRejected: boolean;
  status?: number;
  message?: string;
  body?: unknown;
  events: XaiSttStreamingServerEvent[];
  errors: string[];
  closedByServer: boolean;
}

async function runFreeSocketProbe(
  provider: ReturnType<typeof createXai>,
  params: XaiSttStreamingParams,
  waitMs = 5_000
): Promise<ProbeOutcome> {
  const events: XaiSttStreamingServerEvent[] = [];
  const errors: string[] = [];
  let closed = false;
  let clientClosed = false;
  let conn: XaiSttStreamingConnection | undefined;

  try {
    conn = await provider.ws.v1.stt({
      params,
      onEvent: (event) => events.push(event),
      onError: (err) => errors.push(err.message),
      onClose: () => {
        closed = true;
      },
    });
    await waitForCondition(
      () =>
        closed ||
        events.some(
          (e) => e.type === "transcript.created" || e.type === "error"
        ),
      waitMs
    );
  } catch (err) {
    if (err instanceof XaiError) {
      return {
        params: params as Record<string, unknown>,
        handshakeRejected: true,
        status: err.status,
        message: err.message,
        body: err.body,
        events,
        errors,
        closedByServer: false,
      };
    }
    throw err;
  } finally {
    if (conn && !closed) {
      clientClosed = true;
      conn.close();
    }
    await conn?.closed;
  }

  return {
    params: params as Record<string, unknown>,
    handshakeRejected: false,
    events,
    errors,
    closedByServer: closed && !clientClosed,
  };
}

async function readPrepaidBalance(
  provider: ReturnType<typeof createXai>,
  teamId: string | undefined
): Promise<Record<string, unknown>> {
  if (!teamId || !process.env.XAI_MANAGEMENT_API_KEY) {
    return { available: false, reason: "no team_id or management key" };
  }
  try {
    const balance =
      await provider.get.managementApi.v1.billing.teams.prepaid.balance(teamId);
    return {
      available: true,
      totalVal: balance.total?.val ?? null,
    };
  } catch (err) {
    return {
      available: false,
      status: err instanceof XaiError ? err.status : undefined,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

it.runIf(LIVE_ENABLED)(
  "verifies free xAI probes: API key/models/balance, bogus model, param checks, and handshake readiness",
  { timeout: 60_000 },
  async () => {
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) {
      throw new Error("XAI_API_KEY is required for the live test");
    }
    const provider = createXai({
      apiKey,
      managementApiKey: process.env.XAI_MANAGEMENT_API_KEY,
    });

    // Step 1: free key/models/balance check
    const keyInfo = await provider.get.v1.apiKey();
    expect(keyInfo.api_key_blocked).toBe(false);
    expect(keyInfo.api_key_disabled).toBe(false);
    const models = await provider.get.v1.models();
    const modelList = "data" in models ? models.data : [models];
    expect(modelList.length).toBeGreaterThan(0);
    const balance = await readPrepaidBalance(provider, keyInfo.team_id);

    await writeEvidence("ac-qfpb1w-step1-precall.json", {
      timestamp: new Date().toISOString(),
      keyActive: !keyInfo.api_key_blocked && !keyInfo.api_key_disabled,
      modelCount: modelList.length,
      hasTranscribe2: modelList.some((m) => m.id === MODEL),
      balance,
    });

    // Step 2: free probe P1 — bogus model, no audio sent
    const bogusOutcome = await runFreeSocketProbe(provider, {
      model: BOGUS_MODEL,
      encoding: "pcm",
      sample_rate: 16000,
    });
    await writeEvidence("ac-qfpb1w-step2-bogus-model.json", {
      timestamp: new Date().toISOString(),
      ...bogusOutcome,
    });

    // Step 3: free probe P2 — invalid query parameter checks (no audio sent)
    const invalidEncoding = await runFreeSocketProbe(provider, {
      model: MODEL,
      encoding: "bogus" as unknown as "pcm",
      sample_rate: 16000,
    });
    const formatWithoutLang = await runFreeSocketProbe(provider, {
      model: MODEL,
      encoding: "pcm",
      sample_rate: 16000,
      format: true,
    });
    const multichannelNoChannels = await runFreeSocketProbe(provider, {
      model: MODEL,
      encoding: "pcm",
      sample_rate: 16000,
      multichannel: true,
    });
    const multichannelOpus = await runFreeSocketProbe(provider, {
      model: MODEL,
      encoding: "opus",
      multichannel: true,
      channels: 2,
    });
    await writeEvidence("ac-qfpb1w-step3-param-probes.json", {
      timestamp: new Date().toISOString(),
      invalidEncoding,
      formatWithoutLang,
      multichannelNoChannels,
      multichannelOpus,
    });

    // Step 4: free probe P3 — valid model handshake, wait for transcript.created, close without audio
    const readyOutcome = await runFreeSocketProbe(provider, {
      model: MODEL,
      encoding: "pcm",
      sample_rate: 16000,
      interim_results: true,
      language: "en",
    });
    await writeEvidence("ac-qfpb1w-step4-ready-handshake.json", {
      timestamp: new Date().toISOString(),
      ...readyOutcome,
    });

    expect(readyOutcome.handshakeRejected).toBe(false);
    expect(readyOutcome.events[0]?.type).toBe("transcript.created");

    // Persist the not-found / invalid-model fixture for replay tests.
    const notFoundFixture = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: BOGUS_MODEL,
      params: {
        model: BOGUS_MODEL,
        encoding: "pcm",
        sample_rate: 16000,
      },
      audio: null,
      handshake: bogusOutcome.handshakeRejected
        ? {
            status: bogusOutcome.status ?? 400,
            body: bogusOutcome.body ?? null,
          }
        : null,
      client: [] as XaiSttStreamingClientEvent[],
      server: bogusOutcome.events,
      scrubbed: [] as string[],
    };
    await writeFixture("xai-stt-not-found.transcript.json", notFoundFixture);
  }
);

it.runIf(LIVE_ENABLED && BILLED_ENABLED)(
  "captures one minimal billed streaming STT session for grok-voice-transcribe-2.0",
  { timeout: 60_000 },
  async () => {
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) {
      throw new Error("XAI_API_KEY is required for the live test");
    }
    const provider = createXai({
      apiKey,
      managementApiKey: process.env.XAI_MANAGEMENT_API_KEY,
    });

    const keyInfo = await provider.get.v1.apiKey();
    const balanceBefore = await readPrepaidBalance(provider, keyInfo.team_id);

    const wav = await readFile(
      new URL("../fixtures/dialog-16k-mono.wav", import.meta.url)
    );
    const pcm = wavPcm(wav);

    const params: XaiSttStreamingParams = {
      model: MODEL,
      encoding: "pcm",
      sample_rate: 16000,
      interim_results: true,
      language: "en",
    };

    const serverEvents: XaiSttStreamingServerEvent[] = [];
    const errors: string[] = [];
    let closed = false;
    let conn: XaiSttStreamingConnection | undefined;
    let framesSent = 0;
    let bytesSent = 0;
    const clientEvents: Array<
      XaiSttStreamingClientEvent | { binary: { frames: number; bytes: number } }
    > = [];

    try {
      conn = await provider.ws.v1.stt({
        params,
        onEvent: (event) => serverEvents.push(event),
        onError: (err) => errors.push(err.message),
        onClose: () => {
          closed = true;
        },
      });

      // STOP RULE: wait for transcript.created before sending any audio.
      const ready = await waitForCondition(
        () =>
          closed ||
          serverEvents.some(
            (e) => e.type === "transcript.created" || e.type === "error"
          ),
        15_000
      );
      if (
        !ready ||
        !serverEvents.some((e) => e.type === "transcript.created") ||
        serverEvents.some((e) => e.type === "error")
      ) {
        throw new Error(
          `Server did not emit transcript.created before audio: ${JSON.stringify({ closed, errors, serverEvents })}`
        );
      }

      // Stream raw 16 kHz mono PCM16 in 100 ms chunks.
      for (let offset = 0; offset < pcm.length; offset += AUDIO_CHUNK_BYTES) {
        if (closed) break;
        const chunk = pcm.subarray(
          offset,
          Math.min(offset + AUDIO_CHUNK_BYTES, pcm.length)
        );
        conn.sendAudio(chunk);
        framesSent++;
        bytesSent += chunk.length;
        await sleep(AUDIO_CHUNK_INTERVAL_MS);
      }
      clientEvents.push({ binary: { frames: framesSent, bytes: bytesSent } });

      if (!closed) {
        const doneEvent: XaiSttStreamingClientEvent = { type: "audio.done" };
        clientEvents.push(doneEvent);
        conn.send(doneEvent);
      }

      await waitForCondition(
        () =>
          closed ||
          serverEvents.some(
            (e) => e.type === "transcript.done" || e.type === "error"
          ),
        20_000
      );
      await waitForCondition(() => closed, 5_000);
    } finally {
      conn?.close();
      await conn?.closed;
    }

    const balanceAfter = await readPrepaidBalance(provider, keyInfo.team_id);
    const doneEvent = serverEvents.find((e) => e.type === "transcript.done");

    const transcript = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: MODEL,
      params,
      audio: {
        fixture: AUDIO_FIXTURE_REL,
        encoding: "pcm",
        sample_rate: 16000,
        bytes: bytesSent,
        chunkBytes: AUDIO_CHUNK_BYTES,
      },
      client: clientEvents,
      server: serverEvents,
      scrubbed: [] as string[],
    };

    await writeEvidence("ac-qfpb1w-step5-billed-session.json", {
      timestamp: new Date().toISOString(),
      balanceBefore,
      balanceAfter,
      errors,
      transcript,
    });

    expect(errors).toEqual([]);
    expect(doneEvent).toBeDefined();
    expect(typeof doneEvent?.duration).toBe("number");
    expect(doneEvent?.duration ?? 0).toBeGreaterThan(0);
    expect(
      serverEvents.some(
        (e) =>
          (e.type === "transcript.partial" || e.type === "transcript.done") &&
          typeof e.text === "string" &&
          e.text.trim().length > 0
      )
    ).toBe(true);

    await writeFixture(
      "xai-stt-grok-voice-transcribe-2-0.transcript.json",
      transcript
    );
  }
);
