import { afterEach, describe, expect, it, vi } from "vitest";
import {
  parseTimeScale,
  scaleTimeout,
  TIME_SCALE,
  TIME_SCALE_ENV,
} from "../time-scale";

// tests/time-scale.ts is the one knob behind every wall-clock limit the
// replay suite sets on itself (ac-uqr6dv). None of these cases sleeps: a
// scale is proved by the numbers it produces, not by waiting them out.

interface LoadedConfig {
  test?: { testTimeout?: number; hookTimeout?: number };
}

async function loadAtScale(raw: string | undefined) {
  vi.resetModules();
  if (raw === undefined) {
    vi.stubEnv(TIME_SCALE_ENV, undefined);
  } else {
    vi.stubEnv(TIME_SCALE_ENV, raw);
  }
  return import("../time-scale");
}

describe("APICITY_TEST_TIME_SCALE", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("defaults to 1 when unset or empty, which leaves every limit alone", () => {
    expect(parseTimeScale(undefined)).toBe(1);
    expect(parseTimeScale("")).toBe(1);
    expect(parseTimeScale("  ")).toBe(1);
    expect(scaleTimeout(30000, 1)).toBe(30000);
    expect(scaleTimeout(10000, 1)).toBe(10000);
    expect(scaleTimeout(120000, 1)).toBe(120000);
    expect(scaleTimeout(25_000, 1)).toBe(25_000);
  });

  it("multiplies a limit by a valid scale", () => {
    expect(parseTimeScale("3")).toBe(3);
    expect(parseTimeScale("1")).toBe(1);
    expect(parseTimeScale(" 2.5 ")).toBe(2.5);
    expect(scaleTimeout(120000, 3)).toBe(360000);
    expect(scaleTimeout(25_000, 3)).toBe(75_000);
    // A fractional product rounds up, so a limit never shrinks below its base.
    expect(scaleTimeout(1001, 1.5)).toBe(1502);
  });

  it.each([
    ["zero", "0"],
    ["a negative number", "-2"],
    ["not a number", "fast"],
  ])("fails loudly on %s instead of falling back to 1", (_label, raw) => {
    expect(() => parseTimeScale(raw)).toThrow(
      `${TIME_SCALE_ENV} must be a number of 1 or more`
    );
  });

  it("rejects a scale below 1 and a non-finite scale", () => {
    expect(() => parseTimeScale("0.5")).toThrow(TIME_SCALE_ENV);
    expect(() => parseTimeScale("Infinity")).toThrow(TIME_SCALE_ENV);
    expect(() => parseTimeScale("NaN")).toThrow(TIME_SCALE_ENV);
  });

  it("reads the variable once, at import", async () => {
    expect((await loadAtScale(undefined)).TIME_SCALE).toBe(1);
    const tripled = await loadAtScale("3");
    expect(tripled.TIME_SCALE).toBe(3);
    expect(tripled.scaleTimeout(120000)).toBe(360000);
  });

  it("fails the import, which is Vitest start-up, on an invalid value", async () => {
    await expect(loadAtScale("0")).rejects.toThrow(TIME_SCALE_ENV);
    await expect(loadAtScale("-1")).rejects.toThrow(TIME_SCALE_ENV);
    await expect(loadAtScale("slow")).rejects.toThrow(TIME_SCALE_ENV);
  });

  it("keeps the Vitest defaults at 30000 and 10000 when unset", async () => {
    await loadAtScale(undefined);
    const config = (await import("../vitest.integration"))
      .default as LoadedConfig;
    expect(config.test?.testTimeout).toBe(30000);
    expect(config.test?.hookTimeout).toBe(10000);
  });

  it("triples the Vitest defaults at APICITY_TEST_TIME_SCALE=3", async () => {
    await loadAtScale("3");
    const config = (await import("../vitest.integration"))
      .default as LoadedConfig;
    expect(config.test?.testTimeout).toBe(90000);
    expect(config.test?.hookTimeout).toBe(30000);
  });

  it("runs this suite at the scale the environment asked for", () => {
    expect(TIME_SCALE).toBe(parseTimeScale(process.env[TIME_SCALE_ENV]));
  });
});
