import { afterEach, describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import {
  createKie,
  NvidiaNemotron35TranscribeTaskResultJsonSchema,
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

// Contract: https://docs.kie.ai/market/nvidia/nemotron-3-5-transcribe.md
// (read 2026-12-28). Nemotron 3.5 Transcribe (NVIDIA) on createTask, billed at
// 0.005 credits ($0.000025) per decoded input second (0.3 credits / $0.0015
// per minute in the pricing feed), all features included.
//
// Recording input: commit-pinned tests/fixtures/dialog.mp3 (~5.952 s decoded
// speech), matching tests/integration/fal-microsoft-mai-transcribe-2-speech-to-text.test.ts
// (no written 2026-12-25 recording rule covers STT speech samples). Only the
// required audio_url is sent — no optional timestamps, target_language or
// callBackUrl.
const DIALOG_AUDIO_URL =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/dialog.mp3";

const request = {
  model: "nvidia/nemotron-3-5-transcribe",
  input: {
    audio_url: DIALOG_AUDIO_URL,
  },
} satisfies MediaGenerationRequest;

describe("kie nvidia/nemotron-3-5-transcribe integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it("should reject an unknown NVIDIA model id with 422 (free)", async () => {
    ctx = setupPolly("kie/nvidia-nemotron-3-5-transcribe-model-not-found");

    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    // An unlisted id has no createTask guard, so KIE is what refuses it.
    const bogus = {
      ...request,
      model: "nvidia/nemotron-3-5-transcribe-bogus",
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
    "should transcribe dialog.mp3 with default options and poll to completion",
    { timeout: 180_000 },
    async () => {
      const recording = "kie/nvidia-nemotron-3-5-transcribe";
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
      // Docs: P50 2 s / P90 7 s, allow at least 120 s for polling.
      for (let i = 0; i < 75; i++) {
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
          await new Promise((resolve) => setTimeout(resolve, 2_000));
        }
      }

      expect(state).toBe("success");
      expect(model).toBe("nvidia/nemotron-3-5-transcribe");

      // Succeeds with resultObject and no resultUrls required.
      const parsed = NvidiaNemotron35TranscribeTaskResultJsonSchema.parse(
        JSON.parse(resultJson)
      );
      expect(parsed.resultObject.text).toMatch(/welcome to the meeting/i);
      expect(parsed.resultObject.duration).toBeCloseTo(5.95, 2);
      expect(parsed.resultObject.url).toMatch(/^https:\/\//);
      expect(parsed.resultObject.expires_at.length).toBeGreaterThan(0);

      // 5.95 s at 0.005 credits/s = 0.02975 credits ($0.00014875), billed as
      // 0.03 credits ($0.00015) on completion (wallet 7180.18 -> 7180.15).
      expect(creditsConsumed).toBeCloseTo(0.03, 5);
      const estimate = computeEstimate({
        provider: "kie",
        payload: request,
        costHints: { durationSeconds: parsed.resultObject.duration },
      });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo(5.95 * 0.000025, 9);
      expect(estimate.usd).toBeCloseTo(creditsConsumed! * 0.005, 5);
    }
  );
});
