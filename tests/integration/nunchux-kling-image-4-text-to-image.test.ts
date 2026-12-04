import { describe, expect, it } from "vitest";
import { setupPolly, teardownPolly } from "../harness";
import {
  NUNCHUX_TEST_TIMEOUT_MS,
  nunchuxClient,
  recordNunchuxKlingTask,
} from "../nunchux-helpers";

describe("Nunchux Kling Image 4.0 text-to-image", () => {
  it(
    "generates one image from a prompt with the default settings",
    async () => {
      const ctx = setupPolly("nunchux/kling-image-4-text-to-image");
      try {
        const kling = nunchuxClient().v2.klingai;
        const task = await recordNunchuxKlingTask(
          () =>
            kling.imageGeneration.klingImage4p0({
              contents: [{ type: "prompt", text: "A watercolor of a pear." }],
            }),
          kling.imageTasks,
          ctx
        );
        expect(task.outputs).toMatchObject([
          { type: "image", url: expect.stringMatching(/^https:\/\//) },
        ]);
      } finally {
        await teardownPolly(ctx);
      }
    },
    NUNCHUX_TEST_TIMEOUT_MS
  );
});
