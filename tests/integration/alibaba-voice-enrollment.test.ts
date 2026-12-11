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
});
