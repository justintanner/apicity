import { describe, it } from "vitest";
import { setupPolly } from "../harness";
import { recordMachgen } from "../machgen-helpers";
import { scaleTimeout } from "../time-scale";

describe("MachGen vidu-q3-turbo", () => {
  it(
    "generates I2V",
    async () => {
      await recordMachgen(9, "I2V", () =>
        setupPolly("machgen/vidu-q3-turbo-i2v")
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "bills a 6 s I2V clip across two duration bands",
    async () => {
      await recordMachgen(
        9,
        "I2V",
        () => setupPolly("machgen/vidu-q3-turbo-i2v-6s"),
        { durationSecs: 6 }
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "generates R2V",
    async () => {
      await recordMachgen(9, "R2V", () =>
        setupPolly("machgen/vidu-q3-turbo-r2v")
      );
    },
    scaleTimeout(2000000)
  );
});
