import { describe, it } from "vitest";
import { setupPolly } from "../harness";
import { recordMachgen } from "../machgen-helpers";
import { scaleTimeout } from "../time-scale";

describe("MachGen vidu-q3-pro", () => {
  it(
    "generates I2V",
    async () => {
      await recordMachgen(10, "I2V", () =>
        setupPolly("machgen/vidu-q3-pro-i2v")
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "generates R2V",
    async () => {
      await recordMachgen(10, "R2V", () =>
        setupPolly("machgen/vidu-q3-pro-r2v")
      );
    },
    scaleTimeout(2000000)
  );
});
