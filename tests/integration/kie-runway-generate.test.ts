import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createKie, type RunwayGenerateRequest } from "@apicity/kie";
import { mintKieRunwayOtp, TEST_PAYGATE_SECRET } from "../harness";

describe("kie runway generate integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "should create a Runway video-generation task",
    { timeout: 600_000 },
    async () => {
      ctx = setupPolly("kie/runway-generate");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      const request = {
        prompt: "A serene drone shot flying over a misty pine forest at dawn.",
        duration: 5,
        quality: "720p",
        aspectRatio: "16:9",
        callBackUrl: "https://example.com/runway-callback",
      } satisfies RunwayGenerateRequest;

      const task = await provider.post.api.v1.runway.generate(
        request,
        mintKieRunwayOtp("api.v1.runway.generate", request)
      );

      expect(task.code).toBe(200);
      expect(task.data?.taskId).toBeTruthy();
      expect(typeof task.data?.taskId).toBe("string");
    }
  );
});
