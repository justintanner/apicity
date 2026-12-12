import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  teardownPolly,
  getPollyMode,
  type PollyContext,
} from "../harness";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";
import { mintKieCreateTaskOtp, TEST_PAYGATE_SECRET } from "../harness";

// Contract: https://docs.kie.ai/market/elevenlabs/text-to-speech-v4-turbo
// (read 2026-12-11, re-read 2026-12-12). ElevenLabs Eleven v4 Turbo on
// createTask; billed 5.6 credits per 1,000 characters by actual count.
describe("kie elevenlabs/text-to-speech-v4-turbo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should reject an unknown Eleven v4 model id with 422 (free)", async () => {
    ctx = setupPolly("kie/elevenlabs-text-to-speech-v4-turbo-model-not-found");

    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    // The kie ElevenLabs alias grammar admits a not-yet-listed id, which has
    // no createTask guard, so it reaches KIE, which refuses it without a
    // charge.
    const request = {
      model: "elevenlabs/text-to-speech-v4-turbo-bogus",
      input: { text: "Hello.", voice: "TX3LPaxmHKxFdv7VOQHJ" },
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
    "should synthesize six characters with a preset voice and poll to completion",
    { timeout: 900_000 },
    async () => {
      ctx = setupPolly("kie/elevenlabs-text-to-speech-v4-turbo");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      const request = {
        model: "elevenlabs/text-to-speech-v4-turbo",
        input: { text: "Hello.", voice: "TX3LPaxmHKxFdv7VOQHJ" },
      } satisfies MediaGenerationRequest;
      const task = await provider.post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      );

      expect(task.code).toBe(200);
      expect(task.data?.taskId).toBeTruthy();

      const pollDelay = getPollyMode() === "replay" ? 0 : 3000;
      const taskId = task.data!.taskId;
      let state = "waiting";
      let data: Record<string, unknown> | undefined;
      for (let i = 0; i < 200; i++) {
        const info = await provider.get.api.v1.jobs.recordInfo(taskId);
        state = info.data?.state ?? "waiting";
        if (state === "success" || state === "fail") {
          data = info.data as Record<string, unknown> | undefined;
          break;
        }
        if (pollDelay) await new Promise((r) => setTimeout(r, pollDelay));
      }

      expect(state).toBe("success");
      expect(data?.taskId).toBe(taskId);
      expect(data?.model).toBe("elevenlabs/text-to-speech-v4-turbo");
      const result = JSON.parse(String(data?.resultJson)) as {
        resultUrls?: string[];
      };
      expect(result.resultUrls).toHaveLength(1);
      expect(result.resultUrls?.[0]).toMatch(/^https:\/\//);
      // The recorded bill: 0.06 credits, charged at submission (every
      // waiting poll already shows it). The wallet fell 11281.87 -> 11281.81
      // on 2026-12-12.
      expect(data?.creditsConsumed).toBe(0.06);
    }
  );

  // A second witness of the rate, approved for ac-0mfy9j after the 6-character
  // call billed more than the published 5.6 credits per 1,000 would.
  it(
    "should bill a 100-character text as the rate witness",
    { timeout: 900_000 },
    async () => {
      ctx = setupPolly("kie/elevenlabs-text-to-speech-v4-turbo-100-characters");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      const text =
        "This witness sentence checks the price of Eleven v4 Turbo on KIE. It runs exactly one hundred chars.";
      expect(text).toHaveLength(100);
      const request = {
        model: "elevenlabs/text-to-speech-v4-turbo",
        input: { text, voice: "TX3LPaxmHKxFdv7VOQHJ" },
      } satisfies MediaGenerationRequest;
      const task = await provider.post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      );

      expect(task.code).toBe(200);
      const pollDelay = getPollyMode() === "replay" ? 0 : 3000;
      const taskId = task.data!.taskId;
      let state = "waiting";
      let data: Record<string, unknown> | undefined;
      for (let i = 0; i < 200; i++) {
        const info = await provider.get.api.v1.jobs.recordInfo(taskId);
        state = info.data?.state ?? "waiting";
        if (state === "success" || state === "fail") {
          data = info.data as Record<string, unknown> | undefined;
          break;
        }
        if (pollDelay) await new Promise((r) => setTimeout(r, pollDelay));
      }

      expect(state).toBe("success");
      // 100 characters billed 0.56 credits, exactly the published 5.6 per
      // 1,000 (wallet 11281.81 -> 11281.25), so the six-character call's 0.06
      // is a floor on short text, not a higher rate.
      expect(data?.creditsConsumed).toBe(0.56);
    }
  );
});
