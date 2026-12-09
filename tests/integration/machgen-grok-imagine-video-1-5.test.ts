import { describe, it } from "vitest";
import { setupPolly } from "../harness";
import { recordMachgen } from "../machgen-helpers";
import { scaleTimeout } from "../time-scale";

describe("MachGen grok-imagine-video-1-5", () => {
  it(
    "generates I2V",
    async () => {
      await recordMachgen(5, "I2V", () =>
        setupPolly("machgen/grok-imagine-video-1-5-i2v")
      );
    },
    scaleTimeout(2000000)
  );
});
