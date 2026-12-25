import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, afterEach } from "vitest";
import {
  setupPollyForFileUploads,
  teardownPolly,
  getPollyMode,
  mintKieCreateTaskOtp,
  TEST_PAYGATE_SECRET,
  type PollyContext,
} from "../harness";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";

// Contract: https://docs.kie.ai/market/muse/video-2-0 (read 2026-12-18 and
// 2026-12-19). Muse Video 2.0 on createTask: one model id whose inputs pick
// the usage; image to video is a reference image named @Image1 in the prompt.
// KIE bills each generated second at 720p, sound and reference images
// included.
describe("kie muse/video-2-0 integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "should animate an uploaded image as the first frame of a 4 s clip and poll to completion",
    { timeout: 1_500_000 },
    async () => {
      ctx = setupPollyForFileUploads("kie/muse-video-2-0");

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

      // The cheapest call: the 4 s minimum at 720p (the only resolution),
      // with the default 16:9 ratio. 4 s x 6 credits = 24 credits ($0.12).
      const request = {
        model: "muse/video-2-0",
        input: {
          prompt: "Use @Image1 as the first frame. The cat slowly blinks.",
          reference_images: [upload.data!.downloadUrl],
          duration: 4,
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
      expect(model).toBe("muse/video-2-0");
      // resultUrls holds the one rendered clip.
      const parsed = JSON.parse(resultJson) as { resultUrls?: string[] };
      expect(parsed.resultUrls).toHaveLength(1);
      expect(parsed.resultUrls![0]).toMatch(/^https?:\/\//);
      // 4 s at 720p: 6 credits per generated second.
      expect(creditsConsumed).toBeCloseTo(24, 5);
    }
  );
});
