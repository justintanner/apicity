import { afterEach, describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";
import {
  getPollyMode,
  lastExchangeWasLive,
  mintKieCreateTaskOtp,
  setupPolly,
  teardownPolly,
  TEST_PAYGATE_SECRET,
  type PollyContext,
} from "../harness";
import { photoUrl, stillClipPrompt, stillUrl } from "../street-scene-helpers";

// Contract: https://docs.kie.ai/market/kling/v4-5-preview-reference-to-video
// (read 2026-12-27). Kling 4.5 Preview on createTask, billed per second of
// output video by resolution, sound included. Reference images add nothing to
// the price.
//
// Reference-to-video from a street still + face close-up (ac-fl3ig6): the still
// (@image_1) holds the man, the street and the monitor lizards, danang
// (@image_2) holds his face close up, and the prompt is the soi's wordless
// beat in a 9:16 vertical frame.
describe("kie kling-4.5-preview/reference-to-video integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it("should reject an unknown Kling 4.5 Preview model id with 422 (free)", async () => {
    ctx = setupPolly(
      "kie/kling-4-5-preview-reference-to-video-model-not-found"
    );

    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    // The Kling alias grammar admits a not-yet-listed task of a `-preview`
    // version, which has no createTask guard, so KIE is what refuses it.
    const request = {
      model: "kling-4.5-preview/reference-to-video-bogus",
      input: {
        prompt: stillClipPrompt("soiPuddle", {
          still: "@image_1",
          face: "@image_2",
        }),
        image_urls: [stillUrl("soiPuddle"), photoUrl("danang")],
        aspect_ratio: "9:16",
        resolution: "480p",
        duration: 3,
      },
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
    "should render a 3 s 480p clip from reference images and poll to completion",
    { timeout: 1_900_000 },
    async () => {
      const recording = "kie/kling-4-5-preview-reference-to-video";
      ctx = setupPolly(recording);

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      // The cheapest cell: 480p at the 3 s minimum, 3 x 11.8 = 35.4 credits
      // ($0.177). Both are sent because KIE's own defaults are 1080p and, for
      // a prompt that states no length, 10 s (442 credits, $2.21).
      const request = {
        model: "kling-4.5-preview/reference-to-video",
        input: {
          prompt: stillClipPrompt("soiPuddle", {
            still: "@image_1",
            face: "@image_2",
          }),
          image_urls: [stillUrl("soiPuddle"), photoUrl("danang")],
          aspect_ratio: "9:16",
          resolution: "480p",
          duration: 3,
        },
      } satisfies MediaGenerationRequest;
      const task = await provider.post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      );

      expect(task.code).toBe(200);
      expect(task.data?.taskId).toBeTruthy();

      const taskId = task.data!.taskId!;
      let state = "waiting";
      let model: string | undefined;
      let resultJson = "";
      let creditsConsumed: number | undefined;
      for (let i = 0; i < 180; i++) {
        const info = await provider.get.api.v1.jobs.recordInfo(taskId);
        state = info.data?.state ?? "waiting";
        if (state === "success" || state === "fail") {
          expect(info.data?.taskId).toBe(taskId);
          model = info.data?.model;
          resultJson = info.data?.resultJson ?? "";
          creditsConsumed = (
            info.data as { creditsConsumed?: number } | undefined
          )?.creditsConsumed;
          break;
        }
        if (getPollyMode() !== "replay" && lastExchangeWasLive(recording))
          await new Promise((resolve) => setTimeout(resolve, 10_000));
      }

      expect(state).toBe("success");
      expect(model).toBe("kling-4.5-preview/reference-to-video");
      // resultUrls holds the one rendered clip.
      const { resultUrls } = JSON.parse(resultJson) as {
        resultUrls?: string[];
      };
      expect(resultUrls).toHaveLength(1);
      expect(resultUrls![0]).toMatch(/^https:\/\//);
      // 3 s at 11.8 credits per second, and the estimate agrees.
      expect(creditsConsumed).toBeCloseTo(35.4, 5);
      const estimate = computeEstimate({ provider: "kie", payload: request });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo(creditsConsumed! * 0.005, 6);
    }
  );
});
