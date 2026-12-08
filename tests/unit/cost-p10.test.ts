import { describe, expect, it } from "vitest";
import {
  computeEstimate,
  estimateEndpoint,
  extractActual,
  PRICING,
} from "@apicity/cost";

const hints = {
  inputTokens: 1000,
  outputTokens: 100,
  cacheReadInputTokens: 200,
  cacheWriteInputTokens: 0,
};

describe("P10 list comparisons and endpoint rates (sources read 2026-11-04)", () => {
  it.each([
    [160, 0.01],
    [161, 0.02],
    [320, 0.02],
  ])("prices %i Quo characters", (length, usd) => {
    expect(
      estimateEndpoint({
        provider: "quo",
        method: "POST",
        dotPath: "v1.messages",
        payload: { content: "a".repeat(length), to: ["+14155550123"] },
      })
    ).toMatchObject({ usd, status: "priced", warnings: [] });
  });
  it("warns about non-GSM segmentation and unbundled destinations", () => {
    const result = computeEstimate({
      provider: "quo",
      payload: { content: "你".repeat(71), to: ["+441234567890"] },
    });
    expect(result.usd).toBe(0.02);
    expect(result.warnings.join(" ")).toMatch(/non-GSM/);
    expect(result.warnings.join(" ")).toMatch(/international/);
    expect(
      estimateEndpoint({
        provider: "quo",
        method: "POST",
        dotPath: "v1.messages",
        payload: {},
      }).status
    ).toBe("unavailable");
  });
  it.each(["kimicoding", "zaicoding"] as const)(
    "keeps %s plan estimates and actuals separate from list prices",
    (provider) => {
      const model = provider === "kimicoding" ? "kimi-k2.6" : "glm-5.3";
      const payload = {
        model,
        messages: [{ role: "user", content: "hello" }],
        max_tokens: 100,
      };
      const comparison = computeEstimate({
        provider,
        payload,
        costHints: hints,
      });
      expect(comparison.usd).toBeCloseTo(
        provider === "kimicoding" ? 0.001192 : 0.001612
      );
      expect(comparison.notes?.join(" ")).toMatch(/list-price comparison/);
      const endpoint = estimateEndpoint({
        provider,
        method: "POST",
        dotPath:
          provider === "kimicoding"
            ? "coding.v1.messages"
            : "api.coding.paas.v4.chat.completions",
        payload,
      });
      expect(endpoint).toMatchObject({ status: "zero", usd: 0 });
      expect(endpoint.zeroReason).toBeTruthy();
      const actual = extractActual({
        provider,
        method: "POST",
        url: "https://example.test",
        status: 200,
        responseHeaders: {},
        requestBody: payload,
        responseBody: {
          model,
          usage: { prompt_tokens: 1000, completion_tokens: 100 },
        },
      });
      expect(actual).toMatchObject({
        statedUsd: null,
        derivedUsd: null,
        usd: null,
        basis: "usage-only",
      });
    }
  );
  it.each(["k3-256k", "k2p5", "k3.1-pro"])(
    "does not guess a list key for %s",
    (model) => {
      const result = computeEstimate({
        provider: "kimicoding",
        payload: { model },
        costHints: hints,
      });
      expect(result.warnings.join(" ")).toContain(model);
      expect(result.warnings.join(" ")).toContain(
        "no documented current list key"
      );
    }
  );
  it("prices Kimi K3 default cache writes without using Anthropic's TTL hint", () => {
    expect(PRICING.kimicoding["kimi-k3.1-pro"].source.asOf).toBe("2026-11-04");
    const req = {
      provider: "kimicoding" as const,
      payload: { model: "kimi-k3.1-pro" },
      costHints: { ...hints, cacheWriteInputTokens: 300 },
    };
    expect(computeEstimate(req).usd).toBeCloseTo(0.00264);
    expect(
      computeEstimate({
        ...req,
        costHints: { ...req.costHints, cacheWrite1hInputTokens: 300 },
      }).usd
    ).toBe(computeEstimate(req).usd);
    expect(
      computeEstimate({
        ...req,
        payload: {
          ...req.payload,
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "x",
                  cache_control: { type: "ephemeral", ttl: "1h" },
                },
              ],
            },
          ],
        },
      }).warnings.join(" ")
    ).toMatch(/TTL/);
  });
  it("prices Flow extensions as Omni 1.2 Flash added seconds", () => {
    const base = {
      provider: "googleflow",
      method: "POST",
      dotPath: "v1.videos.extend",
    };
    const upperBound =
      "googleflow 'videos/extend': resolution defaults to the source video's, which the request does not carry; without costHints.inputResolution (360p or 720p) this estimate assumes 720p, the upper bound";
    // No resolution and no hint: the 8 s default at 720p, 24 credits on Pro.
    expect(estimateEndpoint(base)).toMatchObject({
      status: "priced",
      rateAsOf: "2026-12-08",
      breakdown: { units: 1, unit: "generations" },
      warnings: [upperBound],
    });
    expect(estimateEndpoint(base).usd).toBeCloseTo(0.48, 10);
    expect(
      estimateEndpoint({ ...base, payload: { model: "omni-flash-1.2" } }).usd
    ).toBeCloseTo(0.48, 10);
    // An explicit resolution or the source-resolution hint is exact.
    const exact = (
      payload: Record<string, unknown>,
      costHints?: Record<string, unknown>
    ) =>
      estimateEndpoint({
        ...base,
        payload,
        ...(costHints ? { costHints } : {}),
      });
    expect(exact({ resolution: "720p" }).warnings).toEqual([]);
    expect(exact({ resolution: "720p", duration: 3 }).usd).toBeCloseTo(
      0.18,
      10
    );
    expect(exact({ resolution: "720p", duration: 8 }).usd).toBeCloseTo(
      0.48,
      10
    );
    expect(exact({ resolution: "720p", duration: 10 }).usd).toBeCloseTo(
      0.6,
      10
    );
    expect(exact({ resolution: "360p", duration: 3 }).usd).toBeCloseTo(
      0.06,
      10
    );
    expect(exact({ resolution: "360p", duration: 8 }).usd).toBeCloseTo(
      0.16,
      10
    );
    expect(exact({ resolution: "360p", duration: 10 }).usd).toBeCloseTo(
      0.2,
      10
    );
    expect(exact({}, { inputResolution: "360p" }).usd).toBeCloseTo(0.16, 10);
    expect(exact({}, { inputResolution: "360p" }).warnings).toEqual([]);
    expect(exact({}, { inputResolution: "720p" }).usd).toBeCloseTo(0.48, 10);
    expect(exact({}, { inputResolution: "720p" }).warnings).toEqual([]);
    // The payload wins over the hint, and an unreadable hint is the upper bound.
    expect(
      exact({ resolution: "360p" }, { inputResolution: "720p" }).usd
    ).toBeCloseTo(0.16, 10);
    expect(exact({}, { inputResolution: "1080p" })).toMatchObject({
      status: "priced",
      warnings: [upperBound],
    });
    expect(exact({}, { inputResolution: "1080p" }).usd).toBeCloseTo(0.48, 10);
    // count multiplies, and the plan sets the credit value.
    expect(exact({ resolution: "720p", count: 2 }).usd).toBeCloseTo(0.96, 10);
    expect(
      exact({ resolution: "720p", duration: 10 }, { googleFlowPlan: "plus" })
        .usd
    ).toBeCloseTo(0.75, 10);
    expect(
      exact(
        { resolution: "720p", duration: 10 },
        { googleFlowPlan: "ultra-99" }
      ).usd
    ).toBeCloseTo(0.3, 10);
    expect(
      exact({ resolution: "720p", duration: 10 }, { googleFlowPlan: "ultra" })
        .usd
    ).toBeCloseTo(0.24, 10);
    const unknownPlan = exact(
      { resolution: "720p", duration: 10 },
      { googleFlowPlan: "team" }
    );
    expect(unknownPlan.usd).toBeCloseTo(0.75, 10);
    expect(unknownPlan.warnings).toEqual([
      "googleflow: unknown plan tier 'team', using Plus basis",
    ]);
    // Every other model fails closed: Google removed Veo extend on 2026-11-18.
    for (const model of [
      "veo-3.1-fast",
      "veo-3.1-quality",
      "veo-3.1-lite",
      "veo-3.1-lite-low-priority",
      "omni-flash",
    ]) {
      const refused = exact({ model });
      expect(refused, model).toMatchObject({ usd: 0, status: "unavailable" });
      expect(refused.warnings, model).toEqual([
        `googleflow 'videos/extend': model '${model}' does not extend videos; Omni 1.2 Flash (omni-flash-1.2, the default) is the only extend model since Google removed Veo extend on 2026-11-18`,
      ]);
    }
    // Extend adds 3 to 10 whole seconds; 11 to 15 is a generation length.
    for (const duration of [2, 11, 15, 4.5, "8"]) {
      const refused = exact({ duration });
      expect(refused, String(duration)).toMatchObject({
        usd: 0,
        status: "unavailable",
      });
      expect(refused.warnings[0], String(duration)).toContain("3 to 10");
    }
    expect(exact({ resolution: "1080p" })).toMatchObject({
      usd: 0,
      status: "unavailable",
      warnings: ["googleflow 'videos/extend': resolution must be 360p or 720p"],
    });
    // The endpoint key prices the same through computeEstimate.
    expect(
      computeEstimate({
        provider: "googleflow",
        endpoint: "videos/extend",
        payload: { resolution: "360p", duration: 5 },
      }).usd
    ).toBeCloseTo(0.1, 10);
  });
  it("prices supported Flow upscale tiers and leaves undocumented operations unavailable", () => {
    const base = {
      provider: "googleflow",
      method: "POST",
      dotPath: "v1.videos.upscale",
    };
    expect(estimateEndpoint(base)).toMatchObject({ usd: 0, status: "zero" });
    expect(
      estimateEndpoint({
        ...base,
        payload: { resolution: "4K" },
        costHints: { googleFlowPlan: "ultra" },
      }).usd
    ).toBeGreaterThan(0);
    expect(
      estimateEndpoint({ ...base, payload: { resolution: "4K" } }).status
    ).toBe("unavailable");
    for (const operation of ["gif", "concatenate"])
      expect(
        estimateEndpoint({ ...base, dotPath: `v1.videos.${operation}` })
      ).toMatchObject({ status: "unavailable", billing: { kind: "unpriced" } });
  });
});
