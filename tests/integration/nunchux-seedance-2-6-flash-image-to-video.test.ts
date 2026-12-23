import { describe, expect, it } from "vitest";
import { setupPolly, teardownPolly } from "../harness";
import {
  NUNCHUX_IMAGE,
  NUNCHUX_TEST_TIMEOUT_MS,
  recordNunchuxBytedanceV2Task,
} from "../nunchux-helpers";

describe("Nunchux Seedance 2.6 Flash image-to-video", () => {
  it(
    "animates the cat first frame and reports video token usage",
    async () => {
      const ctx = setupPolly("nunchux/seedance-2-6-flash-image-to-video");
      try {
        const task = await recordNunchuxBytedanceV2Task(
          {
            model: "dreamina-seedance-2-6-flash-261215",
            content: [
              {
                type: "text",
                text: "The cat turns its head toward the window and blinks slowly; the camera holds still.",
              },
              {
                type: "image_url",
                role: "first_frame",
                image_url: { url: NUNCHUX_IMAGE },
              },
            ],
            duration: 4,
            resolution: "720p",
            generate_audio: false,
          },
          ctx
        );
        expect(task).toMatchObject({
          status: "succeeded",
          resolution: "720p",
          duration: 4,
          framespersecond: 24,
          generate_audio: false,
        });
        // 834 x 1112 x 97 frames / 1024, whole tokens.
        expect(task.ratio).toBe("3:4");
        expect(task.usage?.completion_tokens).toBe(87850);
      } finally {
        await teardownPolly(ctx);
      }
    },
    NUNCHUX_TEST_TIMEOUT_MS
  );
});
