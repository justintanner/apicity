import { describe, it, expect } from "vitest";
import { createCost } from "@apicity/cost";

describe("cost.estimate — pure-table (no network)", () => {
  it("kimicoding routes to heuristic-only", () => {
    const c = createCost();
    const r = c.estimate({
      provider: "kimicoding",
      payload: {
        model: "kimi-k2.6",
        messages: [{ role: "user", content: "x".repeat(80) }],
        max_tokens: 100,
      },
    });
    expect(r.source).toBe("tokens-heuristic+table");
    expect(r.breakdown.inputTokens).toBe(20);
    const expected = (20 * 0.95 + 100 * 4) / 1_000_000;
    expect(r.usd).toBeCloseTo(expected, 9);
  });

  it("kie grok-imagine/text-to-image (default) → flat $0.02/generation", () => {
    const c = createCost();
    const r = c.estimate({
      provider: "kie",
      payload: {
        model: "grok-imagine/text-to-image",
        input: { prompt: "a sunset" },
      },
    });
    expect(r.source).toBe("per-unit-table");
    expect(r.breakdown.unit).toBe("generations");
    expect(r.breakdown.units).toBe(1);
    expect(r.breakdown.perUnitUsd).toBe(0.02);
    expect(r.usd).toBeCloseTo(0.02, 6);
  });

  it("kie minimax-h3 video modes resolve 2K pricing and default", () => {
    const c = createCost();
    for (const model of [
      "minimax-h3/text-to-video",
      "minimax-h3/image-to-video",
      "minimax-h3/reference-to-video",
    ]) {
      const explicit = c.estimate({
        provider: "kie",
        payload: {
          model,
          input: {
            prompt: "a paper kite glides above sunlit ocean waves",
            resolution: "2K",
            duration: 6,
          },
        },
      });
      const omitted = c.estimate({
        provider: "kie",
        payload: {
          model,
          input: {
            prompt: "a paper kite glides above sunlit ocean waves",
            duration: 6,
          },
        },
      });

      expect(explicit.breakdown.perUnitUsd).toBe(0.065);
      expect(explicit.usd).toBeCloseTo(0.065 * 6, 6);
      expect(explicit.rateAsOf).toBe("2026-09-11");
      // Documented upstream default is 2K when resolution is omitted.
      expect(omitted.breakdown.perUnitUsd).toBe(0.065);
      expect(omitted.usd).toBeCloseTo(0.065 * 6, 6);
    }
  });

  it("missing max_tokens emits warning", () => {
    const c = createCost();
    const r = c.estimate({
      provider: "fireworks",
      payload: {
        model: "accounts/fireworks/models/ember-1",
        messages: [{ role: "user", content: "abcd" }],
      },
    });
    expect(r.warnings.some((w) => w.includes("maxOutputTokens"))).toBe(true);
    expect(r.breakdown.outputTokens).toBe(0);
  });
});
