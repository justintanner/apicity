import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";
import { mintKieCreateTaskOtp, TEST_PAYGATE_SECRET } from "../harness";

describe("kie grok-imagine video integration", () => {
  let ctx: PollyContext;

  describe("videoExtend", () => {
    beforeEach(() => {
      ctx = setupPolly("kie/grok-video-extend");
    });

    afterEach(async () => {
      await teardownPolly(ctx);
    });

    it("should extend a completed video by task_id", async () => {
      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      // Use a completed text-to-video task_id — extend requires the
      // source video to have finished generating. The top-level resolution
      // is the cost hint for the source video resolution.
      const request = {
        model: "grok-imagine/extend",
        resolution: "480p",
        input: {
          task_id: "c13f22cfc68d83c319043ade1c1fd401",
          prompt: "The bird lands gracefully on a tree branch",
          extend_at: 0,
          extend_times: "6",
        },
      } satisfies MediaGenerationRequest;
      const extend = await provider.post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      );

      expect(extend.data?.taskId).toBeTruthy();
      expect(typeof extend.data?.taskId).toBe("string");
    });
  });

  describe("videoUpscale", () => {
    beforeEach(() => {
      ctx = setupPolly("kie/grok-video-upscale");
    });

    afterEach(async () => {
      await teardownPolly(ctx);
    });

    it("should upscale a completed video by task_id", async () => {
      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      // Use a completed text-to-video task_id — upscale requires the
      // source video to have finished generating.
      const request = {
        model: "grok-imagine/upscale",
        input: {
          task_id: "d43f0d0ab29f28fdfcf68a9dccbd7a42",
        },
      } satisfies MediaGenerationRequest;
      const upscale = await provider.post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      );

      expect(upscale.data?.taskId).toBeTruthy();
      expect(typeof upscale.data?.taskId).toBe("string");
    });
  });
});
