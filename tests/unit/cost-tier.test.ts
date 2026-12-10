import { describe, it, expect } from "vitest";
import {
  COST_TIERS,
  CHEAP_MAX_USD,
  EXPENSIVE_MAX_USD,
  classifyCostUsd,
  classifyEstimate,
  computeEstimate,
} from "@apicity/cost";

/**
 * Canonical cost-tier policy.
 *
 * Locks down the single classification for the whole monorepo:
 *   • cheap       — estimated cost <= USD 0.01 (includes $0 free endpoints)
 *   • expensive   — USD 0.01 < cost <= USD 1.00
 *   • prohibitive — cost > USD 1.00, OR unknown/underivable cost policy
 */
describe("cost-tier — canonical boundary constants", () => {
  it("exposes the inclusive boundary constants", () => {
    expect(CHEAP_MAX_USD).toBe(0.01);
    expect(EXPENSIVE_MAX_USD).toBe(1.0);
  });

  it("lists tiers cheapest to most costly", () => {
    expect(COST_TIERS).toEqual(["cheap", "expensive", "prohibitive"]);
  });
});

describe("classifyCostUsd — fail-safe on unknown/invalid cost", () => {
  it("negative cost → prohibitive", () => {
    expect(classifyCostUsd(-0.001)).toBe("prohibitive");
  });
});

describe("classifyEstimate", () => {
  it("no estimate (paid endpoint, no estimate) → prohibitive", () => {
    expect(classifyEstimate(null)).toBe("prohibitive");
    expect(classifyEstimate(undefined)).toBe("prohibitive");
  });

  it("genuinely free endpoint → cheap", () => {
    const free = computeEstimate({ provider: "free-media-upload" });
    expect(free.source).toBe("free");
    expect(classifyEstimate(free)).toBe("cheap");
  });
});
