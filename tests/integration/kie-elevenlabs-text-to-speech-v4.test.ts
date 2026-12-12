import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  teardownPolly,
  getPollyMode,
  type PollyContext,
} from "../harness";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";
import { mintKieCreateTaskOtp, TEST_PAYGATE_SECRET } from "../harness";

// Contract: https://docs.kie.ai/market/elevenlabs/text-to-speech-v4
// (read 2026-12-11, re-read 2026-12-12). ElevenLabs Eleven v4 on
// createTask; billed 11.2 credits per 1,000 characters by actual count.
describe("kie elevenlabs/text-to-speech-v4 integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should reject an unknown Eleven v4 model id with 422 (free)", async () => {
    ctx = setupPolly("kie/elevenlabs-text-to-speech-v4-model-not-found");

    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    // The kie ElevenLabs alias grammar admits a not-yet-listed id, which has
    // no createTask guard, so it reaches KIE, which refuses it without a
    // charge.
    const request = {
      model: "elevenlabs/text-to-speech-v4-bogus",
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
      ctx = setupPolly("kie/elevenlabs-text-to-speech-v4");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      const request = {
        model: "elevenlabs/text-to-speech-v4",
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
      expect(data?.model).toBe("elevenlabs/text-to-speech-v4");
      const result = JSON.parse(String(data?.resultJson)) as {
        resultUrls?: string[];
      };
      expect(result.resultUrls).toHaveLength(1);
      expect(result.resultUrls?.[0]).toMatch(/^https:\/\//);
      // The recorded bill: 0.11 credits, charged at submission (every
      // waiting poll already shows it). The wallet fell 11272.25 -> 11272.14
      // on 2026-12-12.
      expect(data?.creditsConsumed).toBe(0.11);
    }
  );

  // A second witness of the rate under the standing witness rail (<= $0.01
  // USD), after the 6-character call billed 0.11 credits instead of 0.0672
  // (6 x 11.2 / 1,000).
  it(
    "should bill a 100-character text as the rate witness",
    { timeout: 900_000 },
    async () => {
      ctx = setupPolly("kie/elevenlabs-text-to-speech-v4-100-characters");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      const text =
        "This witness sentence checks the price of Eleven v4 on KIE. It contains exactly one hundred letters.";
      expect(text).toHaveLength(100);
      const request = {
        model: "elevenlabs/text-to-speech-v4",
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
      // 100 characters billed 1.12 credits, exactly the published 11.2 per
      // 1,000 (wallet 11272.14 -> 11271.02), so the six-character call's 0.11
      // is a floor on short text, not a higher rate.
      expect(data?.creditsConsumed).toBe(1.12);
    }
  );
});
