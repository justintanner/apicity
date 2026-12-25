import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, afterEach } from "vitest";
import {
  setupPollyForFileUploads,
  teardownPolly,
  getPollyMode,
  lastExchangeWasLive,
  mintKieCreateTaskOtp,
  TEST_PAYGATE_SECRET,
  type PollyContext,
} from "../harness";
import { createKie, type MediaGenerationRequest } from "@apicity/kie";

const RECORDING_NAME = "kie/nano-banana-3-segment";

// Contract: https://docs.kie.ai/market/google/nano-banana-3-segment
// (read 2026-12-11).
describe("kie nano-banana-3-segment integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "should segment the uploaded cat into a transparent PNG and poll to completion",
    { timeout: 600_000 },
    async () => {
      ctx = setupPollyForFileUploads(RECORDING_NAME);

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      // Our cat1.jpg fixture, uploaded through KIE's file API.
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

      // Cheapest minimal request: one object at 1K, no optional fields.
      // Billed at 4 credits ($0.02) per output image.
      const request = {
        model: "nano-banana-3-segment",
        input: {
          image_url: upload.data!.downloadUrl,
          objects: ["the cat"],
          resolution: "1K",
        },
      } satisfies MediaGenerationRequest;
      const task = await provider.post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      );

      expect(task.code).toBe(200);
      expect(task.data?.taskId).toBeTruthy();

      const pollDelay = getPollyMode() === "replay" ? 0 : 5000;
      const taskId = task.data!.taskId;
      let state = "waiting";
      let resultJson = "";
      let creditsConsumed: number | undefined;
      let model: string | undefined;
      for (let i = 0; i < 200; i++) {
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
        if (pollDelay && lastExchangeWasLive(RECORDING_NAME)) {
          await new Promise((r) => setTimeout(r, pollDelay));
        }
      }

      expect(state).toBe("success");
      expect(model).toBe("nano-banana-3-segment");
      // One transparent PNG per item in objects, in the same order.
      const parsed = JSON.parse(resultJson) as { resultUrls?: string[] };
      const urls = parsed.resultUrls ?? [];
      expect(urls).toHaveLength(1);
      for (const url of urls) expect(url).toMatch(/^https?:\/\//);
      // KIE bills each output image at 4 credits ($0.02) at 1K.
      expect(creditsConsumed).toBe(4);
    }
  );
});
