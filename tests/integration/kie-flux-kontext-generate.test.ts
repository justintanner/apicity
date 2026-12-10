import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createKie, type FluxKontextGenerateRequest } from "@apicity/kie";
import { mintKieFluxKontextOtp, TEST_PAYGATE_SECRET } from "../harness";

describe("kie flux-kontext generate integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "should create a Flux Kontext image-generation task",
    { timeout: 600_000 },
    async () => {
      ctx = setupPolly("kie/flux-kontext-generate");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      const request = {
        prompt:
          "A cinematic night city poster with neon reflections on a rainy street.",
        aspectRatio: "16:9",
        model: "flux-kontext-pro",
        outputFormat: "jpeg",
      } satisfies FluxKontextGenerateRequest;

      const task = await provider.post.api.v1.flux.kontext.generate(
        request,
        mintKieFluxKontextOtp(request)
      );

      expect(task.code).toBe(200);
      expect(task.data?.taskId).toBeTruthy();
      expect(typeof task.data?.taskId).toBe("string");
    }
  );
});
