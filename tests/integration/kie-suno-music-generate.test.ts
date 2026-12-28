import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  teardownPolly,
  lastExchangeWasLive,
  mintKieCreateTaskOtp,
  TEST_PAYGATE_SECRET,
  type PollyContext,
} from "../harness";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";

// Contract: https://docs.kie.ai/suno-api/generate-music (read 2026-12-28).
describe("kie ai-music-api/generate integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it.each([
    {
      model: "V6",
      title: "Test",
      setup: () => setupPolly("kie/suno-music-generate"),
    },
    {
      model: "V6_1",
      title: "V6.1 Test",
      setup: () => setupPolly("kie/suno-music-generate-v6-1"),
    },
    {
      model: "V6_1_WILD",
      title: "V6.1 Wild Test",
      setup: () => setupPolly("kie/suno-music-generate-v6-1-wild"),
    },
  ] as const)(
    "should create a 10 s custom-mode $model instrumental task and poll to completion",
    { timeout: 900_000 },
    async ({ model, title, setup }) => {
      ctx = setup();

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      const request = {
        model: "ai-music-api/generate",
        input: {
          custom_mode: true,
          instrumental: true,
          model,
          title,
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
        if (lastExchangeWasLive(ctx.polly.recordingName)) {
          await new Promise((r) => setTimeout(r, 5000));
        }
      }

      expect(state).toBe("success");
      expect(data?.taskId).toBe(taskId);
      expect(data?.model).toBe("ai-music-api/generate");
      const params = JSON.parse(String(data?.param)) as { input: string };
      expect(JSON.parse(params.input)).toMatchObject(request.input);
      // The 10 s target produced 9.92 s and 9.6 s on V6_1_WILD.
      const result = JSON.parse(String(data?.resultJson)) as {
        data?: Array<{ audio_url?: string; duration?: number }>;
      };
      expect(result.data).toHaveLength(2);
      for (const track of result.data ?? []) {
        expect(track.audio_url).toMatch(/^https:\/\//);
        expect(track.duration).toBeGreaterThan(0);
      }
      // Both tracks together cost 12 credits ($0.06) without Max Mode.
      expect(data?.creditsConsumed).toBe(12);
    }
  );
});
