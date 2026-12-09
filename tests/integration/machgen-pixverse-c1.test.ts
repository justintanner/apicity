import { describe, it } from "vitest";
import { setupPolly } from "../harness";
import { recordMachgen } from "../machgen-helpers";
import { scaleTimeout } from "../time-scale";

describe("MachGen pixverse-c1", () => {
  it(
    "generates I2V without audio",
    async () => {
      await recordMachgen(17, "I2V", () =>
        setupPolly("machgen/pixverse-c1-i2v")
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "generates I2V with audio",
    async () => {
      await recordMachgen(
        17,
        "I2V",
        () => setupPolly("machgen/pixverse-c1-i2v-audio"),
        { audio: true }
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "generates R2V",
    async () => {
      await recordMachgen(17, "R2V", () =>
        setupPolly("machgen/pixverse-c1-r2v")
      );
    },
    scaleTimeout(2000000)
  );
});
