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

// Contract: https://docs.kie.ai/market/magi-2/reference-to-video (read
// 2026-12-28). MAGI-2 (Sand.ai) on createTask, billed per second of 1080p
// output video, sound included. Reference files add nothing to the price.
//
// Reference-to-video from a street still and a face close-up (ac-7jzhjm): the
// still holds the man, the flooded soi and the monitor lizards, danang holds
// his face, and the prompt is the soi's wordless beat. KIE documents no
// reference token, so the prompt names each picture by its position, as KIE's
// own example does. aspect_ratio is sent because the default is 16:9 and the
// clip is a vertical phone video.
//
// The 4 s minimum costs 4 x 17.6 = 70.4 credits ($0.352). duration is sent
// because KIE's default is 5 s.
const request = {
  model: "magi-2/reference-to-video",
  input: {
    prompt: stillClipPrompt("floodAlley", {
      still: "the first reference image",
      face: "the second reference image",
    }),
    reference_image_urls: [stillUrl("floodAlley"), photoUrl("danang")],
    duration: 4,
    aspect_ratio: "9:16",
  },
} satisfies MediaGenerationRequest;

describe("kie magi-2/reference-to-video integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it("should reject an unknown MAGI-2 model id with 422 (free)", async () => {
    ctx = setupPolly("kie/magi-2-reference-to-video-model-not-found");

    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    // An unlisted id has no createTask guard, so KIE is what refuses it.
    const bogus = {
      ...request,
      model: "magi-2/reference-to-video-bogus",
    } as unknown as MediaGenerationRequest;
    const task = await provider.post.api.v1.jobs.createTask(
      bogus,
      mintKieCreateTaskOtp(bogus)
    );

    expect(task.code).toBe(422);
    expect(task.msg).toMatch(/not supported/i);
    expect(task.data?.taskId).toBeFalsy();
  });

  it(
    "should render a 4 s 1080p clip from reference images and poll to completion",
    { timeout: 1_900_000 },
    async () => {
      const recording = "kie/magi-2-reference-to-video";
      ctx = setupPolly(recording);

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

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
      // KIE's P90 is 322 s, and it advises waiting at least 660 s.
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
      expect(model).toBe("magi-2/reference-to-video");
      // resultUrls holds the one rendered clip.
      const { resultUrls } = JSON.parse(resultJson) as {
        resultUrls?: string[];
      };
      expect(resultUrls).toHaveLength(1);
      expect(resultUrls![0]).toMatch(/^https:\/\//);
      // 4 s at 17.6 credits per second, and the estimate agrees.
      expect(creditsConsumed).toBeCloseTo(70.4, 5);
      const estimate = computeEstimate({ provider: "kie", payload: request });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo(creditsConsumed! * 0.005, 6);
    }
  );
});
