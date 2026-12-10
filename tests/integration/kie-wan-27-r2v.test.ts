import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";
import { mintKieCreateTaskOtp, TEST_PAYGATE_SECRET } from "../harness";

describe("kie wan/2-7-r2v integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should create a wan 2.7 r2v task and poll status", async () => {
    ctx = setupPolly("kie/wan-27-r2v");

    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    const request = {
      model: "wan/2-7-r2v",
      input: {
        prompt:
          "Image 1 is eating, while video 1 and image 2 are singing beside it.",
        negative_prompt:
          "low resolution, errors, worst quality, low quality, malformed, extra fingers, bad proportions",
        reference_image: [
          "https://static.aiquickdraw.com/tools/example/1767694885407_pObJoMcy.png",
        ],
        resolution: "720p",
        aspect_ratio: "16:9",
        duration: 5,
        prompt_extend: true,
        watermark: false,
        nsfw_checker: false,
      },
    } satisfies MediaGenerationRequest;
    const task = await provider.post.api.v1.jobs.createTask(
      request,
      mintKieCreateTaskOtp(request)
    );

    expect(task.code).toBe(200);
    expect(task.data?.taskId).toBeTruthy();

    const info = await provider.get.api.v1.jobs.recordInfo(task.data!.taskId);

    expect(info.data?.taskId).toBe(task.data?.taskId);
    expect(["waiting", "queuing", "generating", "success", "fail"]).toContain(
      info.data?.state
    );
  });
});
