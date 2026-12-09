import { describe, it } from "vitest";
import { setupPolly } from "../harness";
import { recordMachgen } from "../machgen-helpers";
import { scaleTimeout } from "../time-scale";

describe("MachGen vidu-q3", () => {
  it(
    "generates R2V",
    async () => {
      await recordMachgen(19, "R2V", () => setupPolly("machgen/vidu-q3-r2v"));
    },
    scaleTimeout(2000000)
  );
});
