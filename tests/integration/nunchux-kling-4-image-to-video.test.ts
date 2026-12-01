import { describe, expect, it } from "vitest";
import { setupPolly, teardownPolly } from "../harness";
import {
  NUNCHUX_IMAGE,
  NUNCHUX_TEST_TIMEOUT_MS,
  nunchuxClient,
  recordNunchuxKlingTask,
} from "../nunchux-helpers";

describe("Nunchux Kling 4.0 image-to-video", () => {
  it(
    "animates a first frame for three seconds at 720p",
    async () => {
      const ctx = setupPolly("nunchux/kling-4-image-to-video");
      try {
        const kling = nunchuxClient().v1.klingai;
        const task = await recordNunchuxKlingTask(
          () =>
            kling.imageToVideo.kling4p0({
              contents: [
                {
                  type: "prompt",
                  text: "The cat blinks and looks toward the window.",
                },
                { type: "first_frame", url: NUNCHUX_IMAGE },
              ],
              settings: { resolution: "720p", duration: 3 },
            }),
          kling.tasks,
          ctx
        );
        expect(task.outputs?.[0]?.type).toBe("video");
        expect(Number(task.outputs?.[0]?.duration)).toBeGreaterThan(0);
      } finally {
        await teardownPolly(ctx);
      }
    },
    NUNCHUX_TEST_TIMEOUT_MS
  );
});
