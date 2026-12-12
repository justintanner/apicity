import { afterEach, describe, expect, it } from "vitest";
import { createElevenLabs, ElevenLabsError } from "@apicity/elevenlabs";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

// Canonical premade voice ("George") from ElevenLabs' POST /v1/text-to-speech docs.
const VOICE_ID = "JBFqnCBsd6RMkjVDRZzb";

describe("elevenlabs v1.textToSpeech", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("rejects an unknown model_id with model_not_found without billing", async () => {
    ctx = setupPolly("elevenlabs/text-to-speech-model-not-found");
    const provider = createElevenLabs({
      apiKey: process.env.ELEVENLABS_API_KEY ?? "elevenlabs-test-key",
    });

    const error = await provider.v1
      .textToSpeech(VOICE_ID, {
        text: "Hello.",
        model_id: "eleven_v4_turbo_bogus",
      })
      .then(
        () => undefined,
        (e: unknown) => e
      );

    expect(error).toBeInstanceOf(ElevenLabsError);
    const apiError = error as ElevenLabsError;
    expect(apiError.status).toBe(400);
    expect(apiError.code).toBe("model_not_found");
  });

  it("synthesizes a short prompt with eleven_v4_turbo", async () => {
    ctx = setupPolly("elevenlabs/text-to-speech-v4-turbo");
    const provider = createElevenLabs({
      apiKey: process.env.ELEVENLABS_API_KEY ?? "elevenlabs-test-key",
    });

    const audio = await provider.v1.textToSpeech(VOICE_ID, {
      text: "Hello.",
      model_id: "eleven_v4_turbo",
    });

    expect(audio).toBeInstanceOf(ArrayBuffer);
    expect(audio.byteLength).toBeGreaterThan(0);
  });
});
