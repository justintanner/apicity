import { describe, expect, it } from "vitest";
import { setupPolly, teardownPolly } from "../harness";
import {
  NUNCHUX_IMAGE,
  NUNCHUX_TEST_TIMEOUT_MS,
  nunchuxClient,
  recordNunchuxKlingTask,
} from "../nunchux-helpers";

describe("Nunchux Kling Image 4.0 image-to-image", () => {
  it(
    "restyles one reference image at 2K",
    async () => {
      const ctx = setupPolly("nunchux/kling-image-4-image-to-image");
      try {
        const kling = nunchuxClient().v2.klingai;
        const task = await recordNunchuxKlingTask(
          () =>
            kling.imageGeneration.klingImage4p0({
              contents: [
                {
                  type: "prompt",
                  text: "Paint @cat as a watercolor, keeping the composition.",
                },
                { type: "refer_image", id: "cat", url: NUNCHUX_IMAGE },
              ],
              settings: { resolution: "2k", n: 1 },
            }),
          kling.imageTasks,
          ctx
        );
        expect(task.outputs).toHaveLength(1);
        expect(task.outputs?.[0]?.type).toBe("image");
        expect(task.outputs?.[0]?.url).toMatch(/^https:\/\//);
      } finally {
        await teardownPolly(ctx);
      }
    },
    NUNCHUX_TEST_TIMEOUT_MS
  );
});
