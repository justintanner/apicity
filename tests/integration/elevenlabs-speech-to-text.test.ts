import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createElevenLabs, ElevenLabsError } from "@apicity/elevenlabs";
import type { ElevenLabsTranscript } from "@apicity/elevenlabs";

describe("elevenlabs v1.speechToText", () => {
  let ctx: PollyContext;

  beforeEach(() => {
    ctx = setupPolly("elevenlabs/speech-to-text");
  });

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("transcribes an mp3 file with scribe_v2 and returns words", async () => {
    const mp3Path = resolve(__dirname, "../fixtures/tone.mp3");
    const file = new Blob([readFileSync(mp3Path)], { type: "audio/mp3" });

    const provider = createElevenLabs({
      apiKey: process.env.ELEVENLABS_API_KEY ?? "elevenlabs-test-key",
    });

    const result = (await provider.v1.speechToText({
      file,
      model_id: "scribe_v2",
      language_code: "eng",
      tag_audio_events: true,
    })) as ElevenLabsTranscript;

    expect(typeof result.text).toBe("string");
    expect(result.language_code).toBe("eng");
    expect(Array.isArray(result.words)).toBe(true);
  });
});

describe("elevenlabs v1.speechToText scribe_v3", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("rejects an unknown Scribe model_id without billing", async () => {
    ctx = setupPolly("elevenlabs/speech-to-text-model-not-found");
    const mp3Path = resolve(__dirname, "../fixtures/tone.mp3");
    const file = new Blob([readFileSync(mp3Path)], { type: "audio/mp3" });
    const provider = createElevenLabs({
      apiKey: process.env.ELEVENLABS_API_KEY ?? "elevenlabs-test-key",
    });

    const error = await provider.v1
      .speechToText({ file, model_id: "scribe_v3_bogus" })
      .then(
        () => undefined,
        (e: unknown) => e
      );

    expect(error).toBeInstanceOf(ElevenLabsError);
    const apiError = error as ElevenLabsError;
    expect(apiError.status).toBe(400);
    expect(apiError.code).toBe("invalid_model_id");
    // Upstream names the ids it serves; scribe_v3 is among them.
    expect(apiError.message).toContain("'scribe_v3'");
  });

  it("transcribes speech with scribe_v3, numbers_format, and a secondary language", async () => {
    ctx = setupPolly("elevenlabs/speech-to-text-scribe-v3");
    const mp3Path = resolve(__dirname, "../fixtures/dialog.mp3");
    const file = new Blob([readFileSync(mp3Path)], { type: "audio/mpeg" });
    const provider = createElevenLabs({
      apiKey: process.env.ELEVENLABS_API_KEY ?? "elevenlabs-test-key",
    });

    const result = (await provider.v1.speechToText({
      file,
      model_id: "scribe_v3",
      language_code: "eng",
      secondary_language_codes: ["spa"],
      numbers_format: "digits",
    })) as ElevenLabsTranscript;

    expect(result.text).toMatch(/welcome to the meeting/i);
    expect(result.language_code).toBe("eng");
    expect(Array.isArray(result.words)).toBe(true);
    expect(result.words.length).toBeGreaterThan(0);
  });

  it("rejects an unknown multichannel_output_style without billing", async () => {
    ctx = setupPolly("elevenlabs/speech-to-text-multichannel-style-invalid");
    const mp3Path = resolve(__dirname, "../fixtures/tone.mp3");
    const file = new Blob([readFileSync(mp3Path)], { type: "audio/mp3" });
    const provider = createElevenLabs({
      apiKey: process.env.ELEVENLABS_API_KEY ?? "elevenlabs-test-key",
    });

    const error = await provider.v1
      .speechToText({
        file,
        model_id: "scribe_v3",
        use_multi_channel: true,
        multichannel_output_style: "bogus" as "combined",
      })
      .then(
        () => undefined,
        (e: unknown) => e
      );

    expect(error).toBeInstanceOf(ElevenLabsError);
    const apiError = error as ElevenLabsError;
    expect(apiError.status).toBe(422);
    // Upstream names the values it takes.
    expect(JSON.stringify(apiError.body)).toContain("'separate' or 'combined'");
  });

  it("returns an edited transcript with scribe_v3 and infers speaker names", async () => {
    ctx = setupPolly("elevenlabs/speech-to-text-scribe-v3-transcript-edit");
    const mp3Path = resolve(__dirname, "../fixtures/dialog.mp3");
    const file = new Blob([readFileSync(mp3Path)], { type: "audio/mpeg" });
    const provider = createElevenLabs({
      apiKey: process.env.ELEVENLABS_API_KEY ?? "elevenlabs-test-key",
    });

    const result = (await provider.v1.speechToText({
      file,
      model_id: "scribe_v3",
      language_code: "eng",
      diarize: true,
      infer_speaker_names: true,
      transcript_edit: "Replace the word meeting with the word workshop.",
    })) as ElevenLabsTranscript;

    expect(result.text).toMatch(/welcome to the meeting/i);
    const edit = result.edited_transcript;
    if (edit?.kind !== "transcript") throw new Error(JSON.stringify(edit));
    expect(edit.edited_text).toMatch(/welcome to the workshop/i);
    // Upstream repeats the edited text in `text`; the original stays on top.
    expect(edit.text).toBe(edit.edited_text);
    // The clip names nobody, so the map comes back empty.
    expect(result.speaker_names).toEqual({});
  });
});
