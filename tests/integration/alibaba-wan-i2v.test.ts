import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createAlibaba } from "@apicity/alibaba";
import {
  setupPolly,
  teardownPolly,
  getPollyMode,
  type PollyContext,
} from "../harness";
import { scaleTimeout } from "../time-scale";

const __dirname = dirname(fileURLToPath(import.meta.url));

describe("alibaba wan i2v integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it(
    "should submit an image-to-video task and poll status",
    async () => {
      ctx = setupPolly("alibaba/wan-i2v");

      const provider = createAlibaba({
        apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
      });

      const imgBuffer = readFileSync(
        resolve(__dirname, "../fixtures/legacy/cat1.jpg")
      );
      const imgDataUrl = `data:image/jpeg;base64,${imgBuffer.toString("base64")}`;

      const submit =
        await provider.post.api.v1.services.aigc.videoGeneration.videoSynthesis(
          {
            model: "wan2.7-i2v",
            input: {
              prompt:
                "The odd-eyed white cat blinks slowly, whiskers twitching, then turns its head toward the camera",
              media: [
                {
                  type: "first_frame",
                  url: imgDataUrl,
                },
              ],
            },
            parameters: {
              resolution: "720P",
              duration: 5,
              prompt_extend: true,
              watermark: false,
            },
          }
        );

      expect(submit.output.task_id).toBeTruthy();
      expect([
        "PENDING",
        "RUNNING",
        "SUSPENDED",
        "SUCCEEDED",
        "FAILED",
      ]).toContain(submit.output.task_status);

      const pollDelay = getPollyMode() === "replay" ? 0 : 5000;
      let status = await provider.get.api.v1.tasks(submit.output.task_id);
      for (
        let i = 0;
        i < 60 &&
        (status.output.task_status === "PENDING" ||
          status.output.task_status === "RUNNING");
        i++
      ) {
        await new Promise((r) => setTimeout(r, pollDelay));
        status = await provider.get.api.v1.tasks(submit.output.task_id);
      }

      expect(status.output.task_id).toBe(submit.output.task_id);
      expect([
        "PENDING",
        "RUNNING",
        "SUSPENDED",
        "SUCCEEDED",
        "FAILED",
      ]).toContain(status.output.task_status);
    },
    scaleTimeout(300_000)
  );

  it("should return UNKNOWN for a nonexistent task id", async () => {
    ctx = setupPolly("alibaba/wan-i2v-not-found");

    const provider = createAlibaba({
      apiKey: process.env.DASHSCOPE_API_KEY ?? "test-key",
    });

    const bogusId = "00000000-0000-0000-0000-000000000000";
    const status = await provider.get.api.v1.tasks(bogusId);

    expect(status.output.task_id).toBe(bogusId);
    expect(status.output.task_status).toBe("UNKNOWN");
  });
});
