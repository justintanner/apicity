/**
 * `apicity frontier` follows the discovery output rule: a table at a
 * terminal, the success envelope when piped or `--json`, and the data alone
 * for `--quiet`.
 */
import { describe, expect, it } from "vitest";
import type { CliWriter } from "../../packages/cli/src/envelope";
import { runMain } from "../../packages/cli/src/main";

interface Capture {
  writer: CliWriter;
  out: string[];
  err: string[];
}

function capture(): Capture {
  const out: string[] = [];
  const err: string[] = [];
  return {
    writer: { out: (text) => out.push(text), err: (text) => err.push(text) },
    out,
    err,
  };
}

const QUIET_ENV = { KIE_API_KEY: "present" };

describe("apicity frontier", () => {
  it("prints all thirteen types as a table at a terminal", async () => {
    const { writer, out, err } = capture();
    await expect(
      runMain(["frontier"], writer, { stdoutIsTTY: true, env: QUIET_ENV })
    ).resolves.toBe(0);
    expect(err).toEqual([]);
    const table = out.join("\n");
    const lines = table.split("\n");
    expect(lines[0]).toMatch(
      /^type\s+name\s+leaderboard\s+captured\s+models\s+metric$/
    );
    expect(lines.slice(1).map((line) => line.split(/\s+/)[0])).toEqual([
      "t2i",
      "i2i",
      "t2v",
      "i2v",
      "v2v",
      "r2v",
      "stt",
      "stt-streaming",
      "tts",
      "tts-clone",
      "s2s",
      "music-vocal",
      "music-instrumental",
    ]);
    expect(table).toContain("image-to-video");
    expect(table).toMatch(
      /^t2i\s+text-to-image\s+AA-Image-T2I v2\.1\s+2026-12-30\s+10\/10\s+elo$/m
    );
    expect(table).toMatch(
      /^i2i\s+image-to-image\s+AA-Image-Editing v2\.1\s+2026-12-31\s+10\/10\s+elo$/m
    );
    expect(table).toMatch(/^i2v\s.*\s2026-12-24\s+9\/10\s+elo$/m);
    // t2v: Agnes Video 3.0 Preview mapped to @apicity/agnes, PixVerse V7 to
    // kie, Kling 4.5 Preview to fal, kie and machgen; Utopai X open.
    expect(table).toMatch(/^t2v\s.*\s2026-12-30\s+9\/10\s+elo$/m);
    // v2v: FLUX 3.1 (Quality) mapped to fal reference-to-video, whose
    // video_urls edit a clip (ac-um9d4b); Bach 1.0 Pro open.
    expect(table).toMatch(/^v2v\s.*\s9\/10\s+elo$/m);
    expect(table).toContain("10/10");
    expect(table).toMatch(/derived\s+2026-12-30\s+10\/10\s+elo$/m);
    // All thirteen boards now have committed top-10 snapshots.
    for (const line of lines.slice(1)) {
      expect(line).not.toContain("0/0");
    }
    for (const line of lines.slice(1, 7)) {
      expect(line).toMatch(/\selo$/);
    }
    expect(table).toMatch(
      /^stt\s+speech-to-text\s+AA-WER v2\.2\s+2026-12-31\s+4\/10\s+wer \(%\)$/m
    );
    expect(table).toMatch(
      /^stt-streaming\s+speech-to-text-streaming\s+AA-WER Streaming\s+2026-12-23\s+6\/10\s+wer \(%\)$/m
    );
    expect(table).toMatch(
      /^tts\s+text-to-speech\s+AA-Speech-Arena Provider Voice\s+2026-12-31\s+5\/10\s+elo$/m
    );
    expect(table).toMatch(
      /^tts-clone\s+text-to-speech-controlled-voice\s+AA-Speech-Arena Controlled Voice\s+2026-12-29\s+5\/10\s+elo$/m
    );
    expect(table).toMatch(
      /^s2s\s+speech-to-speech\s+AA-Speech-to-Speech Index v2\s+2026-12-31\s+4\/9\s+index$/m
    );
    expect(table).toMatch(
      /^music-vocal\s+music-generation-vocal\s+AA-Music-Vocal v1\.1\s+2026-12-28\s+9\/10\s+elo$/m
    );
    expect(table).toMatch(
      /^music-instrumental\s+music-generation-instrumental\s+AA-Music-Instrumental v1\.1\s+2026-12-28\s+10\/10\s+elo$/m
    );
    expect(table).not.toContain("present");
  });

  it("carries each type's metric in the type list's JSON", async () => {
    const { writer, out } = capture();
    await expect(
      runMain(["frontier", "--json"], writer, { stdoutIsTTY: true, env: {} })
    ).resolves.toBe(0);
    const envelope = JSON.parse(out.join("\n")) as {
      data: Array<{
        type: string;
        models: string;
        metric: { key: string; label: string; higherIsBetter: boolean };
      }>;
    };
    expect(envelope.data).toHaveLength(13);
    expect(envelope.data.find((row) => row.type === "i2v")).toMatchObject({
      metric: { key: "elo", label: "Elo", higherIsBetter: true },
    });
    expect(envelope.data.find((row) => row.type === "stt")).toMatchObject({
      models: "4/10",
      metric: {
        key: "wer",
        label: "WER (%)",
        unit: "%",
        higherIsBetter: false,
      },
    });
    expect(
      envelope.data.find((row) => row.type === "stt-streaming")
    ).toMatchObject({
      models: "6/10",
      metric: {
        key: "wer",
        label: "WER (%)",
        unit: "%",
        higherIsBetter: false,
      },
    });
    expect(envelope.data.find((row) => row.type === "s2s")).toMatchObject({
      models: "4/9",
      metric: { key: "index", label: "Index", higherIsBetter: true },
    });
  });

  it("prints stt and its asr alias with WER (%) scores, JSON fields, and unmapped models", async () => {
    const canonical = capture();
    const alias = capture();
    await expect(
      runMain(["frontier", "stt"], canonical.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    await expect(
      runMain(["frontier", "asr"], alias.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(canonical.err).toEqual([]);
    expect(alias.err).toEqual([]);
    expect(alias.out).toEqual(canonical.out);

    const table = canonical.out.join("\n");
    expect(table.split("\n")[0]).toMatch(
      /^rank\s+model\s+wer \(%\)\s+provider\s+dotPath\s+modelId\s+price\s+configured$/
    );
    expect(table).not.toContain("no data yet");
    expect(table).toMatch(
      /^1\s+Qwen-Audio-4-ASR\s+1\.58%\s+alibaba\s+api\.v1\.services\.aigc\.multimodalGeneration\.generation\s+qwen-audio-4-asr\s+0\.00003 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^3\s+Fun-Realtime-ASR-preview\s+1\.67%\s+alibaba\s+apiWs\.v1\.inference \(websocket\)\s+fun-asr-realtime\s+0\.00009 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^4\s+Scribe v3\s+1\.87%\s+elevenlabs\s+v1\.speechToText\s+scribe_v3\s+0\.0000555556-0\.0000694444 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^4\s+Scribe v3\s+1\.87%\s+wavespeed\s+api\.v3\.elevenlabs\.scribeV3\s+-\s+0\.0001666667-0\.0002 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^8\s+MAI-Transcribe-2\s+1\.97%\s+fal\s+microsoft\.maiTranscribe2\.speechToText\s+-\s+0\.0000277778 USD\/s\s+no$/m
    );
    expect(table).not.toContain("Scribe v2");
    expect(table).not.toContain("Gemini Transcribe 1");
    expect(table).toContain(
      "not yet in apicity: Seed ASR 2.5, MAI-Transcribe-2.5, Xing Audio ASR, Mistral Voxtral Small Transcribe 3.1, Zoom Scribe V2.1 Pro, Mistral Voxtral Mini Transcribe 3.1"
    );

    const json = capture();
    await expect(
      runMain(["frontier", "asr", "--json"], json.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(json.err).toEqual([]);
    const envelope = JSON.parse(json.out.join("\n")) as {
      ok: boolean;
      data: Array<{
        rank: number;
        model: string;
        score: number;
        elo?: number;
        metric: string;
        provider: string;
        dotPath: string;
        modelId: string;
        price: { unit: string; min?: number; max?: number } | null;
      }>;
    };
    expect(envelope.ok).toBe(true);
    expect(envelope.data).toHaveLength(5);
    for (const row of envelope.data) {
      expect(row.metric).toBe("wer");
      expect(row).not.toHaveProperty("elo");
    }
    expect(envelope.data[0]).toMatchObject({
      rank: 1,
      model: "Qwen-Audio-4-ASR",
      score: 1.58,
      provider: "alibaba",
      dotPath: "api.v1.services.aigc.multimodalGeneration.generation",
      modelId: "qwen-audio-4-asr",
      price: expect.objectContaining({
        unit: "seconds",
        min: 0.00003,
        max: 0.00003,
      }),
    });
    expect(envelope.data[1]).toMatchObject({
      rank: 3,
      model: "Fun-Realtime-ASR-preview",
      score: 1.67,
      provider: "alibaba",
      dotPath: "apiWs.v1.inference",
      modelId: "fun-asr-realtime",
      transport: "websocket",
      price: expect.objectContaining({ unit: "seconds" }),
    });
    expect(envelope.data[2]).toMatchObject({
      rank: 4,
      model: "Scribe v3",
      score: 1.87,
      provider: "elevenlabs",
      dotPath: "v1.speechToText",
      modelId: "scribe_v3",
      price: expect.objectContaining({
        unit: "seconds",
        min: 0.0000555556,
        max: 0.0000694444,
      }),
    });
    expect(envelope.data[3]).toMatchObject({
      rank: 4,
      model: "Scribe v3",
      score: 1.87,
      provider: "wavespeed",
      dotPath: "api.v3.elevenlabs.scribeV3",
      modelId: "-",
      price: expect.objectContaining({
        unit: "seconds",
        min: 0.0001666667,
        max: 0.0002,
      }),
    });
    expect(envelope.data[4]).toMatchObject({
      rank: 8,
      model: "MAI-Transcribe-2",
      score: 1.97,
      provider: "fal",
      dotPath: "microsoft.maiTranscribe2.speechToText",
      modelId: "-",
      price: expect.objectContaining({
        unit: "seconds",
        min: 0.0000277778,
        max: 0.0000277778,
      }),
    });
  });

  it("prints the stt-streaming WER column, six WebSocket rows and four unmapped models", async () => {
    const tty = capture();
    const alias = capture();
    await expect(
      runMain(["frontier", "stt-streaming"], tty.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    await expect(
      runMain(["frontier", "streaming-stt"], alias.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(tty.err).toEqual([]);
    expect(alias.out).toEqual(tty.out);

    const text = tty.out.join("\n");
    expect(text.split("\n")[0]).toMatch(
      /^rank\s+model\s+wer \(%\)\s+provider\s+dotPath\s+modelId\s+price\s+configured$/
    );
    expect(text).not.toContain("no data yet");
    expect(text).toMatch(
      /^1\s+Qwen-Audio-4-ASR-Streaming-Preview\s+1\.87%\s+alibaba\s+apiWs\.v1\.inference \(websocket\)\s+qwen-audio-4-asr-streaming\s+0\.00005 USD\/s\s+no$/m
    );
    expect(text).toContain('GA model ID "qwen-audio-4-asr-streaming"');
    expect(text).not.toContain("qwen-audio-3.1-asr-flash-message");
    expect(text).toMatch(
      /^3\s+MAI-Transcribe-2-Streaming\s+2\.33%\s+fal\s+microsoft\.maiTranscribe2Streaming\.realtime \(websocket\)\s+-\s+0\.00015 USD\/s\s+no$/m
    );
    expect(text).toMatch(
      /^4\s+Gemini Transcribe Live 1\s+2\.43%\s+google\s+google\.cloud\.aiplatform\.v1\.llmBidiService\.bidiGenerateContent \(websocket\)\s+gemini-transcribe-live-1\s+-\s+no$/m
    );
    expect(text).toMatch(
      /^5\s+Grok Voice Transcribe 2\.0 \(Streaming\)\s+2\.54%\s+xai\s+v1\.stt \(websocket\)\s+grok-voice-transcribe-2\.0\s+0\.0000555556 USD\/s\s+no$/m
    );
    expect(text).toMatch(
      /^6\s+ElevenLabs Scribe v3 Live\s+2\.66%\s+elevenlabs\s+v1\.speechToText\.realtime \(websocket\)\s+scribe_v3_live\s+0\.0000611111 USD\/s\s+no$/m
    );
    expect(text).toMatch(
      /^7\s+Gemini 3\.5 Transcribe Live\s+2\.68%\s+google\s+google\.cloud\.aiplatform\.v1\.llmBidiService\.bidiGenerateContent \(websocket\)\s+gemini-3\.5-transcribe-live\s+-\s+no$/m
    );
    expect(text).toContain(
      "not yet in apicity: Zoom Scribe V2.1 Pro Live, Rumble-2 Realtime, Muse Voice Transcribe, Cartesia Ink Preview (external endpoints)"
    );
    expect(text).toContain(
      "MAI-Transcribe-2-Streaming: WebSocket-only: open the session with connectFalMaiTranscribe2StreamingRealtime from @apicity/fal/realtime"
    );
    expect(text).toContain(
      "Gemini Transcribe Live 1: WebSocket-only: open the session with connectGoogleBidiGenerateContent from @apicity/google/realtime"
    );
    expect(text).toContain(
      "Gemini 3.5 Transcribe Live: WebSocket-only: open the session with connectGoogleBidiGenerateContent from @apicity/google/realtime"
    );
    expect(text).toContain(
      "Grok Voice Transcribe 2.0 (Streaming): WebSocket-only: open the session with connectXaiStt from @apicity/xai/realtime"
    );
    expect(text).toContain(
      "ElevenLabs Scribe v3 Live: WebSocket-only: open the session with connectElevenLabsSpeechToTextRealtime from @apicity/elevenlabs/realtime"
    );

    const json = capture();
    await expect(
      runMain(["frontier", "stt-streaming", "--json"], json.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(
      (JSON.parse(json.out.join("\n")) as { data: unknown[] }).data
    ).toMatchObject([
      {
        metric: "wer",
        rank: 1,
        model: "Qwen-Audio-4-ASR-Streaming-Preview",
        score: 1.87,
        provider: "alibaba",
        dotPath: "apiWs.v1.inference",
        modelId: "qwen-audio-4-asr-streaming",
        transport: "websocket",
        price: {
          unit: "seconds",
          min: 0.00005,
          max: 0.00005,
          asOf: "2026-12-30",
          url: "https://www.alibabacloud.com/help/en/model-studio/model-pricing",
        },
      },
      {
        rank: 3,
        model: "MAI-Transcribe-2-Streaming",
        score: 2.33,
        metric: "wer",
        provider: "fal",
        dotPath: "microsoft.maiTranscribe2Streaming.realtime",
        modelId: "-",
        price: {
          unit: "seconds",
          min: 0.00015,
          max: 0.00015,
          asOf: "2026-12-24",
          url: "https://fal.ai/models/microsoft/mai-transcribe-2-streaming/realtime",
        },
        transport: "websocket",
      },
      {
        rank: 4,
        model: "Gemini Transcribe Live 1",
        score: 2.43,
        metric: "wer",
        provider: "google",
        dotPath:
          "google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent",
        modelId: "gemini-transcribe-live-1",
        price: null,
        transport: "websocket",
      },
      {
        rank: 5,
        model: "Grok Voice Transcribe 2.0 (Streaming)",
        score: 2.54,
        metric: "wer",
        provider: "xai",
        dotPath: "v1.stt",
        modelId: "grok-voice-transcribe-2.0",
        price: {
          unit: "seconds",
          min: 0.0000555556,
          max: 0.0000555556,
          asOf: "2026-12-11",
          url: "https://docs.x.ai/developers/pricing.md",
        },
        transport: "websocket",
      },
      {
        rank: 6,
        model: "ElevenLabs Scribe v3 Live",
        score: 2.66,
        metric: "wer",
        provider: "elevenlabs",
        dotPath: "v1.speechToText.realtime",
        modelId: "scribe_v3_live",
        price: {
          unit: "seconds",
          min: 0.0000611111,
          max: 0.0000611111,
          asOf: "2026-12-11",
          url: "https://elevenlabs.io/pricing/api",
        },
        transport: "websocket",
      },
      {
        rank: 7,
        model: "Gemini 3.5 Transcribe Live",
        score: 2.68,
        metric: "wer",
        provider: "google",
        dotPath:
          "google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent",
        modelId: "gemini-3.5-transcribe-live",
        price: null,
        transport: "websocket",
      },
    ]);
  });

  it("prints s2s and its realtime-voice alias with index scores, websocket transport, notes, and unmapped models", async () => {
    const canonical = capture();
    const alias = capture();
    await expect(
      runMain(["frontier", "s2s"], canonical.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    await expect(
      runMain(["frontier", "realtime-voice"], alias.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(canonical.err).toEqual([]);
    expect(alias.err).toEqual([]);
    expect(alias.out).toEqual(canonical.out);

    const table = canonical.out.join("\n");
    expect(table.split("\n")[0]).toMatch(
      /^rank\s+model\s+index\s+provider\s+dotPath\s+modelId\s+price\s+configured$/
    );
    expect(table).not.toContain("no data yet");
    expect(table).toMatch(
      /^4\s+Qwen Audio 4 Live \(alpha\)\s+88\.9\s+alibaba\s+apiWs\.v1\.live \(websocket\)\s+qwen-audio-4-live\s+0\.00065 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^5\s+GPT-Live-1\.2 \(Astra, high\)\s+88\.3\s+openai\s+v1\.live\.sessions \(websocket\)\s+gpt-live-1\.2\s+0\.0008333333 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^7\s+Grok Voice 3\.0\s+85\.5\s+xai\s+v1\.realtime\.clientSecrets \(websocket\)\s+grok-voice-3\.0\s+0\.0013333333 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^7\s+Grok Voice 3\.0\s+85\.5\s+fal\s+xai\.grokVoice\s+-\s+dynamic\s+no$/m
    );
    expect(table).toMatch(
      /^9\s+Eleven Realtime v1 Max\s+80\.2\s+elevenlabs\s+v1\.convai\.realtime\.clientSecrets \(websocket\)\s+eleven_realtime_v1_max\s+0\.0013333333 USD\/s\s+no$/m
    );
    expect(table).not.toContain("Qwen Audio 3.0 Realtime Plus");
    expect(table).not.toContain("GPT-Live-1 (Astra, medium)");
    expect(table).not.toContain("GPT-Live-1 (Sol, low)");
    expect(table).not.toContain("Gemini 3.8 Live");
    expect(table).toContain(
      "not yet in apicity: Gemini Live Duplex 1 (Medium), Phonic 1.1 (High), Gemini Live 1 (High), Muse Realtime Voice, Realtime1-Mini"
    );
    expect(table).not.toContain("connectAlibabaRealtime");
    expect(table).toContain("connectAlibabaLive");
    expect(table).toContain("connectXaiRealtime");
    expect(table).toContain("connectElevenLabsRealtime");
    expect(table).toContain("One-shot HTTP turn");

    const json = capture();
    await expect(
      runMain(["frontier", "realtime-voice", "--json"], json.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(json.err).toEqual([]);
    const envelope = JSON.parse(json.out.join("\n")) as {
      ok: boolean;
      data: Array<{
        rank: number;
        model: string;
        score: number;
        elo?: number;
        metric: string;
        provider: string;
        dotPath: string;
        modelId: string;
        transport?: string;
        note?: string;
        price: { unit: string; min?: number; max?: number } | null;
      }>;
    };
    expect(envelope.ok).toBe(true);
    expect(envelope.data).toHaveLength(5);
    for (const row of envelope.data) {
      expect(row.metric).toBe("index");
      expect(row).not.toHaveProperty("elo");
    }
    expect(envelope.data.map((row) => [row.rank, row.score])).toEqual([
      [4, 88.9],
      [5, 88.3],
      [7, 85.5],
      [7, 85.5],
      [9, 80.2],
    ]);
    expect(envelope.data[0]).toMatchObject({
      rank: 4,
      model: "Qwen Audio 4 Live (alpha)",
      score: 88.9,
      provider: "alibaba",
      dotPath: "apiWs.v1.live",
      modelId: "qwen-audio-4-live",
      transport: "websocket",
      price: { unit: "seconds", min: 0.00065, max: 0.00065 },
    });
    expect(envelope.data[0].note).toContain('session.model "alpha"');
    expect(envelope.data[1]).toMatchObject({
      rank: 5,
      model: "GPT-Live-1.2 (Astra, high)",
      score: 88.3,
      provider: "openai",
      dotPath: "v1.live.sessions",
      modelId: "gpt-live-1.2",
      transport: "websocket",
      price: { unit: "seconds", min: 0.0008333333, max: 0.0008333333 },
    });
    expect(envelope.data[1].note).toContain(
      "Astra Responses backend at high effort"
    );
    expect(envelope.data[2]).toMatchObject({
      rank: 7,
      model: "Grok Voice 3.0",
      provider: "xai",
      dotPath: "v1.realtime.clientSecrets",
      modelId: "grok-voice-3.0",
      transport: "websocket",
      price: {
        unit: "seconds",
        min: 0.0013333333,
        max: 0.0013333333,
      },
    });
    expect(envelope.data[2].note).toContain("connectXaiRealtime");
    expect(envelope.data[3]).toMatchObject({
      rank: 7,
      model: "Grok Voice 3.0",
      provider: "fal",
      dotPath: "xai.grokVoice",
      modelId: "-",
      price: { unit: "dynamic" },
    });
    expect(envelope.data[3]).not.toHaveProperty("transport");
    expect(envelope.data[3].note).toContain("One-shot HTTP turn");
    expect(envelope.data[4]).toMatchObject({
      rank: 9,
      model: "Eleven Realtime v1 Max",
      score: 80.2,
      provider: "elevenlabs",
      dotPath: "v1.convai.realtime.clientSecrets",
      modelId: "eleven_realtime_v1_max",
      transport: "websocket",
      price: { unit: "seconds", min: 0.0013333333, max: 0.0013333333 },
    });
    expect(envelope.data[4].note).toContain("connectElevenLabsRealtime");
  });

  it("keeps elo and adds score and metric to Elo board rows", async () => {
    const { writer, out } = capture();
    await expect(
      runMain(["frontier", "i2v", "--json"], writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    const envelope = JSON.parse(out.join("\n")) as {
      data: Array<{ score: number; elo?: number; metric: string }>;
    };
    expect(envelope.data.length).toBeGreaterThan(0);
    for (const row of envelope.data) {
      expect(row.metric).toBe("elo");
      expect(Number.isInteger(row.elo)).toBe(true);
      expect(row.score).toBe(row.elo);
    }

    const table = capture();
    await expect(
      runMain(["frontier", "i2v"], table.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    const text = table.out.join("\n");
    expect(text.split("\n")[0]).toMatch(/^rank\s+model\s+elo\s+provider/);
    expect(text).toMatch(
      /^1\s+Kling 4\.5 Preview\s+1246\s+machgen\s+api\.v0\.generate\s.*Kling-v4\.5-preview/m
    );
    expect(text).toMatch(
      /^1\s+Kling 4\.5 Preview\s+1246\s+fal\s+kling\.v4p5Preview\.imageToVideo\s/m
    );
    expect(text).toMatch(
      /^1\s+Kling 4\.5 Preview\s+1246\s+kie\s+api\.v1\.jobs\.createTask\s.*kling-4\.5-preview\/image-to-video/m
    );
    expect(text).toMatch(
      /^2\s+Dreamina Seedance 2\.6\s+1217\s+nunchux\s+v2\.bytedance\.contents\.generations\.tasks\s+dreamina-seedance-2-6-261215\s/m
    );
    expect(text).toMatch(
      /^3\s+PixVerse V7\s+1186\s+kie\s+api\.v1\.jobs\.createTask\s/m
    );
    expect(text).toContain("pixverse-v7/image-to-video");
    expect(text).toMatch(
      /^3\s+PixVerse V7\s+1186\s+fal\s+pixverse\.v7\.imageToVideo\s/m
    );
    expect(text).toMatch(
      /^4\s+Muse Video 2 \(720p\)\s+1185\s+fal\s+meta\.museVideo2\.imageToVideo\s/m
    );
    expect(text).toMatch(/^5\s+HappyWan\s+1184\s/m);
    expect(text).toMatch(/^6\s+Dreamina Seedance 2\.5\s+1158\s/m);
    expect(text).toMatch(/^7\s+MAGI-2\s+1156\s/m);
    expect(text).toMatch(
      /^7\s+MAGI-2\s+1156\s+kie\s+api\.v1\.jobs\.createTask\s+magi-2\/image-to-video\s+0\.088 USD\/s\s/m
    );
    expect(text).toMatch(
      /^8\s+Bach 1\.0 Pro\s+1150\s+bach\s+api\.vdr\.video\.v2\s+Bach-1\.0-Pro\s/m
    );
    expect(text).not.toMatch(/^\d+\s+Kling 4\.0\s/m);
    expect(text).toContain("not yet in apicity: Utopai X");
    expect(text).not.toContain("not yet in apicity: Bach 1.0 Pro");
    expect(text).not.toContain("Boreal-H3");
    expect(text).not.toContain("not yet in apicity: Muse Video 2");
    expect(text).not.toContain("not yet in apicity: PixVerse V7");
  });

  it("prints t2v rows and names the unmapped video models", async () => {
    const { writer, out, err } = capture();
    await expect(
      runMain(["frontier", "t2v"], writer, {
        stdoutIsTTY: true,
        env: QUIET_ENV,
      })
    ).resolves.toBe(0);
    expect(err).toEqual([]);
    const table = out.join("\n");
    expect(table).toContain("alibaba.wan3p0.textToVideo");
    expect(table).toContain("api.v3.alibaba.wan3p0Prime.textToVideo");
    expect(table).toContain("wan/3-0-video-prime");
    expect(table).toContain("MiniMax-H3");
    // SkyReels V4 left the t2v board on 2026-11-19; Hyperflow H3 entered.
    expect(table).not.toContain("api.v3.skyworkAi.skyreelsV4.textToVideo");
    expect(table).toContain("MiniMax-H3-Turbo (hyperflow)");
    // On 2026-12-14 HappyWan entered t2v at #2 (1197) through its two KIE
    // ids. On 2026-12-17 Muse Video 2 (720p) entered at #1, served by fal
    // meta.museVideo2.textToVideo, pushing MAGI-2 off the t2v top 10. On
    // 2026-12-23 Kling 4.5 Preview entered at #1 (1269), served by machgen
    // Kling-v4.5-preview and fal kling.v4p5Preview.textToVideo, shifting Muse Video 2 (720p) to #2 (1262) and
    // pushing FLUX 3 Max off. Gemini Omni Flash 1.2, HeyGen Video 1 and
    // MiniMax H3 Max stay off t2v.
    expect(table).toMatch(
      /^1\s+Kling 4\.5 Preview\s+1270\s+machgen\s+api\.v0\.generate\s.*Kling-v4\.5-preview/m
    );
    expect(table).toMatch(
      /^1\s+Kling 4\.5 Preview\s+1270\s+fal\s+kling\.v4p5Preview\.textToVideo\s/m
    );
    expect(table).toMatch(
      /^1\s+Kling 4\.5 Preview\s+1270\s+kie\s+api\.v1\.jobs\.createTask\s+kling-4\.5-preview\/text-to-video\s+0\.059-0\.221 USD\/s\s/m
    );
    expect(table).toContain("happywan/video");
    expect(table).toContain("happywan/video-prime");
    expect(table).toMatch(
      /^2\s+Muse Video 2 \(720p\)\s+1262\s+fal\s+meta\.museVideo2\.textToVideo\s/m
    );
    expect(table).toMatch(
      /^2\s+Muse Video 2 \(720p\)\s+1262\s+kie\s+api\.v1\.jobs\.createTask\s+muse\/video-2-0\s+0\.03 USD\/s\s/m
    );
    expect(table).not.toContain("sandAi.magi2.textToVideo");
    expect(table).not.toContain("blackforestlabs.flux3Max.textToVideo");
    expect(table).not.toContain("geminiOmniFlash.v1p2.textToVideo");
    expect(table).not.toContain("heygen.heygenVideo.textToVideo");
    expect(table).not.toContain("api.v3.heygen.video1p0.textToVideo");
    expect(table).not.toContain("minimax.h3Max.textToVideo");
    expect(table).not.toContain("minimax.h3MaxTurbo.textToVideo");
    // Agnes Video 3.0 Preview is served by @apicity/agnes v1.videos.
    expect(table).toContain("agnes-video-3.0-preview");
    expect(table).toMatch(
      /^3\s+Dreamina Seedance 2\.6\s+1236\s+fal\s+bytedance\.seedance2p6\.textToVideo\s/m
    );
    expect(table).not.toContain("Dreamina Seedance 2.5");
    expect(table).toMatch(
      /^4\s+PixVerse V7\s+1207\s+kie\s+api\.v1\.jobs\.createTask\s/m
    );
    expect(table).toContain("pixverse-v7/text-to-video");
    expect(table).toMatch(
      /^4\s+PixVerse V7\s+1207\s+fal\s+pixverse\.v7\.textToVideo\s/m
    );
    expect(table).toContain("not yet in apicity: Utopai X");
    expect(table).not.toContain("not yet in apicity: Muse Video 2");
    expect(table).not.toContain("not yet in apicity: PixVerse V7");
    expect(table).not.toContain("not yet in apicity: Agnes");
    expect(table).not.toContain("Pika H3 Flex");
  });

  it("prints the derived r2v rows with no gaps", async () => {
    const { writer, out } = capture();
    await expect(
      runMain(["frontier", "r2v", "--json"], writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    const envelope = JSON.parse(out.join("\n")) as {
      ok: boolean;
      data: Array<{ rank: number; model: string; provider: string }>;
    };
    expect(envelope.ok).toBe(true);
    expect([...new Set(envelope.data.map((row) => row.model))]).toHaveLength(
      10
    );
    // Kling 4.5 Preview leads r2v on its t2v Elo (1270) since fal mapped
    // kling/v4.5-preview/reference-to-video (ac-t11wnc) and kie added
    // kling-4.5-preview/reference-to-video (ac-fl3ig6).
    expect(envelope.data[0]).toMatchObject({
      rank: 1,
      model: "Kling 4.5 Preview",
      provider: "fal",
      dotPath: "kling.v4p5Preview.referenceToVideo",
      price: expect.objectContaining({
        unit: "seconds",
        min: 0.066,
        max: 0.246,
      }),
    });
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 1,
        model: "Kling 4.5 Preview",
        provider: "kie",
        dotPath: "api.v1.jobs.createTask",
        modelId: "kling-4.5-preview/reference-to-video",
        price: expect.objectContaining({
          unit: "seconds",
          min: 0.059,
          max: 0.221,
        }),
      })
    );
    // Muse Video 2 (720p) is #2 on its t2v Elo (1262).
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 2,
        model: "Muse Video 2 (720p)",
        provider: "fal",
        dotPath: "meta.museVideo2.referenceToVideo",
        price: expect.objectContaining({
          unit: "seconds",
          min: 0.08,
          max: 0.08,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 2,
        model: "Muse Video 2 (720p)",
        provider: "kie",
        dotPath: "api.v1.jobs.createTask",
        modelId: "muse/video-2-0",
        price: expect.objectContaining({
          unit: "seconds",
          min: 0.03,
          max: 0.03,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 3,
        model: "Dreamina Seedance 2.6",
        elo: 1236,
        provider: "wavespeed",
        dotPath: "api.v3.bytedance.seedance2p6.referenceToVideo",
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 4,
        model: "PixVerse V7",
        provider: "kie",
        modelId: "pixverse-v7/reference-to-video",
        price: expect.objectContaining({
          unit: "seconds",
          min: 0.036,
          max: 0.267,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 4,
        model: "PixVerse V7",
        provider: "fal",
        dotPath: "pixverse.v7.referenceToVideo",
        price: expect.objectContaining({
          unit: "seconds",
          min: 0.03552,
          max: 0.2664,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 5,
        model: "HappyWan",
        provider: "kie",
        modelId: "happywan/video",
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 5,
        model: "HappyWan",
        provider: "kie",
        modelId: "happywan/video-prime",
        price: expect.objectContaining({
          unit: "seconds",
          min: 0.068,
          max: 0.59,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 6,
        model: "Wan 3.0",
        provider: "wavespeed",
        dotPath: "api.v3.alibaba.wan3p0Prime.referenceToVideo",
        price: expect.objectContaining({
          unit: "seconds",
          min: 0.07,
          max: 0.28,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 9,
        model: "MAGI-2",
        provider: "wavespeed",
        dotPath: "api.v3.sandAi.magi2.referenceToVideo",
        price: expect.objectContaining({
          unit: "seconds",
          min: 0.08,
          max: 0.08,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 9,
        model: "MAGI-2",
        provider: "kie",
        dotPath: "api.v1.jobs.createTask",
        modelId: "magi-2/reference-to-video",
        price: expect.objectContaining({
          unit: "seconds",
          min: 0.088,
          max: 0.088,
        }),
      })
    );
    for (const model of ["MiniMax H3 Max", "HeyGen Video 1", "Kling 4.0"]) {
      expect(envelope.data.some((row) => row.model === model)).toBe(false);
    }
    expect(envelope.data).toContainEqual(
      expect.objectContaining({ rank: 10, model: "Hyperflow H3" })
    );
    expect(
      envelope.data.some(
        (row) => row.model === "Dreamina Seedance 2.5 Flash (720p)"
      )
    ).toBe(false);
    expect(
      envelope.data.some((row) => row.model === "Gemini Omni Flash 1.2")
    ).toBe(false);
    expect(envelope.data.some((row) => row.model === "SkyReels V4")).toBe(
      false
    );
    expect(
      envelope.data.some((row) => row.model === "Dreamina Seedance 2.0")
    ).toBe(false);

    const table = capture();
    await expect(
      runMain(["frontier", "reference-to-video"], table.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(table.out.join("\n")).not.toContain("not yet in apicity");
  });

  it("prints tts rows in a table and JSON, naming the unmapped models", async () => {
    const tty = capture();
    await expect(
      runMain(["frontier", "tts"], tty.writer, {
        stdoutIsTTY: true,
        env: QUIET_ENV,
      })
    ).resolves.toBe(0);
    expect(tty.err).toEqual([]);
    const table = tty.out.join("\n");
    expect(table.split("\n")[0]).toMatch(
      /^rank\s+model\s+elo\s+provider\s+dotPath\s+modelId\s+price\s+configured$/
    );
    expect(table).toMatch(
      /^1\s+Qwen-Audio-4-TTS\s+1370\s+alibaba\s+api\.v1\.services\.audio\.tts\.speechSynthesizer\s+qwen-audio-4-tts\s+0\.00002 USD\/character/m
    );
    expect(table).toMatch(
      /^1\s+Qwen-Audio-4-TTS\s+1370\s+wavespeed\s+api\.v3\.alibaba\.qwenAudio4\.tts\s+-\s+0\.000035 USD\/character/m
    );
    expect(table).toMatch(
      /^2\s+Qwen-Audio-3\.1-TTS-Plus\s+1366\s+alibaba\s+api\.v1\.services\.audio\.tts\.speechSynthesizer\s+qwen-audio-3\.1-tts-plus\s+0\.00003 USD\/character/m
    );
    expect(table).toMatch(
      /^5\s+Eleven v4 Turbo\s+1344\s+fal\s+elevenlabs\.tts\.elevenV4Turbo\s+-\s+0\.00004 USD\/character/m
    );
    expect(table).toMatch(
      /^5\s+Eleven v4 Turbo\s+1344\s+elevenlabs\s+v1\.textToSpeech\s+eleven_v4_turbo\s+0\.00004 USD\/character/m
    );
    expect(table).toMatch(
      /^5\s+Eleven v4 Turbo\s+1344\s+kie\s+api\.v1\.jobs\.createTask\s+elevenlabs\/text-to-speech-v4-turbo\s+0\.000028 USD\/character/m
    );
    expect(table).toMatch(
      /^5\s+Eleven v4 Turbo\s+1344\s+wavespeed\s+api\.v3\.elevenlabs\.elevenV4Turbo\s+-\s+0\.00006 USD\/character/m
    );
    expect(table).toMatch(
      /^4\s+Fish Audio S3 Pro\s+1345\s+machgen\s+api\.v0\.generate\s+Fish-S3-Pro\s+0\.000015 USD\/byte/m
    );
    expect(table).toMatch(
      /^6\s+Eleven v4\s+1343\s+fal\s+elevenlabs\.tts\.elevenV4\s+-\s+0\.00008 USD\/character/m
    );
    expect(table).toMatch(
      /^6\s+Eleven v4\s+1343\s+elevenlabs\s+v1\.textToSpeech\s+eleven_v4\s+0\.00008 USD\/character/m
    );
    expect(table).toMatch(
      /^6\s+Eleven v4\s+1343\s+kie\s+api\.v1\.jobs\.createTask\s+elevenlabs\/text-to-speech-v4\s+0\.000056 USD\/character/m
    );
    expect(table).toMatch(
      /^6\s+Eleven v4\s+1343\s+machgen\s+api\.v0\.generate\s+Eleven-v4\s+0\.00008 USD\/character/m
    );
    expect(table).toMatch(
      /^6\s+Eleven v4\s+1343\s+wavespeed\s+api\.v3\.elevenlabs\.elevenV4\s+-\s+0\.00012 USD\/character/m
    );
    expect(table).not.toContain("Gemini 3.8 Flash TTS");
    expect(table).not.toContain("Fish Audio Drama 3");
    expect(table).not.toContain("Sonic 3.6");
    expect(table).not.toContain("Simba 3.5");
    expect(table).toContain(
      "not yet in apicity: Mistral Voxtral 3.1 TTS, Gradium TTS, StepAudio 3 TTS, MOSS-TTS-2.0-Pro-Preview, Lightning V3.1 Pro (Oct 2026)"
    );

    const json = capture();
    await expect(
      runMain(["frontier", "tts", "--json"], json.writer, {
        stdoutIsTTY: true,
        env: QUIET_ENV,
      })
    ).resolves.toBe(0);
    expect(json.err).toEqual([]);
    const envelope = JSON.parse(json.out.join("\n")) as {
      ok: boolean;
      data: Array<{
        rank: number;
        model: string;
        score: number;
        elo?: number;
        metric: string;
        provider: string;
        dotPath: string;
        modelId?: string;
        price: { unit: string; min: number; max: number } | null;
      }>;
    };
    expect(envelope.ok).toBe(true);
    expect(envelope.data).toHaveLength(14);
    expect([...new Set(envelope.data.map((row) => row.model))]).toEqual([
      "Qwen-Audio-4-TTS",
      "Qwen-Audio-3.1-TTS-Plus",
      "Fish Audio S3 Pro",
      "Eleven v4 Turbo",
      "Eleven v4",
    ]);
    for (const row of envelope.data) {
      expect(row.metric).toBe("elo");
      expect(row.score).toBe(row.elo);
    }
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 1,
        model: "Qwen-Audio-4-TTS",
        elo: 1370,
        provider: "alibaba",
        dotPath: "api.v1.services.audio.tts.speechSynthesizer",
        modelId: "qwen-audio-4-tts",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.00002,
          max: 0.00002,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 1,
        model: "Qwen-Audio-4-TTS",
        elo: 1370,
        provider: "wavespeed",
        dotPath: "api.v3.alibaba.qwenAudio4.tts",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.000035,
          max: 0.000035,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 2,
        model: "Qwen-Audio-3.1-TTS-Plus",
        elo: 1366,
        provider: "alibaba",
        dotPath: "api.v1.services.audio.tts.speechSynthesizer",
        modelId: "qwen-audio-3.1-tts-plus",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.00003,
          max: 0.00003,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 2,
        model: "Qwen-Audio-3.1-TTS-Plus",
        elo: 1366,
        provider: "fal",
        dotPath: "alibaba.qwenAudio3p1Tts.plus",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.00003,
          max: 0.00003,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 5,
        model: "Eleven v4 Turbo",
        elo: 1344,
        provider: "fal",
        dotPath: "elevenlabs.tts.elevenV4Turbo",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.00004,
          max: 0.00004,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 5,
        model: "Eleven v4 Turbo",
        elo: 1344,
        provider: "elevenlabs",
        dotPath: "v1.textToSpeech",
        modelId: "eleven_v4_turbo",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.00004,
          max: 0.00004,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 5,
        model: "Eleven v4 Turbo",
        elo: 1344,
        provider: "kie",
        dotPath: "api.v1.jobs.createTask",
        modelId: "elevenlabs/text-to-speech-v4-turbo",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.000028,
          max: 0.000028,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 5,
        model: "Eleven v4 Turbo",
        elo: 1344,
        provider: "wavespeed",
        dotPath: "api.v3.elevenlabs.elevenV4Turbo",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.00006,
          max: 0.00006,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 4,
        model: "Fish Audio S3 Pro",
        elo: 1345,
        provider: "machgen",
        dotPath: "api.v0.generate",
        modelId: "Fish-S3-Pro",
        price: expect.objectContaining({
          unit: "bytes",
          min: 0.000015,
          max: 0.000015,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 6,
        model: "Eleven v4",
        elo: 1343,
        provider: "elevenlabs",
        dotPath: "v1.textToSpeech",
        modelId: "eleven_v4",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.00008,
          max: 0.00008,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 6,
        model: "Eleven v4",
        elo: 1343,
        provider: "kie",
        dotPath: "api.v1.jobs.createTask",
        modelId: "elevenlabs/text-to-speech-v4",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.000056,
          max: 0.000056,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 6,
        model: "Eleven v4",
        elo: 1343,
        provider: "wavespeed",
        dotPath: "api.v3.elevenlabs.elevenV4",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.00012,
          max: 0.00012,
        }),
      })
    );
  });

  it("prints tts-clone and its voice-cloning alias as a table and JSON with unmapped footer", async () => {
    const canonical = capture();
    const alias = capture();
    await expect(
      runMain(["frontier", "tts-clone"], canonical.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    await expect(
      runMain(["frontier", "voice-cloning"], alias.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(canonical.err).toEqual([]);
    expect(alias.err).toEqual([]);
    expect(alias.out).toEqual(canonical.out);

    const table = canonical.out.join("\n");
    expect(table.split("\n")[0]).toMatch(
      /^rank\s+model\s+elo\s+provider\s+dotPath\s+modelId\s+price\s+configured$/
    );
    expect(table).toMatch(
      /^1\s+Qwen-Audio-4-TTS\s+1274\s+alibaba\s+api\.v1\.services\.audio\.tts\.speechSynthesizer\s+qwen-audio-4-tts\s+0\.00002 USD\/character/m
    );
    expect(table).toMatch(
      /^5\s+Qwen-Audio-3\.1-TTS-Plus\s+1214\s+alibaba\s+api\.v1\.services\.audio\.tts\.speechSynthesizer\s+qwen-audio-3\.1-tts-plus\s+0\.00003 USD\/character/m
    );
    expect(table).toMatch(
      /^6\s+HeyGen Voice\s+1190\s+fal\s+heygen\.heygenVoice\s+-\s+0\.00003 USD\/character/m
    );
    expect(table).toMatch(
      /^6\s+HeyGen Voice\s+1190\s+wavespeed\s+api\.v3\.heygen\.voice\s+-\s+0\.000035 USD\/character/m
    );
    expect(table).toMatch(
      /^7\s+HeyGen Voice Turbo\s+1188\s+fal\s+heygen\.heygenVoice\.turbo\s+-\s+0\.000004 USD\/character/m
    );
    expect(table).toMatch(
      /^7\s+HeyGen Voice Turbo\s+1188\s+wavespeed\s+api\.v3\.heygen\.voice\.turbo\s+-\s+0\.000005 USD\/character/m
    );
    expect(table).toMatch(
      /^4\s+Qwen-Audio-3\.1-TTS-Flash\s+1221\s+alibaba\s+api\.v1\.services\.audio\.tts\.speechSynthesizer\s+qwen-audio-3\.1-tts-flash\s+-/m
    );
    expect(table).not.toContain("Eleven v4");
    expect(table).not.toContain("QwenAudio4-TTS-Preview");
    expect(table).toContain(
      "not yet in apicity: MOSS-TTS-2.0-Pro-Preview, Seed TTS 3.0, Simba 3.5, Fish Audio S3 Pro, Mistral Voxtral 3.1 TTS"
    );

    const canonicalJson = capture();
    const aliasJson = capture();
    await expect(
      runMain(["frontier", "tts-clone", "--json"], canonicalJson.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    await expect(
      runMain(["frontier", "voice-cloning", "--json"], aliasJson.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(aliasJson.out).toEqual(canonicalJson.out);

    const envelope = JSON.parse(canonicalJson.out.join("\n")) as {
      ok: boolean;
      data: Array<{
        rank: number;
        model: string;
        score: number;
        elo?: number;
        metric: string;
        provider: string;
        dotPath: string;
        modelId?: string;
        note?: string;
        price: { unit: string; min: number; max: number } | null;
      }>;
    };
    expect(envelope.ok).toBe(true);
    expect(envelope.data).toHaveLength(7);
    expect(envelope.data.map((row) => row.model)).toEqual([
      "Qwen-Audio-4-TTS",
      "Qwen-Audio-3.1-TTS-Flash",
      "Qwen-Audio-3.1-TTS-Plus",
      "HeyGen Voice",
      "HeyGen Voice",
      "HeyGen Voice Turbo",
      "HeyGen Voice Turbo",
    ]);
    for (const row of envelope.data) {
      expect(row.metric).toBe("elo");
      expect(row.score).toBe(row.elo);
      expect(row.note).toBeTruthy();
    }
    expect(envelope.data[0]).toMatchObject({
      rank: 1,
      model: "Qwen-Audio-4-TTS",
      elo: 1274,
      provider: "alibaba",
      dotPath: "api.v1.services.audio.tts.speechSynthesizer",
      modelId: "qwen-audio-4-tts",
      price: expect.objectContaining({
        unit: "characters",
        min: 0.00002,
        max: 0.00002,
      }),
    });
    expect(envelope.data[1]).toMatchObject({
      rank: 4,
      model: "Qwen-Audio-3.1-TTS-Flash",
      elo: 1221,
      provider: "alibaba",
      dotPath: "api.v1.services.audio.tts.speechSynthesizer",
      modelId: "qwen-audio-3.1-tts-flash",
      price: null,
    });
    expect(envelope.data[2]).toMatchObject({
      rank: 5,
      model: "Qwen-Audio-3.1-TTS-Plus",
      elo: 1214,
      provider: "alibaba",
      dotPath: "api.v1.services.audio.tts.speechSynthesizer",
      modelId: "qwen-audio-3.1-tts-plus",
      price: expect.objectContaining({
        unit: "characters",
        min: 0.00003,
        max: 0.00003,
      }),
    });
    expect(envelope.data[3]).toMatchObject({
      rank: 6,
      model: "HeyGen Voice",
      elo: 1190,
      provider: "fal",
      dotPath: "heygen.heygenVoice",
      price: expect.objectContaining({
        unit: "characters",
        min: 0.00003,
        max: 0.00003,
      }),
    });
    expect(envelope.data[4]).toMatchObject({
      rank: 6,
      model: "HeyGen Voice",
      elo: 1190,
      provider: "wavespeed",
      dotPath: "api.v3.heygen.voice",
      price: expect.objectContaining({
        unit: "characters",
        min: 0.000035,
        max: 0.000035,
      }),
    });
    expect(envelope.data[5]).toMatchObject({
      rank: 7,
      model: "HeyGen Voice Turbo",
      elo: 1188,
      provider: "fal",
      dotPath: "heygen.heygenVoice.turbo",
      price: expect.objectContaining({
        unit: "characters",
        min: 0.000004,
        max: 0.000004,
      }),
    });
    expect(envelope.data[6]).toMatchObject({
      rank: 7,
      model: "HeyGen Voice Turbo",
      elo: 1188,
      provider: "wavespeed",
      dotPath: "api.v3.heygen.voice.turbo",
      price: expect.objectContaining({
        unit: "characters",
        min: 0.000005,
        max: 0.000005,
      }),
    });
  });

  it("prints music-vocal and its music alias as a table and JSON with unmapped footer", async () => {
    const canonical = capture();
    const alias = capture();
    await expect(
      runMain(["frontier", "music-vocal"], canonical.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    await expect(
      runMain(["frontier", "music"], alias.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(canonical.err).toEqual([]);
    expect(alias.err).toEqual([]);
    expect(alias.out).toEqual(canonical.out);

    const table = canonical.out.join("\n");
    expect(table.split("\n")[0]).toMatch(
      /^rank\s+model\s+elo\s+provider\s+dotPath\s+modelId\s+price\s+configured$/
    );
    expect(table).toMatch(
      /^1\s+Mureka V9\.6\s+1167\s+fal\s+mureka\.v9p6\.generate\.song\s+-\s+0\.15-0\.5 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^1\s+Mureka V9\.6\s+1167\s+wavespeed\s+api\.v3\.murekaAi\.murekaV9p6\.generateSong\s+-\s+0\.225 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^2\s+ACE Music v1\s+1155\s+wavespeed\s+api\.v3\.aceMusic\.aceMusicV1\s+-\s+0\.15 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^3\s+Suno v6\.1\s+1150\s+kie\s+api\.v1\.jobs\.createTask\s+ai-music-api\/generate\s+0\.06-0\.12 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^4\s+Suno v6\s+1149\s+kie\s+api\.v1\.jobs\.createTask\s+ai-music-api\/generate\s+0\.06-0\.12 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^5\s+Suno v6-mini\s+1137\s+kie\s+api\.v1\.jobs\.createTask\s+ai-music-api\/generate\s+0\.06-0\.12 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^6\s+Suno v6\.1-wild\s+1102\s+kie\s+api\.v1\.jobs\.createTask\s+ai-music-api\/generate\s+0\.06-0\.12 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^7\s+Mureka V9\.5\s+1101\s+fal\s+mureka\.api\.generate\.song\s+-\s+0\.03-0\.5 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^7\s+Mureka V9\.5\s+1101\s+wavespeed\s+api\.v3\.murekaAi\.murekaV9p5\.generateSong\s+-\s+0\.225 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^7\s+Mureka V9\.5\s+1101\s+wavespeed\s+api\.v3\.murekaAi\.murekaV9p5\.promptToSong\s+-\s+0\.75 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^9\s+Mureka V9\s+1062\s+fal\s+mureka\.api\.generate\.song\s+-\s+0\.03-0\.5 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^9\s+Mureka V9\s+1062\s+wavespeed\s+api\.v3\.murekaAi\.murekaV9\.generateSong\s+-\s+0\.07 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^10\s+Lyria 3\.5\s+1054\s+fal\s+google\.lyria3p5\s+-\s+0\.1 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^10\s+Lyria 3\.5\s+1054\s+wavespeed\s+api\.v3\.google\.lyria3p5\.music\s+-\s+0\.1 USD\/generation\s+no$/m
    );
    expect(table).not.toContain("Lyria 3 Pro");
    expect(table).not.toContain("Eleven Music");
    expect(table).toContain("not yet in apicity: Migu Music v1.0");
    expect(table).toContain(
      'Mureka V9: Set model to "mureka-9"; the default is "mureka-9.5".'
    );
    expect(table).toContain(
      'Suno v6-mini: Set input.model to "V6_MINI" and input.instrumental to false.'
    );

    const json = capture();
    const aliasJson = capture();
    await expect(
      runMain(["frontier", "music-vocal", "--json"], json.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    await expect(
      runMain(["frontier", "music", "--json"], aliasJson.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(json.err).toEqual([]);
    expect(aliasJson.out).toEqual(json.out);
    const envelope = JSON.parse(json.out.join("\n")) as {
      ok: boolean;
      data: Array<{
        rank: number;
        model: string;
        score: number;
        elo?: number;
        metric: string;
        provider: string;
        dotPath: string;
        modelId?: string;
        note?: string;
        price: { unit: string; min?: number; max?: number } | null;
      }>;
    };
    expect(envelope.ok).toBe(true);
    expect(envelope.data.map((row) => row.model)).toEqual([
      "Mureka V9.6",
      "Mureka V9.6",
      "ACE Music v1",
      "Suno v6.1",
      "Suno v6",
      "Suno v6-mini",
      "Suno v6.1-wild",
      "Mureka V9.5",
      "Mureka V9.5",
      "Mureka V9.5",
      "Mureka V9",
      "Mureka V9",
      "Lyria 3.5",
      "Lyria 3.5",
    ]);
    for (const row of envelope.data) {
      expect(row.metric).toBe("elo");
      expect(row.score).toBe(row.elo);
    }
    expect(envelope.data[0]).toMatchObject({
      rank: 1,
      model: "Mureka V9.6",
      elo: 1167,
      provider: "fal",
      dotPath: "mureka.v9p6.generate.song",
      note: expect.stringContaining("num_outputs 1-3 billed per song"),
      price: { unit: "generations", min: 0.15, max: 0.5 },
    });
    expect(envelope.data[1]).toMatchObject({
      rank: 1,
      model: "Mureka V9.6",
      elo: 1167,
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9p6.generateSong",
      note: expect.stringContaining("set duration (120-300 seconds)"),
      price: { unit: "generations", min: 0.225, max: 0.225 },
    });
    expect(envelope.data[2]).toMatchObject({
      rank: 2,
      model: "ACE Music v1",
      elo: 1155,
      provider: "wavespeed",
      dotPath: "api.v3.aceMusic.aceMusicV1",
      note: expect.stringContaining("Omit lyrics for an instrumental"),
      price: { unit: "generations", min: 0.15, max: 0.15 },
    });
    expect(envelope.data[3]).toMatchObject({
      rank: 3,
      model: "Suno v6.1",
      elo: 1150,
      provider: "kie",
      dotPath: "api.v1.jobs.createTask",
      modelId: "ai-music-api/generate",
      note: 'Set input.model to "V6_1" and input.instrumental to false.',
      price: expect.objectContaining({
        unit: "generations",
        min: 0.06,
        max: 0.12,
      }),
    });
    expect(envelope.data[4]).toMatchObject({
      rank: 4,
      model: "Suno v6",
      elo: 1149,
      provider: "kie",
      dotPath: "api.v1.jobs.createTask",
      modelId: "ai-music-api/generate",
      note: 'Set input.model to "V6" and input.instrumental to false.',
      price: expect.objectContaining({
        unit: "generations",
        min: 0.06,
        max: 0.12,
      }),
    });
    expect(envelope.data[5]).toMatchObject({
      rank: 5,
      model: "Suno v6-mini",
      elo: 1137,
      provider: "kie",
      dotPath: "api.v1.jobs.createTask",
      modelId: "ai-music-api/generate",
      note: 'Set input.model to "V6_MINI" and input.instrumental to false.',
    });
    expect(envelope.data[6]).toMatchObject({
      rank: 6,
      model: "Suno v6.1-wild",
      elo: 1102,
      provider: "kie",
      dotPath: "api.v1.jobs.createTask",
      modelId: "ai-music-api/generate",
      note: 'Set input.model to "V6_1_WILD" and input.instrumental to false.',
      price: { unit: "generations", min: 0.06, max: 0.12 },
    });
    expect(envelope.data[8]).toMatchObject({
      rank: 7,
      model: "Mureka V9.5",
      elo: 1101,
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9p5.generateSong",
      price: { unit: "generations", min: 0.225, max: 0.225 },
    });
    expect(envelope.data[9]).toMatchObject({
      rank: 7,
      model: "Mureka V9.5",
      elo: 1101,
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9p5.promptToSong",
      price: { unit: "generations", min: 0.75, max: 0.75 },
    });
    expect(envelope.data[10]).toMatchObject({
      rank: 9,
      model: "Mureka V9",
      elo: 1062,
      provider: "fal",
      dotPath: "mureka.api.generate.song",
      note: 'Set model to "mureka-9"; the default is "mureka-9.5".',
      price: expect.objectContaining({
        unit: "generations",
        min: 0.03,
        max: 0.5,
      }),
    });
    expect(envelope.data[11]).toMatchObject({
      rank: 9,
      model: "Mureka V9",
      elo: 1062,
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9.generateSong",
      price: { unit: "generations", min: 0.07, max: 0.07 },
    });
    expect(envelope.data[13]).toMatchObject({
      rank: 10,
      model: "Lyria 3.5",
      elo: 1054,
      provider: "wavespeed",
      dotPath: "api.v3.google.lyria3p5.music",
      note: "Put the lyrics or timestamps in the prompt (1-5,000 characters; there is no lyrics field); optional reference image. One song per run at a flat price.",
      price: { unit: "generations", min: 0.1, max: 0.1 },
    });
  });

  it("prints all ten music-instrumental models in the table and JSON", async () => {
    const tty = capture();
    const alias = capture();
    await expect(
      runMain(["frontier", "music-instrumental"], tty.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    await expect(
      runMain(["frontier", "instrumental"], alias.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(tty.err).toEqual([]);
    expect(alias.out).toEqual(tty.out);
    const table = tty.out.join("\n");
    expect(table).toMatch(
      /^1\s+Suno v6\.1\s+1148\s+kie\s+api\.v1\.jobs\.createTask\s+ai-music-api\/generate\s+0\.06-0\.12 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^2\s+Suno v6\s+1147\s+kie\s+api\.v1\.jobs\.createTask\s+ai-music-api\/generate\s+0\.06-0\.12 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^3\s+Mureka V9\.6\s+1141\s+fal\s+mureka\.v9p6\.generate\.instrumental\s+-\s+0\.15 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^3\s+Mureka V9\.6\s+1141\s+wavespeed\s+api\.v3\.murekaAi\.murekaV9p6\.generateBgm\s+-\s+0\.225 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^4\s+Suno v6-mini\s+1108\s+kie\s+api\.v1\.jobs\.createTask\s+ai-music-api\/generate\s+0\.06-0\.12 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^5\s+Suno v6\.1-wild\s+1092\s+kie\s+api\.v1\.jobs\.createTask\s+ai-music-api\/generate\s+0\.06-0\.12 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^6\s+Mureka V9\.5\s+1080\s+fal\s+mureka\.api\.generate\.instrumental\s+-\s+dynamic\s+no$/m
    );
    expect(table).toMatch(
      /^6\s+Mureka V9\.5\s+1080\s+wavespeed\s+api\.v3\.murekaAi\.murekaV9p5\.generateBgm\s+-\s+0\.225 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^7\s+Mureka V9\s+1077\s+wavespeed\s+api\.v3\.murekaAi\.murekaV9\.generateBgm\s+-\s+0\.07 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^8\s+Lyria 3 Pro\s+1074\s+fal\s+falAi\.lyria3\.pro\s+-\s+0\.08 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^8\s+Lyria 3 Pro\s+1074\s+google\s+v1\.projects\.locations\.global\.interactions\s+lyria-3-pro-preview\s+0\.08 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^8\s+Lyria 3 Pro\s+1074\s+wavespeed\s+api\.v3\.google\.lyria3Pro\.music\s+-\s+0\.08 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^9\s+Lyria 3\.5\s+1071\s+fal\s+google\.lyria3p5\s+-\s+0\.1 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^9\s+Lyria 3\.5\s+1071\s+wavespeed\s+api\.v3\.google\.lyria3p5\.music\s+-\s+0\.1 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^10\s+Lyria 4\s+1070\s+fal\s+google\.lyria4\s+-\s+0\.1 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^10\s+Lyria 4\s+1070\s+wavespeed\s+api\.v3\.google\.lyria4\.music\s+-\s+0\.125 USD\/generation\s+no$/m
    );
    expect(table).not.toContain("MiniMax Music 2.5+");
    expect(table).not.toContain("Eleven Music");
    expect(table).not.toContain("not yet in apicity");
    expect(table).toContain(
      'Suno v6: Set input.model to "V6" and input.instrumental to true.'
    );
    expect(table).toContain(
      "Lyria 4: Write 'Instrumental only, no vocals' in the prompt (1-20,000 characters; there is no instrumental switch); optional reference clip and mp3 or wav output. One song per run at a flat price."
    );

    const json = capture();
    await expect(
      runMain(["frontier", "music-instrumental", "--json"], json.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(json.err).toEqual([]);
    const envelope = JSON.parse(json.out.join("\n")) as {
      ok: boolean;
      data: Array<{
        rank: number;
        model: string;
        score: number;
        elo?: number;
        metric: string;
        provider: string;
        dotPath: string;
        modelId?: string;
        note?: string;
        price: { unit: string; min?: number; max?: number } | null;
      }>;
    };
    expect(envelope.ok).toBe(true);
    expect(envelope.data.map((row) => row.model)).toEqual([
      "Suno v6.1",
      "Suno v6",
      "Mureka V9.6",
      "Mureka V9.6",
      "Suno v6-mini",
      "Suno v6.1-wild",
      "Mureka V9.5",
      "Mureka V9.5",
      "Mureka V9",
      "Mureka V9",
      "Lyria 3 Pro",
      "Lyria 3 Pro",
      "Lyria 3 Pro",
      "Lyria 3.5",
      "Lyria 3.5",
      "Lyria 4",
      "Lyria 4",
    ]);
    for (const row of envelope.data) {
      expect(row.metric).toBe("elo");
      expect(row.score).toBe(row.elo);
      expect(row.note).toBeTruthy();
    }
    expect(envelope.data[0]).toMatchObject({
      rank: 1,
      model: "Suno v6.1",
      elo: 1148,
      provider: "kie",
      dotPath: "api.v1.jobs.createTask",
      modelId: "ai-music-api/generate",
      note: 'Set input.model to "V6_1" and input.instrumental to true.',
      price: expect.objectContaining({
        unit: "generations",
        min: 0.06,
        max: 0.12,
      }),
    });
    expect(envelope.data[1]).toMatchObject({
      rank: 2,
      model: "Suno v6",
      elo: 1147,
      provider: "kie",
      dotPath: "api.v1.jobs.createTask",
      modelId: "ai-music-api/generate",
      note: 'Set input.model to "V6" and input.instrumental to true.',
    });
    expect(envelope.data[2]).toMatchObject({
      rank: 3,
      model: "Mureka V9.6",
      elo: 1141,
      provider: "fal",
      dotPath: "mureka.v9p6.generate.instrumental",
      note: expect.stringContaining("flat $0.15 per track"),
      price: { unit: "generations", min: 0.15, max: 0.15 },
    });
    expect(envelope.data[3]).toMatchObject({
      rank: 3,
      model: "Mureka V9.6",
      elo: 1141,
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9p6.generateBgm",
      note: expect.stringContaining("set duration (120-300 seconds)"),
      price: { unit: "generations", min: 0.225, max: 0.225 },
    });
    expect(envelope.data[4]).toMatchObject({
      rank: 4,
      model: "Suno v6-mini",
      elo: 1108,
      provider: "kie",
      dotPath: "api.v1.jobs.createTask",
      modelId: "ai-music-api/generate",
      note: 'Set input.model to "V6_MINI" and input.instrumental to true.',
    });
    expect(envelope.data[5]).toMatchObject({
      rank: 5,
      model: "Suno v6.1-wild",
      elo: 1092,
      provider: "kie",
      dotPath: "api.v1.jobs.createTask",
      modelId: "ai-music-api/generate",
      note: 'Set input.model to "V6_1_WILD" and input.instrumental to true.',
      price: { unit: "generations", min: 0.06, max: 0.12 },
    });
    expect(envelope.data[6]).toMatchObject({
      rank: 6,
      model: "Mureka V9.5",
      elo: 1080,
      provider: "fal",
      dotPath: "mureka.api.generate.instrumental",
      price: { unit: "dynamic" },
    });
    expect(envelope.data[7]).toMatchObject({
      rank: 6,
      model: "Mureka V9.5",
      elo: 1080,
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9p5.generateBgm",
      price: { unit: "generations", min: 0.225, max: 0.225 },
    });
    expect(envelope.data[9]).toMatchObject({
      rank: 7,
      model: "Mureka V9",
      elo: 1077,
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9.generateBgm",
      price: { unit: "generations", min: 0.07, max: 0.07 },
    });
    expect(envelope.data[10]).toMatchObject({
      rank: 8,
      model: "Lyria 3 Pro",
      elo: 1074,
      provider: "fal",
      dotPath: "falAi.lyria3.pro",
      note: "No instrumental switch: ask for no vocals in the prompt.",
      price: { unit: "generations", min: 0.08, max: 0.08 },
    });
    expect(envelope.data[11]).toMatchObject({
      rank: 8,
      model: "Lyria 3 Pro",
      elo: 1074,
      provider: "google",
      dotPath: "v1.projects.locations.global.interactions",
      modelId: "lyria-3-pro-preview",
      note: "Requires OAuth2 Bearer auth (oauthToken) and store: false; ask for no vocals in the prompt (there is no instrumental switch).",
      price: { unit: "generations", min: 0.08, max: 0.08 },
    });
    expect(envelope.data[12]).toMatchObject({
      rank: 8,
      model: "Lyria 3 Pro",
      elo: 1074,
      provider: "wavespeed",
      dotPath: "api.v3.google.lyria3Pro.music",
      note: "Optional reference image; ask for no vocals in the prompt (there is no instrumental switch). One track per run at a flat price.",
      price: { unit: "generations", min: 0.08, max: 0.08 },
    });
    expect(envelope.data[14]).toMatchObject({
      rank: 9,
      model: "Lyria 3.5",
      elo: 1071,
      provider: "wavespeed",
      dotPath: "api.v3.google.lyria3p5.music",
      note: "Request instrumental music in the prompt (1-5,000 characters; there is no instrumental switch); optional reference image. One song per run at a flat price.",
      price: { unit: "generations", min: 0.1, max: 0.1 },
    });
    expect(envelope.data[15]).toMatchObject({
      rank: 10,
      model: "Lyria 4",
      elo: 1070,
      provider: "fal",
      dotPath: "google.lyria4",
      note: "No instrumental switch: write 'Instrumental only, no vocals' in the prompt (1-5,000 characters); mp3 or wav output. One track per run at a flat price.",
      price: { unit: "generations", min: 0.1, max: 0.1 },
    });
    expect(envelope.data[16]).toMatchObject({
      rank: 10,
      model: "Lyria 4",
      elo: 1070,
      provider: "wavespeed",
      dotPath: "api.v3.google.lyria4.music",
      note: "Write 'Instrumental only, no vocals' in the prompt (1-20,000 characters; there is no instrumental switch); optional reference clip and mp3 or wav output. One song per run at a flat price.",
      price: { unit: "generations", min: 0.125, max: 0.125 },
    });
  });

  it("rejects an unknown type and names every code", async () => {
    const { writer, out, err } = capture();
    await expect(
      runMain(["frontier", "audio"], writer, { stdoutIsTTY: false, env: {} })
    ).resolves.toBe(2);
    expect(out).toEqual([]);
    const envelope = JSON.parse(err.join("\n")) as {
      ok: boolean;
      code: string;
      hint: string;
    };
    expect(envelope.ok).toBe(false);
    expect(envelope.code).toBe("not_found");
    expect(envelope.hint).toBe(
      "types: t2i, i2i, t2v, i2v, v2v, r2v, stt, stt-streaming, tts, tts-clone, s2s, music-vocal, music-instrumental"
    );
  });

  it("rejects a provider filter that leaves no rows", async () => {
    const { writer, err } = capture();
    await expect(
      runMain(["frontier", "i2v", "--provider", "openai"], writer, {
        stdoutIsTTY: false,
        env: {},
      })
    ).resolves.toBe(2);
    const envelope = JSON.parse(err.join("\n")) as { hint: string };
    expect(envelope.hint).toBe("run: apicity frontier i2v");
  });
});
