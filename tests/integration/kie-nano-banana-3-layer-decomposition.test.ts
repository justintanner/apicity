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

// Contract: https://docs.kie.ai/market/google/nano-banana-3-layer-decomposition
// (read 2026-12-09).
describe("kie nano-banana-3-layer-decomposition integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "should split the uploaded cat into layers and poll to completion",
    { timeout: 600_000 },
    async () => {
      ctx = setupPollyForFileUploads("kie/nano-banana-3-layer-decomposition");

      const provider = createKie({
        paygate: { secret: TEST_PAYGATE_SECRET },
        apiKey: process.env.KIE_API_KEY ?? "test-key",
      });

      // Our cat1.jpg fixture, uploaded through KIE's file API.
      const upload = await provider.post.api.fileStreamUpload({
        file: new Blob(
          [readFileSync(resolve(__dirname, "../fixtures/cat1.jpg"))],
          { type: "image/jpeg" }
        ),
        filename: "cat1.jpg",
        uploadPath: "images/test-uploads",
      });
      expect(upload.data?.downloadUrl).toBeTruthy();

      // The cheapest tier, 1K, and no prompt: the model puts each visual
      // element on its own layer and decides how many there are.
      const request = {
        model: "nano-banana-3-layer-decomposition",
        input: {
          image_url: upload.data!.downloadUrl,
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
        if (pollDelay) await new Promise((r) => setTimeout(r, pollDelay));
      }

      expect(state).toBe("success");
      expect(model).toBe("nano-banana-3-layer-decomposition");
      // resultUrls lists the background with the elements removed, then one
      // transparent PNG per element.
      const parsed = JSON.parse(resultJson) as { resultUrls?: string[] };
      const urls = parsed.resultUrls ?? [];
      expect(urls.length).toBeGreaterThanOrEqual(2);
      for (const url of urls) expect(url).toMatch(/^https?:\/\//);
      // KIE bills every returned image, the background included, at 4
      // credits each at 1K.
      expect(creditsConsumed).toBe(4 * urls.length);
    }
  );

  it("should validate payload via schema", () => {
    const provider = createKie({
      paygate: { secret: TEST_PAYGATE_SECRET },
      apiKey: "test-key",
    });
    const schema = provider.post.api.v1.jobs.createTask.schema;

    expect(
      schema.safeParse({
        model: "nano-banana-3-layer-decomposition",
        input: {
          image_url: "https://example.com/bakery-window.jpg",
          prompt:
            "Put the baker, the tray of croissants, and the hanging shop sign on separate layers.",
          resolution: "2K",
        },
      }).success
    ).toBe(true);

    expect(
      schema.safeParse({
        model: "nano-banana-3-layer-decomposition",
        input: { prompt: "Split the baker" },
      }).success
    ).toBe(false);
  });
});
