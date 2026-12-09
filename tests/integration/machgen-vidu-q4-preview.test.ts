import { describe, it } from "vitest";
import { setupPolly } from "../harness";
import { recordMachgen } from "../machgen-helpers";
import { scaleTimeout } from "../time-scale";

describe("MachGen vidu-q4-preview", () => {
  it(
    "generates I2V",
    async () => {
      await recordMachgen(14, "I2V", () =>
        setupPolly("machgen/vidu-q4-preview-i2v")
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "generates R2V",
    async () => {
      await recordMachgen(14, "R2V", () =>
        setupPolly("machgen/vidu-q4-preview-r2v")
      );
    },
    scaleTimeout(2000000)
  );
});
