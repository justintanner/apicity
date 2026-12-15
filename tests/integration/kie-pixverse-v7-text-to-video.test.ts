import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  teardownPolly,
  getPollyMode,
  mintKieCreateTaskOtp,
  TEST_PAYGATE_SECRET,
  type PollyContext,
} from "../harness";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";

// Contract: https://docs.kie.ai/market/pixverse/v7-text-to-video
// (read 2026-12-15). PixVerse V7 on createTask, billed per second of output
// by quality; generated audio adds no charge.
describe("kie pixverse-v7/text-to-video integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should reject an unknown PixVerse V7 model id with 422 (free)", async () => {
    ctx = setupPolly("kie/pixverse-v7-text-to-video-model-not-found");

    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    // The kie PixVerse alias grammar admits a not-yet-listed id, which has no
    // createTask guard, so it reaches KIE, which refuses it without a charge.
    const request = {
      model: "pixverse-v7/text-to-video-bogus",
      input: {
        prompt: "A paper boat on a pond.",
        quality: "480p",
        duration: 3,
      },
    } as unknown as MediaGenerationRequest;
    const task = await provider.post.api.v1.jobs.createTask(
      request,
      mintKieCreateTaskOtp(request)
    );

    expect(task.code).toBe(422);
    expect(task.msg).toMatch(/not supported/i);
    expect(task.data?.taskId).toBeFalsy();
  });

  it(
    "should render a 3 s 480p clip and poll to completion",
    { timeout: 1_500_000 },
    async () => {
      ctx = setupPolly("kie/pixverse-v7-text-to-video");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      // The cheapest cell: 480p at the 3 s minimum, nothing optional, so KIE
      // applies its own aspect_ratio (16:9) and generate_audio_switch (true)
      // defaults. 3 s x 7.2 credits = 21.6 credits ($0.108).
      const request = {
        model: "pixverse-v7/text-to-video",
        input: {
          prompt:
            "A paper boat drifts across a calm pond at sunrise, the camera slowly pushing in.",
          quality: "480p",
          duration: 3,
        },
      } satisfies MediaGenerationRequest;
      const task = await provider.post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      );

      expect(task.code).toBe(200);
      expect(task.data?.taskId).toBeTruthy();

      const taskId = task.data!.taskId!;
      const pollDelay = getPollyMode() === "replay" ? 0 : 5_000;
      let state = "waiting";
      let resultJson = "";
      let creditsConsumed: number | undefined;
      let model: string | undefined;
      for (let i = 0; i < 240; i++) {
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
        if (pollDelay)
          await new Promise((resolve) => setTimeout(resolve, pollDelay));
      }

      expect(state).toBe("success");
      expect(model).toBe("pixverse-v7/text-to-video");
      // resultUrls holds the one rendered clip.
      const parsed = JSON.parse(resultJson) as { resultUrls?: string[] };
      expect(parsed.resultUrls).toHaveLength(1);
      expect(parsed.resultUrls![0]).toMatch(/^https?:\/\//);
      // 3 s at 480p: 7.2 credits per second.
      expect(creditsConsumed).toBeCloseTo(21.6, 5);
    }
  );
});
