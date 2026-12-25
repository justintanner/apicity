import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  setupPollyForFileUploads,
  teardownPolly,
  getPollyMode,
  mintKieCreateTaskOtp,
  TEST_PAYGATE_SECRET,
  type PollyContext,
} from "../harness";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";

// Contract: https://docs.kie.ai/market/pixverse/v7-image-to-video
// (read 2026-12-16). PixVerse V7 on createTask, billed per second of output
// by quality; the input image and generated audio add no charge.
describe("kie pixverse-v7/image-to-video integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should reject an unknown PixVerse V7 model id with 422 (free)", async () => {
    ctx = setupPolly("kie/pixverse-v7-image-to-video-model-not-found");

    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    // The kie PixVerse alias grammar admits a not-yet-listed id, which has no
    // createTask guard, so it reaches KIE, which refuses it without a charge.
    const request = {
      model: "pixverse-v7/image-to-video-bogus",
      input: {
        image_urls: ["https://example.com/input-image.png"],
        quality: "480p",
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
    "should animate an uploaded image into a 3 s 480p clip and poll to completion",
    { timeout: 1_500_000 },
    async () => {
      ctx = setupPollyForFileUploads("kie/pixverse-v7-image-to-video");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });
      const upload = await provider.post.api.fileStreamUpload({
        file: new Blob(
          [
            readFileSync(
              resolve(__dirname, "../fixtures/legacy/2026-12/cat1.jpg")
            ),
          ],
          { type: "image/jpeg" }
        ),
        filename: "cat1.jpg",
        uploadPath: "images/test-uploads",
      });
      expect(upload.data?.downloadUrl).toBeTruthy();

      // The cheapest cell: 480p at the 3 s minimum, with no prompt and no
      // audio switch, so KIE applies its own generate_audio_switch (true)
      // default. 3 s x 7.2 credits = 21.6 credits ($0.108).
      const request = {
        model: "pixverse-v7/image-to-video",
        input: {
          image_urls: [upload.data!.downloadUrl],
          quality: "480p",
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
      const pollDelay = getPollyMode() === "replay" ? 0 : 5_000;
      let state = "waiting";
      let resultJson = "";
      let creditsConsumed: number | undefined;
      let model: string | undefined;
      for (let i = 0; i < 240; i++) {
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
        if (pollDelay)
          await new Promise((resolve) => setTimeout(resolve, pollDelay));
      }

      expect(state).toBe("success");
      expect(model).toBe("pixverse-v7/image-to-video");
      // resultUrls holds the one rendered clip.
      const parsed = JSON.parse(resultJson) as { resultUrls?: string[] };
      expect(parsed.resultUrls).toHaveLength(1);
      expect(parsed.resultUrls![0]).toMatch(/^https?:\/\//);
      // 3 s at 480p: 7.2 credits per second.
      expect(creditsConsumed).toBeCloseTo(21.6, 5);
    }
  );
});
