import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, afterEach } from "vitest";
import {
  setupPollyForFileUploads,
  teardownPolly,
  lastExchangeWasLive,
  mintKieCreateTaskOtp,
  TEST_PAYGATE_SECRET,
  type PollyContext,
} from "../harness";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";
import { computeEstimate } from "@apicity/cost";

// ac-jeqzyh: one paid generation (operator approval ac-smi37g). The shortest
// duration at the cheapest resolution, with no video input: 4 s x 27.5
// credits = 110 credits (0.55 USD) on the 720p no-video row. The recording
// billed exactly that, at success (0.0 while waiting), for an 834x1112, 4.04 s
// H.264 clip with no audio track. The task took 663 s.
describe("kie bytedance/seedance-2-6-flash integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  it(
    "animates cat1.jpg as the first frame of a 4 s 720p video",
    { timeout: 1_900_000 },
    async () => {
      ctx = setupPollyForFileUploads("kie/bytedance-seedance-2-6-flash");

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

      const request = {
        model: "bytedance/seedance-2-6-flash",
        input: {
          prompt: "The cat blinks slowly and turns its head toward the camera.",
          first_frame_url: upload.data!.downloadUrl,
          resolution: "720p",
          duration: 4,
          generate_audio: false,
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
      let resultJson: string | undefined;
      let creditsConsumed: number | undefined;

      for (let i = 0; i < 180; i++) {
        const info = await provider.get.api.v1.jobs.recordInfo(taskId);
        state = info.data?.state ?? "waiting";
        if (state === "success" || state === "fail") {
          expect(info.data?.taskId).toBe(taskId);
          resultJson = info.data?.resultJson;
          creditsConsumed = (
            info.data as { creditsConsumed?: number } | undefined
          )?.creditsConsumed;
          break;
        }
        if (lastExchangeWasLive("kie/bytedance-seedance-2-6-flash"))
          await new Promise((resolve) => setTimeout(resolve, 10_000));
      }

      expect(state).toBe("success");
      const result = JSON.parse(resultJson!) as { resultUrls?: string[] };
      expect(result.resultUrls).toBeInstanceOf(Array);
      expect(result.resultUrls![0]).toMatch(/^https:\/\//);
      // Soft on purpose: an upstream omission must not fail a paid fixture.
      // Recorded on 2026-12-23 at the regular 27.5 credits/s rate (110 credits
      // = $0.55); KIE's 20% promotion (until 2027-01-31T16:00:00Z, ac-qkpmgo)
      // currently estimates the same 4 s 720p request at 22 credits/s ($0.44).
      if (creditsConsumed !== undefined) {
        const estimate = computeEstimate({ provider: "kie", payload: request });
        expect(creditsConsumed * 0.005).toBeCloseTo(0.55, 6);
        expect(estimate.usd).toBeCloseTo(0.44, 6);
      }
    }
  );
});
