import { describe, expect, it, vi } from "vitest";

import { createXai } from "../../packages/provider/xai/src/xai";
import {
  XaiError,
  type XaiSttResponse,
} from "../../packages/provider/xai/src/types";
import {
  XAI_GROK_VOICE_TRANSCRIBE_2_0,
  XaiSttRequestSchema,
} from "../../packages/provider/xai/src/zod";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("XaiSttRequestSchema", () => {
  const sampleFile = new Blob(["audio"], { type: "audio/mpeg" });

  it("accepts minimal file-only and url-only requests", () => {
    expect(XaiSttRequestSchema.safeParse({ file: sampleFile }).success).toBe(
      true
    );
    expect(
      XaiSttRequestSchema.safeParse({
        url: "https://example.com/audio.mp3",
      }).success
    ).toBe(true);
  });

  it("accepts all documented grok-voice-transcribe-2.0 REST fields", () => {
    const result = XaiSttRequestSchema.safeParse({
      file: sampleFile,
      filename: "meeting.mp3",
      model: XAI_GROK_VOICE_TRANSCRIBE_2_0,
      audio_format: "pcm",
      sample_rate: 16000,
      language: "en",
      format: true,
      multichannel: true,
      channels: 2,
      diarize: true,
      keyterm: ["Understand The Universe", "xAI"],
      filler_words: false,
      vad_threshold: 0.5,
      redact: ["pii", "pci"],
      show_redacted_text: true,
    });
    expect(result.success).toBe(true);
  });

  it("accepts a single redact group or entity string", () => {
    expect(
      XaiSttRequestSchema.safeParse({
        file: sampleFile,
        redact: "pii",
      }).success
    ).toBe(true);
  });

  it("rejects requests with neither file nor url", () => {
    const result = XaiSttRequestSchema.safeParse({
      model: XAI_GROK_VOICE_TRANSCRIBE_2_0,
      language: "en",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Either file or url is required"
    );
  });

  it.each([
    ["empty model", { file: sampleFile, model: "" }],
    ["invalid audio_format", { file: sampleFile, audio_format: "wma" }],
    ["unsupported sample_rate", { file: sampleFile, sample_rate: 12000 }],
    ["channels below 2", { file: sampleFile, channels: 1 }],
    ["channels above 8", { file: sampleFile, channels: 9 }],
    ["non-boolean format", { file: sampleFile, format: "true" }],
    ["non-boolean diarize", { file: sampleFile, diarize: 1 }],
    ["non-boolean multichannel", { file: sampleFile, multichannel: "yes" }],
    [
      "non-boolean show_redacted_text",
      { file: sampleFile, show_redacted_text: "true" },
    ],
    [
      "keyterm with >100 items",
      {
        file: sampleFile,
        keyterm: Array.from({ length: 101 }, (_, i) => `term-${i}`),
      },
    ],
    ["keyterm item >50 chars", { file: sampleFile, keyterm: ["a".repeat(51)] }],
    ["empty keyterm item", { file: sampleFile, keyterm: [""] }],
    ["vad_threshold < 0", { file: sampleFile, vad_threshold: -0.1 }],
    ["vad_threshold > 1", { file: sampleFile, vad_threshold: 1.1 }],
    ["empty redact string", { file: sampleFile, redact: "" }],
    ["empty redact array item", { file: sampleFile, redact: ["pii", ""] }],
  ])("rejects %s", (_label, payload) => {
    expect(XaiSttRequestSchema.safeParse(payload).success).toBe(false);
  });
});

describe("xAI post.v1.stt multipart serialization", () => {
  it("appends option fields before file and repeats keyterm/redact entries", async () => {
    const responseBody: XaiSttResponse = {
      text: "Hi, my name is [NAME_1].",
      language: "en",
      duration: 3.45,
      words: [
        { text: "Hi,", start: 0.12, end: 0.34, speaker: 0 },
        {
          text: "[NAME_1]",
          start: 1.08,
          end: 1.42,
          speaker: 0,
          redacted_text: "Alice",
        },
      ],
      channels: [
        {
          index: 0,
          language: "en",
          text: "Hi, my name is [NAME_1].",
          words: [{ text: "Hi,", start: 0.12, end: 0.34, speaker: 0 }],
        },
      ],
    };
    const mockFetch = vi.fn().mockResolvedValueOnce(jsonResponse(responseBody));
    const provider = createXai({ apiKey: "xai-test", fetch: mockFetch });
    const file = new Blob(["audio-bytes"], { type: "audio/mpeg" });

    const res = await provider.post.v1.stt({
      file,
      filename: "call.mp3",
      model: XAI_GROK_VOICE_TRANSCRIBE_2_0,
      audio_format: "mp3",
      sample_rate: 16000,
      language: "en",
      format: true,
      multichannel: true,
      channels: 2,
      diarize: true,
      keyterm: ["Understand The Universe", "Grok"],
      filler_words: false,
      vad_threshold: 0.25,
      redact: ["pii", "pci"],
      show_redacted_text: true,
    });

    expect(res).toEqual(responseBody);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.x.ai/v1/stt");
    expect(init.method).toBe("POST");
    expect(init.body).toBeInstanceOf(FormData);

    const entries = [...(init.body as FormData).entries()];
    // xAI requires `file` to be the last field in the multipart form.
    expect(entries[entries.length - 1]?.[0]).toBe("file");
    const pairs = entries.map(([k, v]) => [
      k,
      typeof v === "string" ? v : v.name,
    ]);
    expect(pairs).toEqual([
      ["model", "grok-voice-transcribe-2.0"],
      ["audio_format", "mp3"],
      ["sample_rate", "16000"],
      ["language", "en"],
      ["format", "true"],
      ["multichannel", "true"],
      ["channels", "2"],
      ["diarize", "true"],
      ["keyterm", "Understand The Universe"],
      ["keyterm", "Grok"],
      ["filler_words", "false"],
      ["vad_threshold", "0.25"],
      ["redact", "pii"],
      ["redact", "pci"],
      ["show_redacted_text", "true"],
      ["file", "call.mp3"],
    ]);
  });

  it("supports url-only transcription and single-string redact", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ text: "hello", duration: 1.0 }));
    const provider = createXai({ apiKey: "xai-test", fetch: mockFetch });

    await provider.post.v1.stt({
      url: "https://example.com/clip.wav",
      model: XAI_GROK_VOICE_TRANSCRIBE_2_0,
      redact: "pii",
    });

    const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    const entries = [...(init.body as FormData).entries()];
    expect(entries).toEqual([
      ["url", "https://example.com/clip.wav"],
      ["model", "grok-voice-transcribe-2.0"],
      ["redact", "pii"],
    ]);
  });

  it("throws XaiError 400 before fetch when both file and url are omitted", async () => {
    const mockFetch = vi.fn();
    const provider = createXai({ apiKey: "xai-test", fetch: mockFetch });

    await expect(
      provider.post.v1.stt({ model: XAI_GROK_VOICE_TRANSCRIBE_2_0 })
    ).rejects.toMatchObject({
      name: "XaiError",
      status: 400,
      message: "Either file or url is required",
    });
    expect(mockFetch).not.toHaveBeenCalled();
    expect(new XaiError("Either file or url is required", 400)).toBeInstanceOf(
      Error
    );
  });
});
