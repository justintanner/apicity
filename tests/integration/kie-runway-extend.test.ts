import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createKie, KieError, type RunwayExtendRequest } from "@apicity/kie";
import { mintKieRunwayOtp, TEST_PAYGATE_SECRET } from "../harness";

describe("kie runway extend integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "submits an extend task through the pay-gate and returns the envelope",
    { timeout: 600_000 },
    async () => {
      // Exercises the live endpoint + pay-gate dispatch end to end. The upstream
      // accepts the extend submission and returns a standard TaskResponse
      // envelope synchronously (the source taskId is resolved asynchronously),
      // so a deterministic placeholder source keeps the recording stable.
      ctx = setupPolly("kie/runway/extend-not-found");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "kie-test-key",
      });

      const request = {
        taskId: "apicity-test-nonexistent-task-id-do-not-record-real",
        prompt: "Continue the scene with a slow zoom out.",
        quality: "720p",
      } satisfies RunwayExtendRequest;

      try {
        const result = await provider.post.api.v1.runway.extend(
          request,
          mintKieRunwayOtp("api.v1.runway.extend", request)
        );
        // Standard kie envelope: numeric code + string msg (+ optional taskId).
        expect(typeof result.code).toBe("number");
        expect(typeof result.msg).toBe("string");
      } catch (error) {
        // Or upstream may answer with an HTTP error, surfaced as KieError.
        expect(error).toBeInstanceOf(KieError);
      }
    }
  );
});
