import { afterEach, describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import {
  createKie,
  SunoSpeechTaskResultJsonSchema,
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

// Contract: https://docs.kie.ai/suno-api/generate-speech.md (read 2026-12-28).
// Suno Speech (ai-music-api/speech) on createTask, billed at a flat 12 credits
// ($0.06) per request across both modes and all five versions (V6_MINI, V6,
// V6_WILD, V6_1, V6_1_WILD).
//
// Recording input: spoken line "Hello." from the newest TTS precedents
// (tests/integration/kie-bytedance-seed-audio-1-5-text-to-audio.test.ts,
// tests/integration/wavespeed-google-gemini-3p8-flash-text-to-speech.test.ts,
// tests/integration/google-gemini-3-8-flash-tts.test.ts,
// tests/integration/kie-elevenlabs-text-to-speech-v4.test.ts). No written
// 2026-12-25 recording rule in AGENTS.md covers the text a voice speaks. Only
// customMode=true and script are sent — default V6_MINI, no optional model,
// tone, variety, vocalGender, backgroundMusic, or callBackUrl.
const request = {
  model: "ai-music-api/speech",
  input: {
    customMode: true,
    script: "Hello.",
  },
} satisfies MediaGenerationRequest;

describe("kie ai-music-api/speech integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it("should reject an unknown Suno Speech model id with 422 (free)", async () => {
    ctx = setupPolly("kie/suno-speech-model-not-found");

    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    // An unlisted id has no createTask guard, so KIE is what refuses it.
    const bogus = {
      ...request,
      model: "ai-music-api/speech-bogus",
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
    "should synthesize a minimal advanced-mode script with default options and poll to completion",
    { timeout: 300_000 },
    async () => {
      const recording = "kie/suno-speech";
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
      let data: Record<string, unknown> | undefined;
      // Allow at least 120 s (90 x 3 s = 270 s) for Suno Speech synthesis.
      for (let i = 0; i < 90; i++) {
        const info = await provider.get.api.v1.jobs.recordInfo(taskId);
        expect(info.code).toBe(200);
        state = info.data?.state ?? "waiting";
        if (state === "success" || state === "fail") {
          data = info.data as Record<string, unknown> | undefined;
          break;
        }
        if (getPollyMode() !== "replay" && lastExchangeWasLive(recording)) {
          await new Promise((resolve) => setTimeout(resolve, 3_000));
        }
      }

      expect(state).toBe("success");
      expect(data?.taskId).toBe(taskId);
      expect(data?.model).toBe("ai-music-api/speech");

      const params = JSON.parse(String(data?.param)) as { input: string };
      expect(JSON.parse(params.input)).toEqual(request.input);

      // Completed Suno Speech tasks return the same track envelope in both
      // JSON-encoded data.resultJson and structured data.response.
      const parsedResult = SunoSpeechTaskResultJsonSchema.parse(
        JSON.parse(String(data?.resultJson))
      );
      const parsedResponse = SunoSpeechTaskResultJsonSchema.parse(
        data?.response
      );
      expect(parsedResult.data).toHaveLength(2);
      expect(parsedResponse.data).toHaveLength(2);
      expect(parsedResponse.data.map((track) => track.id)).toEqual(
        parsedResult.data.map((track) => track.id)
      );
      for (const track of parsedResult.data) {
        expect(track.id).toBeTruthy();
        expect(track.audio_url).toMatch(/^https:\/\/.+\.mp3$/);
        expect(track.duration).toBeGreaterThan(0);
      }

      // Recorded output: two tracks (14.4 s and 19.16 s) in 20 s for a flat
      // 12 credits ($0.06; wallet 6546.93 -> 6534.93).
      expect(data?.creditsConsumed).toBe(12);
      const estimate = computeEstimate({
        provider: "kie",
        payload: request,
      });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo(0.06, 9);
      expect(estimate.usd).toBeCloseTo(
        Number(data?.creditsConsumed) * 0.005,
        9
      );
    }
  );
});
