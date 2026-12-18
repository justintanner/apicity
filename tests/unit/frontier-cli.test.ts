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
    // i2v: PixVerse V7 mapped to kie; Bach 1.0 Pro, Utopai X and Boreal-H3
    // open.
    expect(table).toMatch(/^i2v\s.*\s7\/10\s+elo$/m);
    // t2v: Agnes Video 3.0 Preview mapped to @apicity/agnes, PixVerse V7 to
    // kie; Utopai X open.
    expect(table).toMatch(/^t2v\s.*\s9\/10\s+elo$/m);
    // v2v: FLUX 3.1 (Quality) mapped to fal reference-to-video, whose
    // video_urls edit a clip (ac-um9d4b); Bach 1.0 Pro open.
    expect(table).toMatch(/^v2v\s.*\s9\/10\s+elo$/m);
    expect(table).toContain("10/10");
    // r2v derives 10 rows: MiniMax H3 Max and HeyGen Video 1 left on
    // 2026-12-15, PixVerse V7 joined once kie mapped its reference-to-video
    // id, and on 2026-12-17 Muse Video 2 (720p) joined at #1 once fal mapped
    // meta/muse-video-2/reference-to-video.
    expect(table).toMatch(/derived\s+2026-12-17\s+10\/10\s+elo$/m);
    // All thirteen boards now have committed top-10 snapshots.
    for (const line of lines.slice(1)) {
      expect(line).not.toContain("0/0");
    }
    for (const line of lines.slice(1, 7)) {
      expect(line).toMatch(/\selo$/);
    }
    expect(table).toMatch(
      /^stt\s+speech-to-text\s+AA-WER v2\.2\s+2026-12-11\s+4\/10\s+wer \(%\)$/m
    );
    expect(table).toMatch(
      /^stt-streaming\s+speech-to-text-streaming\s+AA-WER Streaming\s+2026-12-11\s+3\/10\s+wer \(%\)$/m
    );
    expect(table).toMatch(
      /^tts\s+text-to-speech\s+AA-Speech-Arena Provider Voice\s+2026-12-11\s+6\/10\s+elo$/m
    );
    expect(table).toMatch(
      /^tts-clone\s+text-to-speech-controlled-voice\s+AA-Speech-Arena Controlled Voice\s+2026-12-11\s+6\/10\s+elo$/m
    );
    expect(table).toMatch(
      /^s2s\s+speech-to-speech\s+AA-Speech-to-Speech Index v2\s+2026-12-11\s+6\/10\s+index$/m
    );
    expect(table).toMatch(
      /^music-vocal\s+music-generation-vocal\s+AA-Music-Vocal v1\.1\s+2026-12-11\s+8\/10\s+elo$/m
    );
    expect(table).toMatch(
      /^music-instrumental\s+music-generation-instrumental\s+AA-Music-Instrumental v1\.1\s+2026-12-11\s+9\/10\s+elo$/m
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
      models: "3/10",
      metric: {
        key: "wer",
        label: "WER (%)",
        unit: "%",
        higherIsBetter: false,
      },
    });
    expect(envelope.data.find((row) => row.type === "s2s")).toMatchObject({
      models: "6/10",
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
      /^1\s+Fun-Realtime-ASR-preview\s+1\.73%\s+alibaba\s+apiWs\.v1\.inference \(websocket\)\s+fun-asr-realtime\s+0\.00009 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^3\s+Scribe v3\s+1\.95%\s+elevenlabs\s+v1\.speechToText\s+scribe_v3\s+0\.0000555556 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^3\s+Scribe v3\s+1\.95%\s+wavespeed\s+api\.v3\.elevenlabs\.scribeV3\s+-\s+0\.0001666667-0\.0002 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^8\s+Scribe v2\s+2\.18%\s+elevenlabs\s+v1\.speechToText\s+scribe_v2\s+0\.0000555556 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^8\s+Scribe v2\s+2\.18%\s+fal\s+falAi\.elevenlabs\.speechToText\.scribeV2\s+-\s+0\.0001333333-0\.0001733333 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^8\s+Scribe v2\s+2\.18%\s+wavespeed\s+api\.v3\.elevenlabs\.scribeV2\s+-\s+0\.0001666667-0\.0002 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^9\s+Gemini Transcribe 1\s+2\.18%\s+google\s+v1\.projects\.locations\.publishers\.google\.models\.generateContent\s+gemini-transcribe-1\s+-\s+no$/m
    );
    expect(table).toContain(
      "not yet in apicity: MAI-Transcribe-2.5, Xing Audio ASR, MAI-Transcribe-2, Zoom Scribe V2.1 Pro, Voxtral Small Transcribe 3, Voxtral Mini Transcribe 3"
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
    expect(envelope.data).toHaveLength(7);
    for (const row of envelope.data) {
      expect(row.metric).toBe("wer");
      expect(row).not.toHaveProperty("elo");
    }
    expect(envelope.data[0]).toMatchObject({
      rank: 1,
      model: "Fun-Realtime-ASR-preview",
      score: 1.73,
      provider: "alibaba",
      dotPath: "apiWs.v1.inference",
      modelId: "fun-asr-realtime",
      transport: "websocket",
      price: expect.objectContaining({ unit: "seconds" }),
    });
    expect(envelope.data[1]).toMatchObject({
      rank: 3,
      model: "Scribe v3",
      score: 1.95,
      provider: "elevenlabs",
      dotPath: "v1.speechToText",
      modelId: "scribe_v3",
      price: expect.objectContaining({
        unit: "seconds",
        min: 0.0000555556,
        max: 0.0000555556,
      }),
    });
    expect(envelope.data[2]).toMatchObject({
      rank: 3,
      model: "Scribe v3",
      score: 1.95,
      provider: "wavespeed",
      dotPath: "api.v3.elevenlabs.scribeV3",
      modelId: "-",
      price: expect.objectContaining({
        unit: "seconds",
        min: 0.0001666667,
        max: 0.0002,
      }),
    });
    expect(envelope.data[3]).toMatchObject({
      rank: 8,
      model: "Scribe v2",
      score: 2.18,
      provider: "elevenlabs",
      dotPath: "v1.speechToText",
      modelId: "scribe_v2",
      price: expect.objectContaining({ unit: "seconds" }),
    });
    expect(envelope.data[4]).toMatchObject({
      rank: 8,
      model: "Scribe v2",
      score: 2.18,
      provider: "fal",
      dotPath: "falAi.elevenlabs.speechToText.scribeV2",
      modelId: "-",
      price: expect.objectContaining({ unit: "seconds" }),
    });
    expect(envelope.data[5]).toMatchObject({
      rank: 8,
      model: "Scribe v2",
      score: 2.18,
      provider: "wavespeed",
      dotPath: "api.v3.elevenlabs.scribeV2",
      modelId: "-",
      price: expect.objectContaining({
        unit: "seconds",
        min: 0.0001666667,
        max: 0.0002,
      }),
    });
    expect(envelope.data[6]).toMatchObject({
      rank: 9,
      model: "Gemini Transcribe 1",
      score: 2.18,
      provider: "google",
      dotPath: "v1.projects.locations.publishers.google.models.generateContent",
      modelId: "gemini-transcribe-1",
      price: null,
    });
  });

  it("prints stt-streaming with its WER (%) column, the websocket Gemini Transcribe Live 1, Grok Voice Transcribe 2.0 and ElevenLabs Scribe v3 Live rows, and seven unmapped models", async () => {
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
      /^3\s+Gemini Transcribe Live 1\s+2\.58%\s+google\s+google\.cloud\.aiplatform\.v1\.llmBidiService\.bidiGenerateContent \(websocket\)\s+gemini-transcribe-live-1\s+-\s+no$/m
    );
    expect(text).toMatch(
      /^4\s+Grok Voice Transcribe 2\.0 \(Streaming\)\s+2\.73%\s+xai\s+v1\.stt \(websocket\)\s+grok-voice-transcribe-2\.0\s+0\.0000555556 USD\/s\s+no$/m
    );
    expect(text).toMatch(
      /^5\s+ElevenLabs Scribe v3 Live\s+2\.86%\s+elevenlabs\s+v1\.speechToText\.realtime \(websocket\)\s+scribe_v3_live\s+0\.0000611111 USD\/s\s+no$/m
    );
    expect(text).toContain(
      "not yet in apicity: Zoom Scribe V2.1 Pro Live, MAI-Transcribe-2-Streaming, Rumble-2 Realtime, Muse Voice Transcribe, Cartesia Ink Preview (external endpoints), Cartesia Ink-2 (external endpoints), Cartesia Ink Preview (semantic endpoints)"
    );
    expect(text).toContain(
      "Gemini Transcribe Live 1: WebSocket-only: open the session with connectGoogleBidiGenerateContent from @apicity/google/realtime"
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
        rank: 3,
        model: "Gemini Transcribe Live 1",
        score: 2.58,
        metric: "wer",
        provider: "google",
        dotPath:
          "google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent",
        modelId: "gemini-transcribe-live-1",
        price: null,
        transport: "websocket",
      },
      {
        rank: 4,
        model: "Grok Voice Transcribe 2.0 (Streaming)",
        score: 2.73,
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
        rank: 5,
        model: "ElevenLabs Scribe v3 Live",
        score: 2.86,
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
      /^3\s+Grok Voice 3\.0\s+85\.5\s+xai\s+v1\.realtime\.clientSecrets \(websocket\)\s+grok-voice-3\.0\s+0\.0013333333 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^3\s+Grok Voice 3\.0\s+85\.5\s+fal\s+xai\.grokVoice\s+-\s+dynamic\s+no$/m
    );
    expect(table).toMatch(
      /^5\s+GPT-Live-1 \(Astra, medium\)\s+83\.3\s+openai\s+v1\.live\.sessions \(websocket\)\s+gpt-live-1\s+0\.0008333333 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^6\s+GPT-Live-1 \(Sol, low\)\s+82\.5\s+openai\s+v1\.live\.sessions \(websocket\)\s+gpt-live-1\s+0\.0008333333 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^7\s+Eleven Realtime v1 Max\s+80\.1\s+elevenlabs\s+v1\.convai\.realtime\.clientSecrets \(websocket\)\s+eleven_realtime_v1_max\s+0\.0013333333 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^9\s+Gemini 3\.8 Live\s+76\.0\s+google\s+google\.cloud\.aiplatform\.v1\.llmBidiService\.bidiGenerateContent \(websocket\)\s+gemini-3\.8-live\s+-\s+no$/m
    );
    expect(table).toMatch(
      /^10\s+Qwen Audio 3\.0 Realtime Plus\s+75\.7\s+alibaba\s+apiWs\.v1\.realtime \(websocket\)\s+qwen-audio-3\.0-realtime-plus\s+-\s+no$/m
    );
    expect(table).toContain(
      "not yet in apicity: Phonic 1.1 (High), Phonic 1 (High), Gemini 4 Live (High), Gemini 3.8 Live Extended Thinking (High)"
    );
    expect(table).toContain("connectGoogleBidiGenerateContent");
    expect(table).toContain("connectAlibabaRealtime");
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
    expect(envelope.data).toHaveLength(7);
    for (const row of envelope.data) {
      expect(row.metric).toBe("index");
      expect(row).not.toHaveProperty("elo");
    }
    expect(envelope.data.map((row) => [row.rank, row.score])).toEqual([
      [3, 85.5],
      [3, 85.5],
      [5, 83.3],
      [6, 82.5],
      [7, 80.1],
      [9, 76],
      [10, 75.7],
    ]);
    expect(envelope.data[0]).toMatchObject({
      rank: 3,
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
    expect(envelope.data[0].note).toContain("connectXaiRealtime");
    expect(envelope.data[1]).toMatchObject({
      rank: 3,
      model: "Grok Voice 3.0",
      provider: "fal",
      dotPath: "xai.grokVoice",
      modelId: "-",
      price: { unit: "dynamic" },
    });
    expect(envelope.data[1]).not.toHaveProperty("transport");
    expect(envelope.data[1].note).toContain("One-shot HTTP turn");
    for (const [index, backend] of [
      [2, "gpt-6.2-astra"],
      [3, "gpt-6.2-sol"],
    ] as const) {
      expect(envelope.data[index]).toMatchObject({
        provider: "openai",
        dotPath: "v1.live.sessions",
        modelId: "gpt-live-1",
        transport: "websocket",
        price: { unit: "seconds", min: 0.0008333333, max: 0.0008333333 },
      });
      expect(envelope.data[index].note).toContain(`"${backend}"`);
    }
    expect(envelope.data[4]).toMatchObject({
      rank: 7,
      model: "Eleven Realtime v1 Max",
      score: 80.1,
      provider: "elevenlabs",
      dotPath: "v1.convai.realtime.clientSecrets",
      modelId: "eleven_realtime_v1_max",
      transport: "websocket",
      price: { unit: "seconds", min: 0.0013333333, max: 0.0013333333 },
    });
    expect(envelope.data[4].note).toContain("connectElevenLabsRealtime");
    expect(envelope.data[5]).toMatchObject({
      rank: 9,
      model: "Gemini 3.8 Live",
      score: 76,
      provider: "google",
      dotPath: "google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent",
      modelId: "gemini-3.8-live",
      transport: "websocket",
      price: null,
    });
    expect(envelope.data[5].note).toContain("connectGoogleBidiGenerateContent");
    expect(envelope.data[6]).toMatchObject({
      rank: 10,
      model: "Qwen Audio 3.0 Realtime Plus",
      score: 75.7,
      provider: "alibaba",
      dotPath: "apiWs.v1.realtime",
      modelId: "qwen-audio-3.0-realtime-plus",
      transport: "websocket",
      price: null,
    });
    expect(envelope.data[6].note).toContain("connectAlibabaRealtime");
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
    // HappyWan is #1 (1186). On 2026-12-15 PixVerse V7 entered at #2 on the
    // same Elo, now served by kie pixverse-v7/image-to-video and fal
    // pixverse/v7/image-to-video. On 2026-12-17 Muse Video 2 (720p) entered at
    // #3 (1185), served by fal meta.museVideo2.imageToVideo, shifting Dreamina
    // Seedance 2.5 to #4 (1158), MAGI-2 to #5 (1156), and Bach 1.0 Pro to #6
    // (1151, unmapped) while pushing MiniMax H3 (768p) off the i2v top 10.
    expect(text).toMatch(/^1\s+HappyWan\s+1186\s/m);
    expect(text).toMatch(
      /^2\s+PixVerse V7\s+1186\s+kie\s+api\.v1\.jobs\.createTask\s/m
    );
    expect(text).toContain("pixverse-v7/image-to-video");
    expect(text).toMatch(
      /^2\s+PixVerse V7\s+1186\s+fal\s+pixverse\.v7\.imageToVideo\s/m
    );
    expect(text).toMatch(
      /^3\s+Muse Video 2 \(720p\)\s+1185\s+fal\s+meta\.museVideo2\.imageToVideo\s/m
    );
    expect(text).toMatch(/^4\s+Dreamina Seedance 2\.5\s+1158\s/m);
    expect(text).toMatch(/^5\s+MAGI-2\s+1156\s/m);
    expect(text).toContain(
      "not yet in apicity: Bach 1.0 Pro, Utopai X, Boreal-H3"
    );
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
    // ids. On 2026-12-17 Muse Video 2 (720p) entered at #1 (1260), served by
    // fal meta.museVideo2.textToVideo, shifting PixVerse V7 to #2 and pushing
    // MAGI-2 off the t2v top 10. Gemini Omni Flash 1.2, HeyGen Video 1 and
    // MiniMax H3 Max stay off t2v.
    expect(table).toContain("happywan/video");
    expect(table).toContain("happywan/video-prime");
    expect(table).toMatch(
      /^1\s+Muse Video 2 \(720p\)\s+1260\s+fal\s+meta\.museVideo2\.textToVideo\s/m
    );
    expect(table).not.toContain("sandAi.magi2.textToVideo");
    expect(table).not.toContain("geminiOmniFlash.v1p2.textToVideo");
    expect(table).not.toContain("heygen.heygenVideo.textToVideo");
    expect(table).not.toContain("api.v3.heygen.video1p0.textToVideo");
    expect(table).not.toContain("minimax.h3Max.textToVideo");
    expect(table).not.toContain("minimax.h3MaxTurbo.textToVideo");
    // Agnes Video 3.0 Preview is served by @apicity/agnes v1.videos.
    expect(table).toContain("agnes-video-3.0-preview");
    // PixVerse V7 (#2, 1209) is served by kie pixverse-v7/text-to-video and
    // fal pixverse/v7/text-to-video.
    expect(table).toMatch(
      /^2\s+PixVerse V7\s+1209\s+kie\s+api\.v1\.jobs\.createTask\s/m
    );
    expect(table).toContain("pixverse-v7/text-to-video");
    expect(table).toMatch(
      /^2\s+PixVerse V7\s+1209\s+fal\s+pixverse\.v7\.textToVideo\s/m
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
    // Muse Video 2 (720p) leads r2v on its t2v Elo (1260) since fal mapped
    // meta/muse-video-2/reference-to-video (ac-fajsaw).
    expect(envelope.data[0]).toMatchObject({
      rank: 1,
      model: "Muse Video 2 (720p)",
      provider: "fal",
      dotPath: "meta.museVideo2.referenceToVideo",
      price: expect.objectContaining({
        unit: "seconds",
        min: 0.08,
        max: 0.08,
      }),
    });
    // PixVerse V7 is #2 on its t2v Elo (1209).
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 2,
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
    // fal pixverse/v7/reference-to-video sits beside it at #2 (ac-vo7r3s).
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 2,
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
    // HappyWan entered r2v at #1 on 2026-12-14, on its t2v Elo (1197),
    // through its KIE ids with reference_task_type reference; PixVerse V7
    // moved it to #2 and Muse Video 2 (720p) moved it to #3.
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 3,
        model: "HappyWan",
        provider: "kie",
        modelId: "happywan/video",
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 3,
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
        rank: 4,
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
        rank: 8,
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
    // On 2026-12-15 MiniMax H3 Max and HeyGen Video 1 left their source
    // boards, so they left r2v: Hyperflow H3 (1156, t2v) and MAGI-2 (1156,
    // i2v) tie at #7 and #8 in source order, and Kling 4.0 is #10 (1137).
    // Dreamina Seedance 2.5 Flash (720p) left i2v on 2026-12-14.
    for (const model of ["MiniMax H3 Max", "HeyGen Video 1"]) {
      expect(envelope.data.some((row) => row.model === model)).toBe(false);
    }
    expect(envelope.data).toContainEqual(
      expect.objectContaining({ rank: 7, model: "Hyperflow H3" })
    );
    expect(
      envelope.data.some(
        (row) => row.model === "Dreamina Seedance 2.5 Flash (720p)"
      )
    ).toBe(false);
    expect(
      envelope.data.some((row) => row.model === "Gemini Omni Flash 1.2")
    ).toBe(false);
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 10,
        model: "Kling 4.0",
        provider: "fal",
        dotPath: "kling.v4.referenceToVideo",
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 10,
        model: "Kling 4.0",
        provider: "kie",
        modelId: "kling-4.0/flash-reference-to-video",
      })
    );
    expect(envelope.data.some((row) => row.model === "SkyReels V4")).toBe(
      false
    );
    // Dreamina Seedance 2.0 reaches r2v from the i2v board alone.
    expect(
      envelope.data.some(
        (row) => row.model === "Dreamina Seedance 2.0" && row.provider === "kie"
      )
    ).toBe(true);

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
      /^1\s+Qwen-Audio-3\.1-TTS-Plus\s+1355\s+alibaba\s+api\.v1\.services\.audio\.tts\.speechSynthesizer\s+qwen-audio-3\.1-tts-plus\s+0\.00003 USD\/character/m
    );
    expect(table).toMatch(
      /^2\s+Eleven v4 Turbo\s+1346\s+fal\s+elevenlabs\.tts\.elevenV4Turbo\s+-\s+0\.00004 USD\/character/m
    );
    expect(table).toMatch(
      /^2\s+Eleven v4 Turbo\s+1346\s+elevenlabs\s+v1\.textToSpeech\s+eleven_v4_turbo\s+0\.00004 USD\/character/m
    );
    expect(table).toMatch(
      /^2\s+Eleven v4 Turbo\s+1346\s+kie\s+api\.v1\.jobs\.createTask\s+elevenlabs\/text-to-speech-v4-turbo\s+0\.000028 USD\/character/m
    );
    expect(table).toMatch(
      /^2\s+Eleven v4 Turbo\s+1346\s+wavespeed\s+api\.v3\.elevenlabs\.elevenV4Turbo\s+-\s+0\.00004 USD\/character/m
    );
    expect(table).toMatch(
      /^3\s+Eleven v4\s+1341\s+fal\s+elevenlabs\.tts\.elevenV4\s+-\s+0\.00008 USD\/character/m
    );
    expect(table).toMatch(
      /^3\s+Eleven v4\s+1341\s+elevenlabs\s+v1\.textToSpeech\s+eleven_v4\s+0\.00008 USD\/character/m
    );
    expect(table).toMatch(
      /^3\s+Eleven v4\s+1341\s+kie\s+api\.v1\.jobs\.createTask\s+elevenlabs\/text-to-speech-v4\s+0\.000056 USD\/character/m
    );
    expect(table).toMatch(
      /^3\s+Eleven v4\s+1341\s+machgen\s+api\.v0\.generate\s+Eleven-v4\s+0\.00008 USD\/character/m
    );
    expect(table).toMatch(
      /^3\s+Eleven v4\s+1341\s+wavespeed\s+api\.v3\.elevenlabs\.elevenV4\s+-\s+0\.00008 USD\/character/m
    );
    expect(table).toMatch(
      /^4\s+Fish Audio S3 Pro\s+1337\s+machgen\s+api\.v0\.generate\s+Fish-S3-Pro\s+0\.000015 USD\/byte/m
    );
    expect(table).toMatch(
      /^8\s+Gemini 3\.8 Flash TTS\s+1286\s+fal\s+google\.gemini3p8FlashTts\s+-\s+0\.000045 USD\/character/m
    );
    expect(table).toMatch(
      /^8\s+Gemini 3\.8 Flash TTS\s+1286\s+kie\s+api\.v1\.jobs\.createTask\s+google\/gemini-3-8-flash-tts\s+-\s+yes$/m
    );
    expect(table).toMatch(
      /^8\s+Gemini 3\.8 Flash TTS\s+1286\s+google\s+v1\.projects\.locations\.global\.publishers\.google\.models\.generateContent\s+gemini-3\.8-flash-tts\s+-\s+no$/m
    );
    expect(table).toMatch(
      /^8\s+Gemini 3\.8 Flash TTS\s+1286\s+wavespeed\s+api\.v3\.google\.gemini3p8Flash\.textToSpeech\s+-\s+0\.00005 USD\/character/m
    );
    expect(table).toMatch(
      /^10\s+Fish Audio Drama 3\s+1280\s+machgen\s+api\.v0\.generate\s+Fish-Drama-3\s+0\.00005 USD\/byte/m
    );
    expect(table).toContain(
      "not yet in apicity: StepAudio 3 TTS, Sonic 3.6, Simba 3.5, Lightning V3.1 Pro (Oct 2026)"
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
    expect(envelope.data).toHaveLength(17);
    expect([...new Set(envelope.data.map((row) => row.model))]).toEqual([
      "Qwen-Audio-3.1-TTS-Plus",
      "Eleven v4 Turbo",
      "Eleven v4",
      "Fish Audio S3 Pro",
      "Gemini 3.8 Flash TTS",
      "Fish Audio Drama 3",
    ]);
    for (const row of envelope.data) {
      expect(row.metric).toBe("elo");
      expect(row.score).toBe(row.elo);
    }
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 1,
        model: "Qwen-Audio-3.1-TTS-Plus",
        elo: 1355,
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
        rank: 1,
        model: "Qwen-Audio-3.1-TTS-Plus",
        elo: 1355,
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
        rank: 2,
        model: "Eleven v4 Turbo",
        elo: 1346,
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
        rank: 2,
        model: "Eleven v4 Turbo",
        elo: 1346,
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
        rank: 2,
        model: "Eleven v4 Turbo",
        elo: 1346,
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
        rank: 2,
        model: "Eleven v4 Turbo",
        elo: 1346,
        provider: "wavespeed",
        dotPath: "api.v3.elevenlabs.elevenV4Turbo",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.00004,
          max: 0.00004,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 3,
        model: "Eleven v4",
        elo: 1341,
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
        rank: 3,
        model: "Eleven v4",
        elo: 1341,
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
        rank: 3,
        model: "Eleven v4",
        elo: 1341,
        provider: "wavespeed",
        dotPath: "api.v3.elevenlabs.elevenV4",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.00008,
          max: 0.00008,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 4,
        model: "Fish Audio S3 Pro",
        elo: 1337,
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
        rank: 10,
        model: "Fish Audio Drama 3",
        elo: 1280,
        provider: "machgen",
        dotPath: "api.v0.generate",
        modelId: "Fish-Drama-3",
        price: expect.objectContaining({
          unit: "bytes",
          min: 0.00005,
          max: 0.00005,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 8,
        model: "Gemini 3.8 Flash TTS",
        elo: 1286,
        provider: "kie",
        dotPath: "api.v1.jobs.createTask",
        modelId: "google/gemini-3-8-flash-tts",
        price: null,
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 8,
        model: "Gemini 3.8 Flash TTS",
        elo: 1286,
        provider: "wavespeed",
        dotPath: "api.v3.google.gemini3p8Flash.textToSpeech",
        price: expect.objectContaining({
          unit: "characters",
          min: 0.00005,
          max: 0.00005,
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
      /^1\s+Qwen-Audio-3\.1-TTS-Plus\s+1214\s+alibaba\s+api\.v1\.services\.audio\.tts\.speechSynthesizer\s+qwen-audio-3\.1-tts-plus\s+0\.00003 USD\/character/m
    );
    expect(table).toMatch(
      /^3\s+HeyGen Voice\s+1187\s+fal\s+heygen\.heygenVoice\s+-\s+0\.00003 USD\/character/m
    );
    expect(table).toMatch(
      /^3\s+HeyGen Voice\s+1187\s+wavespeed\s+api\.v3\.heygen\.voice\s+-\s+0\.000035 USD\/character/m
    );
    expect(table).toMatch(
      /^4\s+HeyGen Voice Turbo\s+1184\s+fal\s+heygen\.heygenVoice\.turbo\s+-\s+0\.000004 USD\/character/m
    );
    expect(table).toMatch(
      /^4\s+HeyGen Voice Turbo\s+1184\s+wavespeed\s+api\.v3\.heygen\.voice\.turbo\s+-\s+0\.000005 USD\/character/m
    );
    expect(table).toMatch(
      /^5\s+Qwen-Audio-3\.1-TTS-Flash\s+1183\s+alibaba\s+api\.v1\.services\.audio\.tts\.speechSynthesizer\s+qwen-audio-3\.1-tts-flash\s+-/m
    );
    expect(table).toMatch(
      /^8\s+Eleven v4\s+1157\s+elevenlabs\s+v1\.textToSpeech\s+eleven_v4\s+0\.00008 USD\/character/m
    );
    expect(table).toMatch(
      /^10\s+Eleven v4 Turbo\s+1156\s+elevenlabs\s+v1\.textToSpeech\s+eleven_v4_turbo\s+0\.00004 USD\/character/m
    );
    expect(table).toContain(
      "not yet in apicity: Seed TTS 3.0, Simba 3.5, Fish Audio S3 Pro, Sonic 3.6"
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
    expect(envelope.data).toHaveLength(8);
    expect(envelope.data.map((row) => row.model)).toEqual([
      "Qwen-Audio-3.1-TTS-Plus",
      "HeyGen Voice",
      "HeyGen Voice",
      "HeyGen Voice Turbo",
      "HeyGen Voice Turbo",
      "Qwen-Audio-3.1-TTS-Flash",
      "Eleven v4",
      "Eleven v4 Turbo",
    ]);
    for (const row of envelope.data) {
      expect(row.metric).toBe("elo");
      expect(row.score).toBe(row.elo);
      expect(row.note).toBeTruthy();
    }
    expect(envelope.data[0]).toMatchObject({
      rank: 1,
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
    expect(envelope.data[1]).toMatchObject({
      rank: 3,
      model: "HeyGen Voice",
      elo: 1187,
      provider: "fal",
      dotPath: "heygen.heygenVoice",
      price: expect.objectContaining({
        unit: "characters",
        min: 0.00003,
        max: 0.00003,
      }),
    });
    expect(envelope.data[2]).toMatchObject({
      rank: 3,
      model: "HeyGen Voice",
      elo: 1187,
      provider: "wavespeed",
      dotPath: "api.v3.heygen.voice",
      price: expect.objectContaining({
        unit: "characters",
        min: 0.000035,
        max: 0.000035,
      }),
    });
    expect(envelope.data[3]).toMatchObject({
      rank: 4,
      model: "HeyGen Voice Turbo",
      elo: 1184,
      provider: "fal",
      dotPath: "heygen.heygenVoice.turbo",
      price: expect.objectContaining({
        unit: "characters",
        min: 0.000004,
        max: 0.000004,
      }),
    });
    expect(envelope.data[4]).toMatchObject({
      rank: 4,
      model: "HeyGen Voice Turbo",
      elo: 1184,
      provider: "wavespeed",
      dotPath: "api.v3.heygen.voice.turbo",
      price: expect.objectContaining({
        unit: "characters",
        min: 0.000005,
        max: 0.000005,
      }),
    });
    expect(envelope.data[5]).toMatchObject({
      rank: 5,
      model: "Qwen-Audio-3.1-TTS-Flash",
      elo: 1183,
      provider: "alibaba",
      dotPath: "api.v1.services.audio.tts.speechSynthesizer",
      modelId: "qwen-audio-3.1-tts-flash",
      price: null,
    });
    expect(envelope.data[6]).toMatchObject({
      rank: 8,
      model: "Eleven v4",
      elo: 1157,
      provider: "elevenlabs",
      dotPath: "v1.textToSpeech",
      modelId: "eleven_v4",
      price: expect.objectContaining({
        unit: "characters",
        min: 0.00008,
        max: 0.00008,
      }),
    });
    expect(envelope.data[7]).toMatchObject({
      rank: 10,
      model: "Eleven v4 Turbo",
      elo: 1156,
      provider: "elevenlabs",
      dotPath: "v1.textToSpeech",
      modelId: "eleven_v4_turbo",
      price: expect.objectContaining({
        unit: "characters",
        min: 0.00004,
        max: 0.00004,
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
      /^2\s+Suno v6\s+1148\s+kie\s+api\.v1\.jobs\.createTask\s+ai-music-api\/generate\s+0\.06-0\.12 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^3\s+Suno v6-mini\s+1139\s+kie\s+api\.v1\.jobs\.createTask\s+ai-music-api\/generate\s+0\.06-0\.12 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^4\s+Mureka V9\.5\s+1104\s+fal\s+mureka\.api\.generate\.song\s+-\s+0\.03-0\.5 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^4\s+Mureka V9\.5\s+1104\s+wavespeed\s+api\.v3\.murekaAi\.murekaV9p5\.generateSong\s+-\s+0\.225 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^4\s+Mureka V9\.5\s+1104\s+wavespeed\s+api\.v3\.murekaAi\.murekaV9p5\.promptToSong\s+-\s+0\.75 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^6\s+Mureka V9\s+1061\s+fal\s+mureka\.api\.generate\.song\s+-\s+0\.03-0\.5 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^6\s+Mureka V9\s+1061\s+wavespeed\s+api\.v3\.murekaAi\.murekaV9\.generateSong\s+-\s+0\.07 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^7\s+Lyria 3\.5\s+1056\s+fal\s+google\.lyria3p5\s+-\s+0\.1 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^7\s+Lyria 3\.5\s+1056\s+wavespeed\s+api\.v3\.google\.lyria3p5\.music\s+-\s+0\.1 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^8\s+Lyria 3 Pro\s+1051\s+fal\s+falAi\.lyria3\.pro\s+-\s+0\.08 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^8\s+Lyria 3 Pro\s+1051\s+wavespeed\s+api\.v3\.google\.lyria3Pro\.music\s+-\s+0\.08 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^9\s+Eleven Music v2\.5\s+1023\s+elevenlabs\s+v1\.music\s+music_v2_5\s+0\.0025 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^9\s+Eleven Music v2\.5\s+1023\s+fal\s+elevenlabs\.music\.v2p5\s+-\s+0\.6 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^10\s+Eleven Music v2\s+1007\s+elevenlabs\s+v1\.music\s+music_v2\s+0\.0025 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^10\s+Eleven Music v2\s+1007\s+fal\s+elevenlabs\.music\.v2\s+-\s+0\.6 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^10\s+Eleven Music v2\s+1007\s+wavespeed\s+api\.v3\.elevenlabs\.musicV2\s+-\s+0\.75 USD\/generation\s+no$/m
    );
    expect(table).toContain(
      "Eleven Music v2: music_length_ms is required (3,000-600,000 ms) and billed $0.75 per started minute."
    );
    expect(table).toContain(
      "not yet in apicity: ACE Music v1, Migu Music v1.0"
    );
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
      "Suno v6",
      "Suno v6-mini",
      "Mureka V9.5",
      "Mureka V9.5",
      "Mureka V9.5",
      "Mureka V9",
      "Mureka V9",
      "Lyria 3.5",
      "Lyria 3.5",
      "Lyria 3 Pro",
      "Lyria 3 Pro",
      "Eleven Music v2.5",
      "Eleven Music v2.5",
      "Eleven Music v2",
      "Eleven Music v2",
      "Eleven Music v2",
    ]);
    for (const row of envelope.data) {
      expect(row.metric).toBe("elo");
      expect(row.score).toBe(row.elo);
    }
    expect(envelope.data[0]).toMatchObject({
      rank: 2,
      model: "Suno v6",
      elo: 1148,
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
    expect(envelope.data[3]).toMatchObject({
      rank: 4,
      model: "Mureka V9.5",
      elo: 1104,
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9p5.generateSong",
      price: { unit: "generations", min: 0.225, max: 0.225 },
    });
    expect(envelope.data[4]).toMatchObject({
      rank: 4,
      model: "Mureka V9.5",
      elo: 1104,
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9p5.promptToSong",
      price: { unit: "generations", min: 0.75, max: 0.75 },
    });
    expect(envelope.data[5]).toMatchObject({
      rank: 6,
      model: "Mureka V9",
      elo: 1061,
      provider: "fal",
      dotPath: "mureka.api.generate.song",
      note: 'Set model to "mureka-9"; the default is "mureka-9.5".',
      price: expect.objectContaining({
        unit: "generations",
        min: 0.03,
        max: 0.5,
      }),
    });
    expect(envelope.data[6]).toMatchObject({
      rank: 6,
      model: "Mureka V9",
      elo: 1061,
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9.generateSong",
      price: { unit: "generations", min: 0.07, max: 0.07 },
    });
    expect(envelope.data[8]).toMatchObject({
      rank: 7,
      model: "Lyria 3.5",
      elo: 1056,
      provider: "wavespeed",
      dotPath: "api.v3.google.lyria3p5.music",
      note: "Put the lyrics or timestamps in the prompt (1-5,000 characters; there is no lyrics field); optional reference image. One song per run at a flat price.",
      price: { unit: "generations", min: 0.1, max: 0.1 },
    });
    expect(envelope.data[9]).toMatchObject({
      rank: 8,
      model: "Lyria 3 Pro",
      elo: 1051,
      provider: "fal",
      dotPath: "falAi.lyria3.pro",
      note: "Prompt only: describe the vocals and lyrics in the prompt; there is no lyrics field.",
      price: expect.objectContaining({
        unit: "generations",
        min: 0.08,
        max: 0.08,
      }),
    });
    expect(envelope.data[10]).toMatchObject({
      rank: 8,
      model: "Lyria 3 Pro",
      elo: 1051,
      provider: "wavespeed",
      dotPath: "api.v3.google.lyria3Pro.music",
      note: "Optional reference image; describe the vocals and lyrics in the prompt (there is no lyrics field). One track per run at a flat price.",
      price: { unit: "generations", min: 0.08, max: 0.08 },
    });
    expect(envelope.data[11]).toMatchObject({
      rank: 9,
      model: "Eleven Music v2.5",
      elo: 1023,
      provider: "elevenlabs",
      dotPath: "v1.music",
      modelId: "music_v2_5",
      price: expect.objectContaining({
        unit: "seconds",
        min: 0.0025,
        max: 0.0025,
      }),
    });
    expect(envelope.data[12]).toMatchObject({
      rank: 9,
      model: "Eleven Music v2.5",
      elo: 1023,
      provider: "fal",
      dotPath: "elevenlabs.music.v2p5",
      price: { unit: "generations", min: 0.6, max: 0.6 },
    });
    expect(envelope.data[13]).toMatchObject({
      rank: 10,
      model: "Eleven Music v2",
      elo: 1007,
      provider: "elevenlabs",
      dotPath: "v1.music",
      modelId: "music_v2",
      price: expect.objectContaining({
        unit: "seconds",
        min: 0.0025,
        max: 0.0025,
      }),
    });
    expect(envelope.data[14]).toMatchObject({
      rank: 10,
      model: "Eleven Music v2",
      elo: 1007,
      provider: "fal",
      dotPath: "elevenlabs.music.v2",
      price: { unit: "generations", min: 0.6, max: 0.6 },
    });
    expect(envelope.data[15]).toMatchObject({
      rank: 10,
      model: "Eleven Music v2",
      elo: 1007,
      provider: "wavespeed",
      dotPath: "api.v3.elevenlabs.musicV2",
      note: "music_length_ms is required (3,000-600,000 ms) and billed $0.75 per started minute.",
      price: { unit: "generations", min: 0.75, max: 0.75 },
    });
  });

  it("prints music-instrumental in a table and JSON, naming the unmapped models", async () => {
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
      /^1\s+Suno v6\s+1142\s+kie\s+api\.v1\.jobs\.createTask\s+ai-music-api\/generate\s+0\.06-0\.12 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^2\s+Suno v6-mini\s+1108\s+kie\s+api\.v1\.jobs\.createTask\s+ai-music-api\/generate\s+0\.06-0\.12 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^3\s+Mureka V9\.5\s+1081\s+fal\s+mureka\.api\.generate\.instrumental\s+-\s+dynamic\s+no$/m
    );
    expect(table).toMatch(
      /^3\s+Mureka V9\.5\s+1081\s+wavespeed\s+api\.v3\.murekaAi\.murekaV9p5\.generateBgm\s+-\s+0\.225 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^4\s+Mureka V9\s+1077\s+wavespeed\s+api\.v3\.murekaAi\.murekaV9\.generateBgm\s+-\s+0\.07 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^5\s+Lyria 3 Pro\s+1075\s+fal\s+falAi\.lyria3\.pro\s+-\s+0\.08 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^5\s+Lyria 3 Pro\s+1075\s+wavespeed\s+api\.v3\.google\.lyria3Pro\.music\s+-\s+0\.08 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^6\s+Lyria 3\.5\s+1071\s+fal\s+google\.lyria3p5\s+-\s+0\.1 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^6\s+Lyria 3\.5\s+1071\s+wavespeed\s+api\.v3\.google\.lyria3p5\.music\s+-\s+0\.1 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^7\s+Eleven Music\s+1016\s+elevenlabs\s+v1\.music\s+music_v1\s+0\.0025 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^7\s+Eleven Music\s+1016\s+fal\s+falAi\.elevenlabs\.music\s+-\s+0\.6 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^7\s+Eleven Music\s+1016\s+wavespeed\s+api\.v3\.elevenlabs\.music\s+-\s+0\.01 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^8\s+Eleven Music v2\s+1007\s+elevenlabs\s+v1\.music\s+music_v2\s+0\.0025 USD\/s\s+no$/m
    );
    expect(table).toMatch(
      /^8\s+Eleven Music v2\s+1007\s+fal\s+elevenlabs\.music\.v2\s+-\s+0\.6 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^8\s+Eleven Music v2\s+1007\s+wavespeed\s+api\.v3\.elevenlabs\.musicV2\s+-\s+0\.75 USD\/generation\s+no$/m
    );
    expect(table).toMatch(
      /^10\s+MiniMax Music 2\.5\+\s+1003\s+fal\s+falAi\.minimaxMusic\.v2p5\s+-\s+0\.15 USD\/generation\s+no$/m
    );
    expect(table).toContain("not yet in apicity: Stable Audio 3 Large");
    expect(table).not.toContain("not yet in apicity: Stable Audio 3 Large,");
    expect(table).toContain(
      "Eleven Music: Set force_instrumental to true; without it the track may include vocals."
    );
    expect(table).toContain(
      "Eleven Music: Set force_instrumental to true; without it the track may include vocals. Billed per output minute, rounded up."
    );
    expect(table).toContain(
      "Eleven Music: Leave force_instrumental at its default, true (setting it to false allows vocals); billed per second via music_length_ms (5,000-300,000 ms, default 10,000 ms)."
    );
    expect(table).toContain(
      "Eleven Music v2: Set force_instrumental to true; without it the track may include vocals. Billed per output minute, rounded up."
    );
    expect(table).toContain(
      "Eleven Music v2: Set force_instrumental to true (WaveSpeed defaults it to false); music_length_ms is required (3,000-600,000 ms) and billed $0.75 per started minute."
    );
    expect(table).toContain(
      "MiniMax Music 2.5+: Set is_instrumental to true for vocal-free instrumental music (defaults to false); flat price per audio."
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
      "Suno v6",
      "Suno v6-mini",
      "Mureka V9.5",
      "Mureka V9.5",
      "Mureka V9",
      "Mureka V9",
      "Lyria 3 Pro",
      "Lyria 3 Pro",
      "Lyria 3.5",
      "Lyria 3.5",
      "Eleven Music",
      "Eleven Music",
      "Eleven Music",
      "Eleven Music v2",
      "Eleven Music v2",
      "Eleven Music v2",
      "MiniMax Music 2.5+",
    ]);
    for (const row of envelope.data) {
      expect(row.metric).toBe("elo");
      expect(row.score).toBe(row.elo);
      expect(row.note).toBeTruthy();
    }
    expect(envelope.data[1]).toMatchObject({
      rank: 2,
      model: "Suno v6-mini",
      elo: 1108,
      provider: "kie",
      dotPath: "api.v1.jobs.createTask",
      modelId: "ai-music-api/generate",
      note: 'Set input.model to "V6_MINI" and input.instrumental to true.',
    });
    expect(envelope.data[2]).toMatchObject({
      rank: 3,
      model: "Mureka V9.5",
      elo: 1081,
      provider: "fal",
      dotPath: "mureka.api.generate.instrumental",
      price: { unit: "dynamic" },
    });
    expect(envelope.data[3]).toMatchObject({
      rank: 3,
      model: "Mureka V9.5",
      elo: 1081,
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9p5.generateBgm",
      price: { unit: "generations", min: 0.225, max: 0.225 },
    });
    expect(envelope.data[5]).toMatchObject({
      rank: 4,
      model: "Mureka V9",
      elo: 1077,
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9.generateBgm",
      price: { unit: "generations", min: 0.07, max: 0.07 },
    });
    expect(envelope.data[6]).toMatchObject({
      rank: 5,
      model: "Lyria 3 Pro",
      elo: 1075,
      provider: "fal",
      dotPath: "falAi.lyria3.pro",
      note: "No instrumental switch: ask for no vocals in the prompt.",
      price: { unit: "generations", min: 0.08, max: 0.08 },
    });
    expect(envelope.data[7]).toMatchObject({
      rank: 5,
      model: "Lyria 3 Pro",
      elo: 1075,
      provider: "wavespeed",
      dotPath: "api.v3.google.lyria3Pro.music",
      note: "Optional reference image; ask for no vocals in the prompt (there is no instrumental switch). One track per run at a flat price.",
      price: { unit: "generations", min: 0.08, max: 0.08 },
    });
    expect(envelope.data[9]).toMatchObject({
      rank: 6,
      model: "Lyria 3.5",
      elo: 1071,
      provider: "wavespeed",
      dotPath: "api.v3.google.lyria3p5.music",
      note: "Request instrumental music in the prompt (1-5,000 characters; there is no instrumental switch); optional reference image. One song per run at a flat price.",
      price: { unit: "generations", min: 0.1, max: 0.1 },
    });
    expect(envelope.data[10]).toMatchObject({
      rank: 7,
      model: "Eleven Music",
      elo: 1016,
      provider: "elevenlabs",
      dotPath: "v1.music",
      modelId: "music_v1",
    });
    expect(envelope.data[11]).toMatchObject({
      rank: 7,
      model: "Eleven Music",
      elo: 1016,
      provider: "fal",
      dotPath: "falAi.elevenlabs.music",
      note: "Set force_instrumental to true; without it the track may include vocals. Billed per output minute, rounded up.",
      price: { unit: "generations", min: 0.6, max: 0.6 },
    });
    expect(envelope.data[12]).toMatchObject({
      rank: 7,
      model: "Eleven Music",
      elo: 1016,
      provider: "wavespeed",
      dotPath: "api.v3.elevenlabs.music",
      note: "Leave force_instrumental at its default, true (setting it to false allows vocals); billed per second via music_length_ms (5,000-300,000 ms, default 10,000 ms).",
      price: { unit: "seconds", min: 0.01, max: 0.01 },
    });
    expect(envelope.data[14]).toMatchObject({
      rank: 8,
      model: "Eleven Music v2",
      elo: 1007,
      provider: "fal",
      dotPath: "elevenlabs.music.v2",
      note: "Set force_instrumental to true; without it the track may include vocals. Billed per output minute, rounded up.",
      price: { unit: "generations", min: 0.6, max: 0.6 },
    });
    expect(envelope.data[15]).toMatchObject({
      rank: 8,
      model: "Eleven Music v2",
      elo: 1007,
      provider: "wavespeed",
      dotPath: "api.v3.elevenlabs.musicV2",
      note: "Set force_instrumental to true (WaveSpeed defaults it to false); music_length_ms is required (3,000-600,000 ms) and billed $0.75 per started minute.",
      price: { unit: "generations", min: 0.75, max: 0.75 },
    });
    expect(envelope.data[16]).toMatchObject({
      rank: 10,
      model: "MiniMax Music 2.5+",
      elo: 1003,
      provider: "fal",
      dotPath: "falAi.minimaxMusic.v2p5",
      note: "Set is_instrumental to true for vocal-free instrumental music (defaults to false); flat price per audio.",
      price: { unit: "generations", min: 0.15, max: 0.15 },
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
