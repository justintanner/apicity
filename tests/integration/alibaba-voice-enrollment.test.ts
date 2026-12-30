import { afterEach, describe, expect, it } from "vitest";
import { AlibabaError, createAlibaba } from "@apicity/alibaba";
import {
  lastExchangeWasLive,
  setupPolly,
  teardownPolly,
  type PollyContext,
} from "../harness";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Alibaba's own sample from the voice-cloning guide: mono 24 kHz 16-bit WAV,
// 12.9 s of single-speaker English reading.
const REFERENCE_AUDIO =
  "https://g-adoc.alcasset.com/media/maas_docs/sfm/en/audios/6a4b3c2d1e0f9198.wav";

const RECORDING_CLONE = "alibaba/qwen-audio-3-1-tts-plus-voice-clone";
const RECORDING_CLONE_FLASH = "alibaba/qwen-audio-3-1-tts-flash-voice-clone";
const RECORDING_CLONE_V4 = "alibaba/qwen-audio-4-tts-voice-clone";

describe("alibaba voice enrollment (Qwen-Audio-TTS voice cloning) integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("lists the account's custom voices for a prefix", async () => {
    ctx = setupPolly("alibaba/voice-enrollment-basic");

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });

    const listed = await provider.post.api.v1.services.audio.tts.customization({
      model: "voice-enrollment",
      input: { action: "list_voice", prefix: "apicity", page_size: 10 },
    });

    expect(listed.request_id).toBeTruthy();
    expect(Array.isArray(listed.output.voice_list)).toBe(true);
    expect(typeof listed.output.total_count).toBe("number");
  });

  it("rejects a query for an unknown voice id", async () => {
    ctx = setupPolly("alibaba/voice-enrollment-not-found");

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });

    const error = await provider.post.api.v1.services.audio.tts
      .customization({
        model: "voice-enrollment",
        input: {
          action: "query_voice",
          voice_id: "qwen-audio-3.1-tts-plus-apicity-bogus",
        },
      })
      .then(
        () => undefined,
        (e: unknown) => e
      );

    expect(error).toBeInstanceOf(AlibabaError);
    const apiError = error as AlibabaError;
    expect(apiError.status).toBe(400);
    expect(apiError.code).toBe("BadRequest.ResourceNotExist");
  });

  it("clones a voice, synthesizes with it, and deletes it", async () => {
    ctx = setupPolly(RECORDING_CLONE);

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });
    const customization = provider.post.api.v1.services.audio.tts.customization;

    const created = await customization({
      model: "voice-enrollment",
      input: {
        action: "create_voice",
        target_model: "qwen-audio-3.1-tts-plus",
        prefix: "apicity",
        audio: REFERENCE_AUDIO,
        language_hints: ["en"],
      },
    });
    const voiceId = created.output.voice_id;
    expect(voiceId).toMatch(/^qwen-audio-3\.1-tts-plus-apicity-/);
    if (voiceId === undefined) throw new Error("create_voice returned no id");

    let status = "DEPLOYING";
    for (let attempt = 0; attempt < 30 && status === "DEPLOYING"; attempt++) {
      if (attempt > 0 && lastExchangeWasLive(RECORDING_CLONE)) {
        await sleep(2000);
      }
      const details = await customization({
        model: "voice-enrollment",
        input: { action: "query_voice", voice_id: voiceId },
      });
      status = details.output.status ?? "DEPLOYING";
    }
    expect(status).toBe("OK");

    // The one billed call: synthesis with the cloned voice bills its
    // characters at the target model's rate.
    const speech =
      await provider.post.api.v1.services.audio.tts.speechSynthesizer({
        model: "qwen-audio-3.1-tts-plus",
        input: { text: "Hello.", voice: voiceId },
      });
    expect(speech.output.finish_reason).toBe("stop");
    expect(speech.output.audio?.url).toMatch(/^https?:\/\//);
    expect(speech.usage?.characters).toBe(6);

    // Free; keeps the account's 1,000-voice quota from filling.
    const deleted = await customization({
      model: "voice-enrollment",
      input: { action: "delete_voice", voice_id: voiceId },
    });
    expect(deleted.request_id).toBeTruthy();
    expect(deleted.output).toEqual({});
  }, 180_000);

  it("clones a voice for qwen-audio-3.1-tts-flash, synthesizes with it (token-billed), and deletes it", async () => {
    ctx = setupPolly(RECORDING_CLONE_FLASH);

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });
    const customization = provider.post.api.v1.services.audio.tts.customization;

    const created = await customization({
      model: "voice-enrollment",
      input: {
        action: "create_voice",
        target_model: "qwen-audio-3.1-tts-flash",
        prefix: "apicity",
        audio: REFERENCE_AUDIO,
        language_hints: ["en"],
      },
    });
    const voiceId = created.output.voice_id;
    expect(voiceId).toMatch(/^qwen-audio-3\.1-tts-flash-apicity-/);
    if (voiceId === undefined) throw new Error("create_voice returned no id");

    let status = "DEPLOYING";
    for (let attempt = 0; attempt < 30 && status === "DEPLOYING"; attempt++) {
      if (attempt > 0 && lastExchangeWasLive(RECORDING_CLONE_FLASH)) {
        await sleep(2000);
      }
      const details = await customization({
        model: "voice-enrollment",
        input: { action: "query_voice", voice_id: voiceId },
      });
      status = details.output.status ?? "DEPLOYING";
    }

    // The one billed call: qwen-audio-3.1-tts-flash bills input and output
    // tokens rather than input characters.
    const speech =
      status === "OK"
        ? await provider.post.api.v1.services.audio.tts.speechSynthesizer({
            model: "qwen-audio-3.1-tts-flash",
            input: { text: "Hello.", voice: voiceId },
          })
        : undefined;

    // Free; keeps the account's 1,000-voice quota from filling.
    const deleted = await customization({
      model: "voice-enrollment",
      input: { action: "delete_voice", voice_id: voiceId },
    });

    expect(status).toBe("OK");
    expect(speech?.request_id).toBeTruthy();
    expect(speech?.output.finish_reason).toBe("stop");
    expect(speech?.output.audio?.url).toMatch(/^https?:\/\//);
    expect(speech?.usage?.input_tokens).toBeGreaterThan(0);
    expect(speech?.usage?.output_tokens).toBeGreaterThan(0);
    expect(speech?.usage?.total_tokens).toBe(
      (speech?.usage?.input_tokens ?? 0) + (speech?.usage?.output_tokens ?? 0)
    );
    expect(deleted.request_id).toBeTruthy();
    expect(deleted.output).toEqual({});
  }, 180_000);

  it("clones a voice for qwen-audio-4-tts, synthesizes with it, and deletes it", async () => {
    ctx = setupPolly(RECORDING_CLONE_V4);

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });
    const customization = provider.post.api.v1.services.audio.tts.customization;

    const created = await customization({
      model: "voice-enrollment",
      input: {
        action: "create_voice",
        target_model: "qwen-audio-4-tts",
        prefix: "apicity",
        audio: REFERENCE_AUDIO,
        language_hints: ["en"],
      },
    });
    const voiceId = created.output.voice_id;
    expect(voiceId).toMatch(/^qwen-audio-4-tts-apicity-/);
    if (voiceId === undefined) throw new Error("create_voice returned no id");

    let status = "DEPLOYING";
    for (let attempt = 0; attempt < 30 && status === "DEPLOYING"; attempt++) {
      if (attempt > 0 && lastExchangeWasLive(RECORDING_CLONE_V4)) {
        await sleep(2000);
      }
      const details = await customization({
        model: "voice-enrollment",
        input: { action: "query_voice", voice_id: voiceId },
      });
      status = details.output.status ?? "DEPLOYING";
    }

    // The one billed call: qwen-audio-4-tts bills input characters.
    const speech =
      status === "OK"
        ? await provider.post.api.v1.services.audio.tts.speechSynthesizer({
            model: "qwen-audio-4-tts",
            input: { text: "Hello from Apicity.", voice: voiceId },
          })
        : undefined;

    // Free; keeps the account's 1,000-voice quota from filling.
    const deleted = await customization({
      model: "voice-enrollment",
      input: { action: "delete_voice", voice_id: voiceId },
    });

    expect(status).toBe("OK");
    expect(speech?.request_id).toBeTruthy();
    expect(speech?.output.finish_reason).toBe("stop");
    expect(speech?.output.audio?.url).toMatch(/^https?:\/\//);
    expect(speech?.usage?.characters).toBe(19);
    expect(deleted.request_id).toBeTruthy();
    expect(deleted.output).toEqual({});
  }, 180_000);
});
