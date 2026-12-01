import { describe, expect, it } from "vitest";
import { setupPolly, teardownPolly } from "../harness";
import {
  NUNCHUX_IMAGE,
  NUNCHUX_TEST_TIMEOUT_MS,
  recordNunchuxBytedanceV2Task,
} from "../nunchux-helpers";

describe("Nunchux Seedance 2.5 Flash image-to-video", () => {
  it(
    "animates the cat first frame and reports video token usage",
    async () => {
      const ctx = setupPolly("nunchux/seedance-2-5-flash-image-to-video");
      try {
        const task = await recordNunchuxBytedanceV2Task(
          {
            model: "dreamina-seedance-2-5-flash-261115",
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
            resolution: "480p",
            generate_audio: false,
          },
          ctx
        );
        expect(task).toMatchObject({
          status: "succeeded",
          resolution: "480p",
          duration: 4,
          framespersecond: 24,
          generate_audio: false,
        });
        expect(task.usage?.completion_tokens).toBeGreaterThan(0);
      } finally {
        await teardownPolly(ctx);
      }
    },
    NUNCHUX_TEST_TIMEOUT_MS
  );
});
