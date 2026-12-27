import { afterEach, describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";
import {
  getPollyMode,
  lastExchangeWasLive,
  mintKieCreateTaskOtp,
  setupPolly,
  teardownPolly,
  TEST_PAYGATE_SECRET,
  type PollyContext,
} from "../harness";
import { textClipPrompt } from "../street-scene-helpers";

// https://docs.kie.ai/market/kling/v4-5-preview-text-to-video
// The 3 s minimum at 480p costs 35.4 credits. Send both fields explicitly
// since KIE would otherwise render 30 s at 1080p for this prompt.
const request = {
  model: "kling-4.5-preview/text-to-video",
  input: {
    prompt: textClipPrompt("floodStreet"),
    aspect_ratio: "9:16",
    resolution: "480p",
    duration: 3,
  },
} satisfies MediaGenerationRequest;

describe("kie kling-4.5-preview/text-to-video integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it("should reject an unknown Kling 4.5 Preview model id with 422 (free)", async () => {
    ctx = setupPolly("kie/kling-4-5-preview-text-to-video-model-not-found");

    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    // The Kling alias grammar admits a not-yet-listed task of a `-preview`
    // version, which has no createTask guard, so KIE is what refuses it.
    const bogus = {
      ...request,
      model: "kling-4.5-preview/text-to-video-bogus",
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
    "should render a street scene from text as a 3 s 480p clip and poll to completion",
    { timeout: 1_900_000 },
    async () => {
      const recording = "kie/kling-4-5-preview-text-to-video";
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
      for (let i = 0; i < 180; i++) {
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
        if (getPollyMode() !== "replay" && lastExchangeWasLive(recording))
          await new Promise((resolve) => setTimeout(resolve, 10_000));
      }

      expect(state).toBe("success");
      expect(model).toBe("kling-4.5-preview/text-to-video");
      // resultUrls holds the one rendered clip.
      const { resultUrls } = JSON.parse(resultJson) as {
        resultUrls?: string[];
      };
      expect(resultUrls).toHaveLength(1);
      expect(resultUrls![0]).toMatch(/^https:\/\//);
      // 3 s at 11.8 credits per second, and the estimate agrees.
      expect(creditsConsumed).toBeCloseTo(35.4, 5);
      const estimate = computeEstimate({ provider: "kie", payload: request });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo(creditsConsumed! * 0.005, 6);
    }
  );
});
