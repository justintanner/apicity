import { describe, expect, it } from "vitest";
import { estimateEndpoint, type CostHints } from "@apicity/cost";
import { PRICING } from "../../packages/provider/cost/src/pricing/index";
import repriced from "../fixtures/kie-pricing-evidence/chat-models-2026-12-08.json";

const counts: CostHints = {
  inputTokens: 1_000_000,
  outputTokens: 100_000,
  cacheReadInputTokens: 200_000,
  cacheWriteInputTokens: 100_000,
};
const estimate = (model: string, costHints?: CostHints, payload = {}) =>
  estimateEndpoint({
    provider: "kie",
    method: "POST",
    dotPath: "openai.v1.responses",
    payload: { model, ...payload },
    costHints,
  });

describe("KIE published chat rates", () => {
  it("reprices gpt-5-6-luna from the 2026-12-08 feed rows", () => {
    const [luna] = repriced.models;
    expect(luna.id).toBe("gpt-5-6-luna");
    const credits = Object.fromEntries(
      luna.feedRows.map((row) => [
        row.modelDescription.split(", ").at(-1),
        Number(row.creditPrice) * repriced.creditUsd,
      ])
    );
    expect(credits).toEqual({
      Input: luna.ratesUsdPerMillion.input,
      Output: luna.ratesUsdPerMillion.output,
      "Cached Input": luna.ratesUsdPerMillion.cacheRead,
      "Cache Writes": luna.ratesUsdPerMillion.cacheWrite,
    });
    expect(PRICING.kie["gpt-5-6-luna"].source.asOf).toBe("2026-12-08");
  });

  it("refuses unsupported cached usage instead of quoting uncached rates", () => {
    expect(estimate("claude-opus-5", counts).status).toBe("unavailable");
    expect(
      estimate("claude-opus-5", {
        inputTokens: 10,
        outputTokens: 1,
        cacheReadInputTokens: NaN,
      }).status
    ).toBe("unavailable");
  });

  it.each(["priority", "batch", "flex"])(
    "refuses unpublished %s processing",
    (serviceTier) => {
      expect(estimate("gpt-6-1-terra", { ...counts, serviceTier }).status).toBe(
        "unavailable"
      );
      expect(
        estimate("gpt-6-1-terra", counts, { service_tier: serviceTier }).status
      ).toBe("unavailable");
    }
  );

  it("refuses regional processing and marks tool estimates incomplete", () => {
    expect(
      estimate("gpt-6-1-terra", { ...counts, regionalProcessing: true }).status
    ).toBe("unavailable");
    const result = estimate("gpt-6-1-terra", counts, {
      tools: [{ type: "web_search" }],
    });
    expect(result.usd).toBeGreaterThan(0);
    expect(result.status).toBe("priced");
    expect(result.warnings.join(" ")).toContain("tool fees");
  });
});
