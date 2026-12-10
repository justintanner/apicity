import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  teardownPolly,
  getPollyMode,
  mintKieCreateTaskOtp,
  TEST_PAYGATE_SECRET,
  type PollyContext,
} from "../harness";
import {
  createKie,
  type GptImage26EconomyTextToImageRequest,
} from "@apicity/kie";

// The economy channel bills a flat 5 credits per 1K image, its only size.
// Kie fails a task sent without `aspect_ratio` upstream (failCode 500,
// refunded), so both recordings send it: one with `aspect_ratio` alone, one
// with every documented default set, as the docs request example sends them.
describe("kie gpt-image-2-6/economy-text-to-image integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  // Each test opens its own recording first, so the names stay static.
  const createAndPoll = async (
    request: GptImage26EconomyTextToImageRequest
  ) => {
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

    const pollDelay = getPollyMode() === "replay" ? 0 : 5000;
    const taskId = task.data!.taskId;
    let state = "waiting";
    let resultJson: string | undefined;
    let creditsConsumed: number | undefined;
    for (let i = 0; i < 200; i++) {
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
      if (pollDelay) await new Promise((r) => setTimeout(r, pollDelay));
    }

    expect(state).toBe("success");
    expect(resultJson).toBeTruthy();
    const result = JSON.parse(resultJson!) as { resultUrls?: string[] };
    expect(result.resultUrls).toBeInstanceOf(Array);
    expect(result.resultUrls!.length).toBeGreaterThan(0);
    expect(result.resultUrls![0]).toMatch(/^https?:\/\//);
    // Soft on purpose: an upstream omission must not fail a paid fixture.
    if (creditsConsumed !== undefined) {
      expect(creditsConsumed).toBeGreaterThan(0);
    }
  };

  it(
    "should create a task with every documented default and poll to completion",
    { timeout: 600_000 },
    async () => {
      ctx = setupPolly("kie/gpt-image-2-6-economy-text-to-image");
      await createAndPoll({
        model: "gpt-image-2-6/economy-text-to-image",
        input: {
          prompt: "A red balloon.",
          aspect_ratio: "auto",
          background: "auto",
          output_format: "png",
          frame_count: "auto",
          frame_duration_ms: "auto",
        },
      });
    }
  );

  it(
    "should create a task with aspect_ratio alone and poll to completion",
    { timeout: 600_000 },
    async () => {
      ctx = setupPolly(
        "kie/gpt-image-2-6-economy-text-to-image-aspect-ratio-only"
      );
      await createAndPoll({
        model: "gpt-image-2-6/economy-text-to-image",
        input: { prompt: "A red balloon.", aspect_ratio: "auto" },
      });
    }
  );
});
