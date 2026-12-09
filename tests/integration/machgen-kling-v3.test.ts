import { describe, it } from "vitest";
import { setupPolly } from "../harness";
import { recordMachgen } from "../machgen-helpers";
import { scaleTimeout } from "../time-scale";

describe("MachGen kling-v3", () => {
  it(
    "generates I2V without audio",
    async () => {
      await recordMachgen(13, "I2V", () => setupPolly("machgen/kling-v3-i2v"));
    },
    scaleTimeout(2000000)
  );
  it(
    "generates I2V with audio",
    async () => {
      await recordMachgen(
        13,
        "I2V",
        () => setupPolly("machgen/kling-v3-i2v-audio"),
        { audio: true }
      );
    },
    scaleTimeout(2000000)
  );
});
