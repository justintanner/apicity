import { afterEach, describe, expect, it } from "vitest";
import { createElevenLabs, ElevenLabsError } from "@apicity/elevenlabs";
import {
  setupPolly,
  setupPollyWithPersistScrubber,
  teardownPolly,
  type PersistedHarRecording,
  type PollyContext,
} from "../harness";

function scrubClientSecret(recording: PersistedHarRecording): void {
  const text = recording.response?.content?.text;
  if (typeof text !== "string") return;
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (typeof parsed.value === "string") {
      parsed.value = "ek_redacted_client_secret";
      recording.response!.content!.text = JSON.stringify(parsed);
    }
  } catch {
    // leave non-JSON bodies untouched
  }
}

describe("ElevenLabs ConvAI Realtime client secrets", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("creates an ephemeral client secret for eleven_realtime_v1_max", async () => {
    ctx = setupPollyWithPersistScrubber(
      "elevenlabs/convai-realtime-client-secrets",
      scrubClientSecret
    );
    const provider = createElevenLabs({
      apiKey: process.env.ELEVENLABS_API_KEY ?? "elevenlabs-test-key",
    });

    const req = {
      session: {
        type: "realtime" as const,
        model: "eleven_realtime_v1_max" as const,
        instructions: "Reply with one word.",
        output_modalities: ["audio"],
        audio: {
          input: {
            format: { type: "audio/pcm" as const, rate: 24000 },
            turn_detection: {
              type: "semantic_vad" as const,
              eagerness: "medium" as const,
            },
          },
          output: {
            format: { type: "audio/pcm" as const },
            voice: "brian",
          },
        },
        max_duration_seconds: 60,
      },
      expires_after: {
        anchor: "created_at" as const,
        seconds: 60,
      },
    };

    expect(
      provider.post.v1.convai.realtime.clientSecrets.schema.safeParse(req)
        .success
    ).toBe(true);

    const result = await provider.post.v1.convai.realtime.clientSecrets(req);

    expect(result.value).toMatch(/^ek_/);
    expect(typeof result.expires_at).toBe("number");
    expect(result.expires_at).toBeGreaterThan(0);
    expect(result.session?.type).toBe("realtime");
    expect(result.session?.model).toBe("eleven_realtime_v1_max");
    expect(result.session?.audio?.output?.voice).toBe("brian");
  });

  it("rejects an unknown realtime model with 422", async () => {
    ctx = setupPolly("elevenlabs/convai-realtime-client-secrets-not-found");
    const provider = createElevenLabs({
      apiKey: process.env.ELEVENLABS_API_KEY ?? "elevenlabs-test-key",
    });

    const req = {
      session: { model: "eleven_realtime_v99_bogus" },
    };

    // The local alias grammar refuses the bogus id; the provider still sends it.
    expect(
      provider.post.v1.convai.realtime.clientSecrets.schema.safeParse(req)
        .success
    ).toBe(false);

    const error = await provider.post.v1.convai.realtime
      .clientSecrets(req)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ElevenLabsError);
    expect((error as ElevenLabsError).status).toBe(422);
    expect((error as ElevenLabsError).message).toContain(
      "eleven_realtime_v1_max"
    );
  });
});
