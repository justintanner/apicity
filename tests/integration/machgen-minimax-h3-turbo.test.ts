import { describe, it } from "vitest";
import { setupPolly } from "../harness";
import { recordMachgen } from "../machgen-helpers";
import { scaleTimeout } from "../time-scale";

describe("MachGen minimax-h3-turbo", () => {
  it(
    "generates a 1 s T2V, the shortest clip since 2026-11-11",
    async () => {
      await recordMachgen(
        6,
        "T2V",
        () => setupPolly("machgen/minimax-h3-turbo-t2v-1s"),
        { durationSecs: 1 }
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "generates I2V from a start frame",
    async () => {
      await recordMachgen(6, "I2V", () =>
        setupPolly("machgen/minimax-h3-turbo-i2v")
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "generates I2V between a start frame and an end frame",
    async () => {
      await recordMachgen(
        6,
        "I2V",
        () => setupPolly("machgen/minimax-h3-turbo-i2v-end-frame"),
        { frames: "end-frame" }
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "generates I2V toward a lone end frame",
    async () => {
      await recordMachgen(
        6,
        "I2V",
        () => setupPolly("machgen/minimax-h3-turbo-i2v-lone-end-frame"),
        { frames: "lone-end-frame" }
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "generates R2V",
    async () => {
      await recordMachgen(6, "R2V", () =>
        setupPolly("machgen/minimax-h3-turbo-r2v")
      );
    },
    scaleTimeout(2000000)
  );
  it(
    "bills R2V with a reference video on input plus output seconds",
    async () => {
      await recordMachgen(
        6,
        "R2V",
        () => setupPolly("machgen/minimax-h3-turbo-r2v-video"),
        { video: {} }
      );
    },
    scaleTimeout(2000000)
  );
});
