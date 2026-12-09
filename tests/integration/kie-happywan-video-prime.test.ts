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
import { HappyWanVideoPrimeRequestSchema } from "@apicity/kie/zod";
import { scaleTimeout } from "../time-scale";

// ac-6l0ej0: one paid generation under the operator's standing KIE
// pre-approval (2026-11-19). The minimal request: prompt only, 480P and 2 s
// (the defaults are 1080P and -1, a model-picked length), with the docs
// example's explicit 16:9 and audio. Expected: 2 x 13.6 credits = 27.2
// credits (0.136 USD) on the 480P output-video row.
describe("kie happywan/video-prime integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it(
    "creates a 2 s 480P text-to-video task and polls to a successful video",
    { timeout: scaleTimeout(1_900_000) },
    async () => {
      ctx = setupPolly("kie/happywan-video-prime");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      const request = {
        model: "happywan/video-prime",
        input: {
          prompt: "A small sailboat glides across a calm bay at sunrise",
          resolution: "480P",
          aspect_ratio: "16:9",
          duration: 2,
          audio: true,
        },
      } satisfies MediaGenerationRequest;
      const task = await provider.post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      );

      expect(task.code).toBe(200);
      expect(task.data?.taskId).toBeTruthy();

      const taskId = task.data!.taskId!;
      const pollDelay = getPollyMode() === "replay" ? 0 : 10_000;
      let state = "waiting";
      let resultJson: string | undefined;
      let creditsConsumed: number | undefined;

      for (let i = 0; i < 180; i++) {
        const info = await provider.get.api.v1.jobs.recordInfo(taskId);
        state = info.data?.state ?? "waiting";
        if (state === "success" || state === "fail") {
          expect(info.data?.taskId).toBe(taskId);
          resultJson = info.data?.resultJson;
          creditsConsumed = (
            info.data as { creditsConsumed?: number } | undefined
          )?.creditsConsumed;
          break;
        }
        if (pollDelay)
          await new Promise((resolve) => setTimeout(resolve, pollDelay));
      }

      expect(state).toBe("success");
      const result = JSON.parse(resultJson!) as { resultUrls?: string[] };
      expect(result.resultUrls).toBeInstanceOf(Array);
      expect(result.resultUrls![0]).toMatch(/^https:\/\//);
      // Soft on purpose: an upstream omission must not fail a paid fixture.
      if (creditsConsumed !== undefined) {
        expect(creditsConsumed).toBeGreaterThan(0);
      }
    }
  );

  it("reads a task that does not exist without a paid call", async () => {
    ctx = setupPolly("kie/happywan-video-prime-record-info-not-found");

    const provider = createKie({
      apiKey: process.env.KIE_API_KEY ?? "kie-test-key",
    });

    const info = await provider.get.api.v1.jobs.recordInfo(
      "apicity-test-nonexistent-task-id-do-not-record-real"
    );

    // KIE answers HTTP 200 with a 422 envelope and no data.
    expect(info.code).toBe(422);
    expect(info.msg).toBe("recordInfo is null");
    expect(info.data).toBeNull();
  });

  it("should validate payload via schema", () => {
    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: "test-key",
    });
    const schema = provider.post.api.v1.jobs.createTask.schema;

    expect(
      schema.safeParse({
        model: "happywan/video-prime",
        input: { prompt: "A paper boat drifts down a rainy street." },
      }).success
    ).toBe(true);

    // No 240P tier, no 1 s clip, and edit keeps the model-picked length.
    for (const input of [
      { prompt: "A paper boat", resolution: "240P" },
      { prompt: "A paper boat", duration: 1 },
      {
        prompt: "Make it winter",
        reference_video_urls: ["https://example.com/a.mp4"],
        reference_task_type: "edit",
        duration: 5,
      },
    ]) {
      const request = { model: "happywan/video-prime", input };
      expect(HappyWanVideoPrimeRequestSchema.safeParse(request).success).toBe(
        false
      );
      expect(schema.safeParse(request).success).toBe(false);
    }
  });
});
