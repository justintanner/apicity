import { describe, expect, it } from "vitest";
import { setupPolly, teardownPolly } from "../harness";
import {
  NUNCHUX_TEST_TIMEOUT_MS,
  nunchuxClient,
  recordNunchuxKlingTask,
} from "../nunchux-helpers";

describe("Nunchux Kling 4.0 Flash text-to-video", () => {
  it(
    "renders a text prompt for three seconds at 720p",
    async () => {
      const ctx = setupPolly("nunchux/kling-4-flash-text-to-video");
      try {
        const kling = nunchuxClient().v2.klingai;
        const task = await recordNunchuxKlingTask(
          () =>
            kling.textToVideo.kling4p0Flash({
              prompt:
                "A paper boat floats across a still pond, with birdsong in the distance.",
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
