import { describe, expect, it } from "vitest";
import { setupPolly, teardownPolly } from "../harness";
import {
  NUNCHUX_TEST_TIMEOUT_MS,
  recordNunchuxBytedanceV2Task,
} from "../nunchux-helpers";

describe("Nunchux Seedance 2.5 Flash text-to-video", () => {
  it(
    "renders a four-second 480p clip and reports video token usage",
    async () => {
      const ctx = setupPolly("nunchux/seedance-2-5-flash-text-to-video");
      try {
        const task = await recordNunchuxBytedanceV2Task(
          {
            model: "dreamina-seedance-2-5-flash-261115",
            content: [
              {
                type: "text",
                text: "A red paper boat drifts across a calm pond at sunrise; slow push-in.",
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
          ratio: "16:9",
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
