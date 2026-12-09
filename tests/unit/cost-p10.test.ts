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
  // ac-w03y60 AC-2: upstream runs veo-3.1-lite when POST /videos names no
  // model (veo-3.1-fast until Google retired it on 2026-12-05), and the
  // endpoint estimate prices that default. computeEstimate still needs a model.
  it("prices a Flow video with no model as the veo-3.1-lite default", () => {
    const base = {
      provider: "googleflow",
      method: "POST",
      dotPath: "v1.videos",
    };
    const pro = estimateEndpoint({ ...base, payload: { prompt: "a cat" } });
    expect(pro).toMatchObject({
      status: "priced",
      rateAsOf: "2026-07-20",
      breakdown: { units: 1, unit: "generations" },
      warnings: [],
    });
    expect(pro.usd).toBeCloseTo(0.2, 10);
    expect(
      estimateEndpoint({
        ...base,
        payload: { prompt: "a cat" },
        costHints: { googleFlowPlan: "ultra" },
      }).usd
    ).toBeCloseTo(0.04, 10);
    expect(estimateEndpoint(base).usd).toBeCloseTo(0.2, 10);
    // A named model is priced as itself, never as the default.
    expect(
      estimateEndpoint({
        ...base,
        payload: { model: "omni-flash-1.2", prompt: "a cat" },
      }).usd
    ).toBeCloseTo(0.48, 10);
    expect(
      computeEstimate({ provider: "googleflow", payload: { prompt: "a cat" } })
    ).toMatchObject({
      usd: 0,
      warnings: ["googleflow: endpoint or payload.model is required"],
    });
  });
  // ac-w03y60 AC-1: an edit without a slice length is priced through the
  // endpoint estimate at the 15 s upper bound on both Omni ids, with one
  // warning naming the three inputs that make it exact.
  it("prices a Flow edit without a slice length at the 15 s upper bound", () => {
    for (const model of ["omni-flash", "omni-flash-1.2"]) {
      const at = (resolution: string) =>
        estimateEndpoint({
          provider: "googleflow",
          method: "POST",
          dotPath: "v1.videos",
          payload: {
            model,
            prompt: "a cat",
            referenceVideo_1: "m",
            resolution,
          },
        });
      for (const [resolution, usd] of [
        ["720p", 1.2],
        ["360p", 0.4],
      ] as const) {
        const result = at(resolution);
        expect(result.status, `${model} ${resolution}`).toBe("priced");
        expect(result.usd, `${model} ${resolution}`).toBeCloseTo(usd, 10);
        expect(result.warnings, `${model} ${resolution}`).toHaveLength(1);
        for (const input of [
          "endFrameIndex_1",
          "costHints.durationSeconds",
          "costHints.inputDurationSeconds",
        ]) {
          expect(result.warnings[0], `${model} ${input}`).toContain(input);
        }
      }
    }
  });
  it("prices supported Flow upscale tiers and leaves undocumented operations unavailable", () => {
    const base = {
      provider: "googleflow",
      method: "POST",
      dotPath: "v1.videos.upscale",
    };
    // AC-4: without a valid inputDurationSeconds hint, 720p/1080p/omitted
    // quote the 15 s upper bound (5 credits) with one warning naming the hint.
    for (const payload of [
      undefined,
      {},
      { resolution: "1080p" },
      { resolution: "720p" },
    ]) {
      const unhinted = estimateEndpoint({ ...base, payload });
      expect(unhinted.status).toBe("priced");
      expect(unhinted.usd).toBeCloseTo(0.1, 10);
      expect(unhinted.warnings).toHaveLength(1);
      expect(unhinted.warnings[0]).toContain("costHints.inputDurationSeconds");
    }
    for (const [googleFlowPlan, expectedUsd] of [
      ["plus", 0.125],
      ["pro", 0.1],
      ["ultra-99", 0.05],
      ["ultra", 0.04],
    ] as const) {
      const planUpper = estimateEndpoint({
        ...base,
        costHints: { googleFlowPlan },
      });
      expect(planUpper.status, googleFlowPlan).toBe("priced");
      expect(planUpper.usd, googleFlowPlan).toBeCloseTo(expectedUsd, 10);
      expect(planUpper.warnings, googleFlowPlan).toHaveLength(1);
      expect(planUpper.warnings[0], googleFlowPlan).toContain(
        "costHints.inputDurationSeconds"
      );
    }
    // 0, negative, or NaN hint counts as no hint.
    for (const badHint of [0, -1, Number.NaN]) {
      const fallback = estimateEndpoint({
        ...base,
        costHints: { inputDurationSeconds: badHint },
      });
      expect(fallback.status, String(badHint)).toBe("priced");
      expect(fallback.usd, String(badHint)).toBeCloseTo(0.1, 10);
      expect(fallback.warnings, String(badHint)).toHaveLength(1);
      expect(fallback.warnings[0], String(badHint)).toContain(
        "costHints.inputDurationSeconds"
      );
    }
    // Valid hint <= 10 s: 720p and 1080p are free (status zero + zeroReason).
    for (const inputDurationSeconds of [8, 10]) {
      for (const payload of [
        undefined,
        { resolution: "1080p" },
        { resolution: "720p" },
      ]) {
        const free = estimateEndpoint({
          ...base,
          payload,
          costHints: { inputDurationSeconds },
        });
        expect(free).toMatchObject({
          usd: 0,
          status: "zero",
          warnings: [],
        });
        expect(free.zeroReason).toContain("10 seconds");
      }
    }
    // Valid hint 10 < d <= 15: ceil(d - 10) credits at 720p/1080p, no warnings.
    for (const [inputDurationSeconds, expectedUsd] of [
      [10.2, 0.02],
      [12, 0.04],
      [15, 0.1],
    ] as const) {
      const metered = estimateEndpoint({
        ...base,
        payload: { resolution: "720p" },
        costHints: { inputDurationSeconds },
      });
      expect(metered.status, String(inputDurationSeconds)).toBe("priced");
      expect(metered.usd, String(inputDurationSeconds)).toBeCloseTo(
        expectedUsd,
        10
      );
      expect(metered.warnings, String(inputDurationSeconds)).toEqual([]);
    }
    // Above 15 s fails closed with a warning naming 15 seconds.
    const tooLong = estimateEndpoint({
      ...base,
      costHints: { inputDurationSeconds: 16 },
    });
    expect(tooLong).toMatchObject({ usd: 0, status: "unavailable" });
    expect(tooLong.warnings).toHaveLength(1);
    expect(tooLong.warnings[0]).toContain("15 seconds");
    // 4K on Ultra plans: 50 credits up to 10 s, +5 cr/s above 10 (75 at 15 s).
    for (const [googleFlowPlan, at8, at15] of [
      ["ultra", 0.4, 0.6],
      ["ultra-99", 0.5, 0.75],
    ] as const) {
      const fourK8 = estimateEndpoint({
        ...base,
        payload: { resolution: "4K" },
        costHints: { googleFlowPlan, inputDurationSeconds: 8 },
      });
      expect(fourK8.status, `${googleFlowPlan} 8s`).toBe("priced");
      expect(fourK8.usd, `${googleFlowPlan} 8s`).toBeCloseTo(at8, 10);
      expect(fourK8.warnings, `${googleFlowPlan} 8s`).toEqual([]);

      const fourK15 = estimateEndpoint({
        ...base,
        payload: { resolution: "4K" },
        costHints: { googleFlowPlan, inputDurationSeconds: 15 },
      });
      expect(fourK15.status, `${googleFlowPlan} 15s`).toBe("priced");
      expect(fourK15.usd, `${googleFlowPlan} 15s`).toBeCloseTo(at15, 10);
      expect(fourK15.warnings, `${googleFlowPlan} 15s`).toEqual([]);

      const fourKNoHint = estimateEndpoint({
        ...base,
        payload: { resolution: "4K" },
        costHints: { googleFlowPlan },
      });
      expect(fourKNoHint.status, `${googleFlowPlan} no hint`).toBe("priced");
      expect(fourKNoHint.usd, `${googleFlowPlan} no hint`).toBeCloseTo(
        at15,
        10
      );
      expect(fourKNoHint.warnings, `${googleFlowPlan} no hint`).toHaveLength(1);
      expect(fourKNoHint.warnings[0], `${googleFlowPlan} no hint`).toContain(
        "costHints.inputDurationSeconds"
      );
    }
    // 4K on Pro and Plus, and unrecognized plans, remain unavailable.
    expect(
      estimateEndpoint({ ...base, payload: { resolution: "4K" } }).status
    ).toBe("unavailable");
    expect(
      estimateEndpoint({
        ...base,
        payload: { resolution: "4K" },
        costHints: { googleFlowPlan: "plus", inputDurationSeconds: 8 },
      }).status
    ).toBe("unavailable");
    expect(
      estimateEndpoint({
        ...base,
        costHints: { googleFlowPlan: "enterprise", inputDurationSeconds: 8 },
      }).status
    ).toBe("unavailable");
    for (const operation of ["gif", "concatenate"])
      expect(
        estimateEndpoint({ ...base, dotPath: `v1.videos.${operation}` })
      ).toMatchObject({ status: "unavailable", billing: { kind: "unpriced" } });
  });
});
