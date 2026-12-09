import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  teardownPolly,
  getPollyMode,
  type PollyContext,
} from "../harness";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";
import { mintKieCreateTaskOtp, TEST_PAYGATE_SECRET } from "../harness";

// Contract: https://docs.kie.ai/market/google/nano-banana-3 (read 2026-12-09).
describe("kie nano-banana-3 integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "should create a 1K text-to-image task and poll to completion",
    { timeout: 600_000 },
    async () => {
      ctx = setupPolly("kie/nano-banana-3");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      const request = {
        model: "nano-banana-3",
        input: {
          prompt: "A red apple on a white table",
          aspect_ratio: "1:1",
          resolution: "1K",
          background: "auto",
        },
      } satisfies MediaGenerationRequest;
      const task = await provider.post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      );

      expect(task.code).toBe(200);
      expect(task.data?.taskId).toBeTruthy();

      const pollDelay = getPollyMode() === "replay" ? 0 : 5000;
      const taskId = task.data!.taskId;
      let state = "waiting";
      let resultJson = "";
      let creditsConsumed: number | undefined;
      let model: string | undefined;
      for (let i = 0; i < 200; i++) {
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
        if (pollDelay) await new Promise((r) => setTimeout(r, pollDelay));
      }

      expect(state).toBe("success");
      expect(model).toBe("nano-banana-3");
      // Each task returns one image.
      const parsed = JSON.parse(resultJson) as { resultUrls?: unknown };
      expect(parsed.resultUrls).toEqual([expect.any(String)]);
      // The recorded bill: 4 credits ($0.02) at 1K, charged at submission
      // (every waiting and generating poll already shows 4.0). The wallet
      // fell 13015.19 -> 13011.19 on 2026-12-09.
      expect(creditsConsumed).toBe(4);
    }
  );

  it("should validate payload via schema", () => {
    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: "test-key",
    });

    const ok = provider.post.api.v1.jobs.createTask.schema.safeParse({
      model: "nano-banana-3",
      input: {
        prompt: "A red apple on a white table",
        image_input: ["https://example.com/apple.png"],
        aspect_ratio: "16:9",
        resolution: "8K",
        background: "transparent",
      },
    });
    expect(ok.success).toBe(true);

    const tooMany = provider.post.api.v1.jobs.createTask.schema.safeParse({
      model: "nano-banana-3",
      input: {
        prompt: "A red apple on a white table",
        image_input: Array.from(
          { length: 15 },
          (_, index) => `https://example.com/reference-${index}.png`
        ),
      },
    });
    expect(tooMany.success).toBe(false);
  });
});
