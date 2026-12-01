import { describe, expect, it } from "vitest";
import { setupPolly, teardownPolly } from "../harness";
import {
  NUNCHUX_IMAGE,
  NUNCHUX_TEST_TIMEOUT_MS,
  nunchuxClient,
  recordNunchuxKlingTask,
} from "../nunchux-helpers";

describe("Nunchux Kling 4.0 Flash omni-video", () => {
  it(
    "renders from a reference image for three seconds at 720p",
    async () => {
      const ctx = setupPolly("nunchux/kling-4-flash-omni-video");
      try {
        const kling = nunchuxClient().v2.klingai;
        const task = await recordNunchuxKlingTask(
          () =>
            kling.omniVideo.kling4p0Flash({
              contents: [
                {
                  type: "prompt",
                  text: "The cat from @cat looks toward a sunny window.",
                },
                { type: "refer_image", url: NUNCHUX_IMAGE, id: "cat" },
              ],
              settings: { resolution: "720p", duration: 3 },
            }),
          kling.tasks,
          ctx
        );
        expect(task.outputs?.[0]?.type).toBe("video");
        expect(task.outputs?.[0]?.url).toMatch(/^https:\/\//);
      } finally {
        await teardownPolly(ctx);
      }
    },
    NUNCHUX_TEST_TIMEOUT_MS
  );
});
