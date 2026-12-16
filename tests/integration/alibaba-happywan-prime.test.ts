import { afterEach, describe, expect, it } from "vitest";
import {
  AlibabaError,
  createAlibaba,
  type AlibabaVideoSynthesisRequest,
} from "@apicity/alibaba";
import { AlibabaTaskStatusResponseSchema } from "@apicity/alibaba/zod";
import {
  getPollyMode,
  setupPolly,
  teardownPolly,
  type PollyContext,
} from "../harness";

describe("alibaba happywan-prime video integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("rejects an unknown model id with InvalidParameter before synthesizing", async () => {
    ctx = setupPolly("alibaba/happywan-prime-not-found");

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });

    const error = await provider.post.api.v1.services.aigc.videoGeneration
      .videoSynthesis({
        model: "happywan-prime-bogus",
        input: { prompt: "A red cube slowly rotates on a white table" },
        parameters: { resolution: "480P", duration: 2 },
      } as AlibabaVideoSynthesisRequest)
      .then(
        () => undefined,
        (e: unknown) => e
      );

    expect(error).toBeInstanceOf(AlibabaError);
    const apiError = error as AlibabaError;
    expect(apiError.status).toBe(400);
    expect(apiError.code).toBe("InvalidParameter");
    expect(apiError.message).toContain("Model not exist");
  });

  it("should submit a minimal happywan-prime text-to-video task and poll until completion", async () => {
    ctx = setupPolly("alibaba/happywan-prime");

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });

    const submit =
      await provider.post.api.v1.services.aigc.videoGeneration.videoSynthesis({
        model: "happywan-prime",
        input: {
          prompt: "A red cube slowly rotates on a white table",
        },
        parameters: {
          resolution: "480P",
          duration: 2,
        },
      });

    expect(submit.output.task_id).toBeTruthy();
    expect(["PENDING", "RUNNING", "SUSPENDED", "SUCCEEDED"]).toContain(
      submit.output.task_status
    );

    const pollDelay = getPollyMode() === "replay" ? 0 : 10_000;
    let status = await provider.get.api.v1.tasks(submit.output.task_id);
    for (
      let i = 0;
      i < 28 &&
      (status.output.task_status === "PENDING" ||
        status.output.task_status === "RUNNING" ||
        status.output.task_status === "SUSPENDED");
      i++
    ) {
      await new Promise((r) => setTimeout(r, pollDelay));
      status = await provider.get.api.v1.tasks(submit.output.task_id);
    }

    expect(status.output.task_id).toBe(submit.output.task_id);
    expect(status.output.task_status).toBe("SUCCEEDED");
    expect(status.output.video_url).toBeTruthy();
    expect(status.usage?.duration).toBeGreaterThan(0);
    expect(status.usage?.output_video_duration).toBeGreaterThan(0);
    expect(AlibabaTaskStatusResponseSchema.safeParse(status).success).toBe(
      true
    );
  }, 300_000);

  it("should render a minimal happywan-prime 4K text-to-video task (SDR by default)", async () => {
    ctx = setupPolly("alibaba/happywan-prime-4k");

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });

    const submit =
      await provider.post.api.v1.services.aigc.videoGeneration.videoSynthesis({
        model: "happywan-prime",
        input: {
          prompt: "A red cube slowly rotates on a white table",
        },
        parameters: {
          resolution: "4K",
          duration: 2,
        },
      });

    expect(submit.output.task_id).toBeTruthy();
    expect(["PENDING", "RUNNING", "SUSPENDED", "SUCCEEDED"]).toContain(
      submit.output.task_status
    );

    const pollDelay = getPollyMode() === "replay" ? 0 : 10_000;
    let status = await provider.get.api.v1.tasks(submit.output.task_id);
    for (
      let i = 0;
      i < 80 &&
      (status.output.task_status === "PENDING" ||
        status.output.task_status === "RUNNING" ||
        status.output.task_status === "SUSPENDED");
      i++
    ) {
      await new Promise((r) => setTimeout(r, pollDelay));
      status = await provider.get.api.v1.tasks(submit.output.task_id);
    }

    expect(status.output.task_id).toBe(submit.output.task_id);
    expect(status.output.task_status).toBe("SUCCEEDED");
    expect(status.output.video_url).toBeTruthy();
    // DashScope reports 4K as SR 2160.
    expect(status.usage?.SR).toBe(2160);
    expect(status.usage?.output_video_duration).toBeGreaterThan(0);
    expect(AlibabaTaskStatusResponseSchema.safeParse(status).success).toBe(
      true
    );
  }, 900_000);
});
