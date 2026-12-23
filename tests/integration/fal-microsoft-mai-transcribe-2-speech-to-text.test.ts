import { afterEach, describe, expect, it } from "vitest";
import {
  createFal,
  FalError,
  type FalMicrosoftMaiTranscribe2SpeechToTextRequest,
} from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

const DIALOG_AUDIO_URL =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/dialog.mp3";

describe("fal Microsoft MAI-Transcribe-2 speech-to-text", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // The queue keys status on the app id (microsoft/mai-transcribe-2), and a
  // request id it never issued is a 404.
  it("reads a queue request that does not exist without a paid call", async () => {
    ctx = setupPolly(
      "fal/microsoft-mai-transcribe-2-speech-to-text-status-not-found"
    );
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const err = await provider.v1.queue
      .status({
        endpoint_id: "microsoft/mai-transcribe-2",
        request_id: "00000000-0000-4000-8000-000000000001",
      })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(404);
    expect((err as FalError).body).toEqual({ status: "NOT_FOUND" });
  });

  // Minimal recording: 6 s dialog.mp3 with no optional input.
  it("transcribes dialog.mp3 with default options", async () => {
    ctx = setupPolly("fal/microsoft-mai-transcribe-2-speech-to-text");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 300000,
    });
    const payload = {
      audio_url: DIALOG_AUDIO_URL,
    } satisfies FalMicrosoftMaiTranscribe2SpeechToTextRequest;
    expect(
      provider.run.microsoft.maiTranscribe2.speechToText.schema.safeParse(
        payload
      ).success
    ).toBe(true);
    const result =
      await provider.run.microsoft.maiTranscribe2.speechToText(payload);
    expect(typeof result.text).toBe("string");
    expect(result.text.length).toBeGreaterThan(0);
    expect(typeof result.duration).toBe("number");
    expect(result.duration).toBeGreaterThan(0);
    expect(Array.isArray(result.segments)).toBe(true);
    expect(result.segments.length).toBeGreaterThan(0);
    expect(result.segments[0].text.length).toBeGreaterThan(0);
    expect(typeof result.segments[0].start).toBe("number");
    expect(typeof result.segments[0].end).toBe("number");
    expect(typeof result.segments[0].language).toBe("string");
  }, 300000);
});
