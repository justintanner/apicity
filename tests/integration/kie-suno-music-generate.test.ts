import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  teardownPolly,
  getPollyMode,
  type PollyContext,
} from "../harness";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";
import { mintKieCreateTaskOtp, TEST_PAYGATE_SECRET } from "../harness";

// Contract: https://docs.kie.ai/suno-api/generate-music (read 2026-12-11).
// Suno V6 on createTask: model "ai-music-api/generate", version in input.model.
describe("kie ai-music-api/generate integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "should create a 10 s custom-mode V6 instrumental task and poll to completion",
    { timeout: 900_000 },
    async () => {
      ctx = setupPolly("kie/suno-music-generate");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      const request = {
        model: "ai-music-api/generate",
        input: {
          custom_mode: true,
          instrumental: true,
          model: "V6",
          title: "Test",
          style: "ambient piano",
          duration: 10,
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
      let data: Record<string, unknown> | undefined;
      for (let i = 0; i < 170; i++) {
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
      expect(data?.model).toBe("ai-music-api/generate");
      // One request returns two tracks. duration is a target: the recorded
      // pair ran 11.36 s and 13.2 s for duration 10.
      const result = JSON.parse(String(data?.resultJson)) as {
        data?: Array<{ audio_url?: string; duration?: number }>;
      };
      expect(result.data).toHaveLength(2);
      for (const track of result.data ?? []) {
        expect(track.audio_url).toMatch(/^https:\/\//);
        expect(track.duration).toBeGreaterThanOrEqual(10);
      }
      // The recorded bill: 12 credits ($0.06) per request, charged at
      // submission (every generating poll already shows 12.0). The wallet
      // fell 11293.87 -> 11281.87 on 2026-12-12.
      expect(data?.creditsConsumed).toBe(12);
    }
  );
});
