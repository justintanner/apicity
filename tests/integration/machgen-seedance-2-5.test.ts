import { describe, it } from "vitest";
import { setupPolly } from "../harness";
import { recordMachgen } from "../machgen-helpers";
import { scaleTimeout } from "../time-scale";

describe("MachGen seedance-2-5", () => {
  it(
    "generates T2V",
    async () => {
      await recordMachgen(1, "T2V", () =>
        setupPolly("machgen/seedance-2-5-t2v")
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "generates I2V",
    async () => {
      await recordMachgen(1, "I2V", () =>
        setupPolly("machgen/seedance-2-5-i2v")
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "generates R2V",
    async () => {
      await recordMachgen(1, "R2V", () =>
        setupPolly("machgen/seedance-2-5-r2v")
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "edits a reference video at its own length",
    async () => {
      await recordMachgen(
        1,
        "R2V",
        () => setupPolly("machgen/seedance-2-5-r2v-video-edit"),
        { video: {}, operation: "edit" }
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "extends a reference video",
    async () => {
      await recordMachgen(
        1,
        "R2V",
        () => setupPolly("machgen/seedance-2-5-r2v-video-extend"),
        { video: {}, operation: "extend" }
      );
    },
    scaleTimeout(2000000)
  );
});
