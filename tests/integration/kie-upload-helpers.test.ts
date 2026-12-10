import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  teardownPolly,
  TEST_PAYGATE_SECRET,
  mintKieCreateTaskOtp,
  type PollyContext,
} from "../harness";
import {
  createKie,
  submitMediaJob,
  type MediaGenerationRequest,
} from "@apicity/kie";

describe("kie helper functions", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  describe("submitMediaJob", () => {
    it("should create task and return taskId", async () => {
      ctx = setupPolly("kie/helpers/submit-media-job");
      const provider = createKie({
        apiKey: process.env.KIE_API_KEY ?? "test-key",
        paygate: { secret: TEST_PAYGATE_SECRET },
      });
      const request = {
        model: "grok-imagine/text-to-image",
        input: {
          prompt: "A red apple on a wooden table",
          aspect_ratio: "1:1",
        },
      } satisfies MediaGenerationRequest;
      const taskId = await submitMediaJob(
        provider,
        request,
        mintKieCreateTaskOtp(request)
      );

      expect(taskId).toBeTruthy();
      expect(typeof taskId).toBe("string");
      expect(taskId.length).toBeGreaterThan(0);
    });
  });
});
