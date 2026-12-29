import { afterEach, describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import {
  BytedanceSeedAudio15TextToAudioTaskResultJsonSchema,
  createKie,
  type MediaGenerationRequest,
} from "@apicity/kie";
import {
  getPollyMode,
  lastExchangeWasLive,
  mintKieCreateTaskOtp,
  setupPolly,
  teardownPolly,
  TEST_PAYGATE_SECRET,
  type PollyContext,
} from "../harness";

// Contract: https://docs.kie.ai/market/bytedance/seed-audio-1-5-text-to-audio.md
// (read 2026-12-28). Seed Audio 1.5 Text to Audio (ByteDance) on createTask,
// billed at 0.45 credits ($0.00225) per actual output audio second (to 0.01
// credit).
//
// Recording input: spoken line "Hello." from the newest TTS precedents
// (tests/integration/wavespeed-google-gemini-3p8-flash-text-to-speech.test.ts,
// tests/integration/google-gemini-3-8-flash-tts.test.ts,
// tests/integration/kie-elevenlabs-text-to-speech-v4.test.ts), wrapped in
// KIE's documented quoted-speech speaker cue (`A narrator says: "Hello."`).
// No written 2026-12-25 recording rule in AGENTS.md covers the text a voice
// speaks. Only the required prompt is sent — no optional reference_audio_urls,
// reference_image_url, output_format or callBackUrl.
const request = {
  model: "bytedance/seed-audio-1-5-text-to-audio",
  input: {
    prompt: 'A narrator says: "Hello."',
  },
} satisfies MediaGenerationRequest;

describe("kie bytedance/seed-audio-1-5-text-to-audio integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it("should reject an unknown ByteDance Seed Audio model id with 422 (free)", async () => {
    ctx = setupPolly(
      "kie/bytedance-seed-audio-1-5-text-to-audio-model-not-found"
    );

    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    // An unlisted id has no createTask guard, so KIE is what refuses it.
    const bogus = {
      ...request,
      model: "bytedance/seed-audio-1-5-text-to-audio-bogus",
    } as unknown as MediaGenerationRequest;
    const task = await provider.post.api.v1.jobs.createTask(
      bogus,
      mintKieCreateTaskOtp(bogus)
    );

    expect(task.code).toBe(422);
    expect(task.msg).toMatch(/not supported/i);
    expect(task.data?.taskId).toBeFalsy();
  });

  it(
    "should synthesize a minimal quoted line with default options and poll to completion",
    { timeout: 300_000 },
    async () => {
      const recording = "kie/bytedance-seed-audio-1-5-text-to-audio";
      ctx = setupPolly(recording);

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      const task = await provider.post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      );

      expect(task.code).toBe(200);
      expect(task.data?.taskId).toBeTruthy();

      const taskId = task.data!.taskId!;
      let state = "waiting";
      let model: string | undefined;
      let resultJson = "";
      let creditsConsumed: number | undefined;
      // Docs: P50 35 s / P90 64 s, allow at least 180 s for polling.
      for (let i = 0; i < 90; i++) {
        const info = await provider.get.api.v1.jobs.recordInfo(taskId);
        state = info.data?.state ?? "waiting";
        if (state === "success" || state === "fail") {
          expect(info.data?.taskId).toBe(taskId);
          model = info.data?.model;
          resultJson = info.data?.resultJson ?? "";
          creditsConsumed = (
            info.data as { creditsConsumed?: number } | undefined
          )?.creditsConsumed;
          break;
        }
        if (getPollyMode() !== "replay" && lastExchangeWasLive(recording)) {
          await new Promise((resolve) => setTimeout(resolve, 3_000));
        }
      }

      expect(state).toBe("success");
      expect(model).toBe("bytedance/seed-audio-1-5-text-to-audio");

      const parsed = BytedanceSeedAudio15TextToAudioTaskResultJsonSchema.parse(
        JSON.parse(resultJson)
      );
      expect(parsed.resultUrls).toHaveLength(1);
      expect(parsed.resultUrls[0]).toMatch(/^https:\/\/.+\.mp3$/);

      // Recorded output: 20 MPEG-1 Layer III frames at 44.1 kHz (~0.49 s
      // audio; 0.5224 s frame container) at 0.45 credits/s = 0.22 credits
      // ($0.0011; wallet 6571.15 -> 6570.93).
      expect(creditsConsumed).toBeCloseTo(0.22, 5);
      const estimate = computeEstimate({
        provider: "kie",
        payload: request,
        costHints: { durationSeconds: 0.49 },
      });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo(0.49 * 0.00225, 9);
      expect(estimate.usd).toBeCloseTo(creditsConsumed! * 0.005, 5);
    }
  );
});
