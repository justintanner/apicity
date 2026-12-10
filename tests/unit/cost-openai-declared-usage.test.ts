import { describe, it, expect } from "vitest";
import { createCost } from "../../packages/provider/cost/src/cost";
import {
  computeEstimate,
  evaluateDeclaredUsage,
} from "../../packages/provider/cost/src/compute";
import {
  classifyEstimate,
  isCostPolicyKnown,
} from "../../packages/provider/cost/src/cost-tier";
import type {
  CostEstimate,
  CostHints,
} from "../../packages/provider/cost/src/types";

// Declared OpenAI usage (ac-0y875w). Rates verified 2026-12-02, after the
// promotion ended on 2026-11-30: gpt-5.6-sol Standard short context
// 5 / 0.50 / 6.25 / 30 USD per million (input / cached input / cache writes /
// output); above 272,000 input tokens the whole request bills
// 10 / 1.00 / 12.50 / 45.

const SOL = "gpt-5.6-sol";

function sol(
  costHints?: CostHints,
  payload: Record<string, unknown> = {}
): CostEstimate {
  return computeEstimate({
    provider: "openai",
    payload: { model: SOL, input: "hi", ...payload },
    costHints,
  });
}

function usage(
  inputTokens: number,
  cacheReadInputTokens: number,
  cacheWriteInputTokens: number,
  outputTokens: number
): CostHints {
  return {
    inputTokens,
    cacheReadInputTokens,
    cacheWriteInputTokens,
    outputTokens,
  };
}

function expectUnknown(est: CostEstimate, warning: string): void {
  expect(est.usd).toBe(0);
  expect(est.source).toBe("declared-tokens+table");
  expect(est.breakdown.inputUsdPerMillion).toBeUndefined();
  expect(est.breakdown.outputUsdPerMillion).toBeUndefined();
  expect(isCostPolicyKnown(est)).toBe(false);
  expect(classifyEstimate(est)).toBe("prohibitive");
  expect(est.warnings).toHaveLength(1);
  expect(est.warnings[0]).toContain(warning);
}

describe("openai gpt-5.6-sol fails closed", () => {
  it("refuses regional processing and prices regionalProcessing: false", () => {
    expectUnknown(
      sol({ ...usage(10, 0, 0, 1), regionalProcessing: true }),
      "regional processing (data residency) and FedRAMP"
    );
    expect(
      sol({ ...usage(10_000, 0, 0, 2_000), regionalProcessing: false }).usd
    ).toBeCloseTo(0.11, 9);
  });

  it("guards Responses prompt_cache_options.ttl and prompt_cache_breakpoint.ttl across estimator entry points", () => {
    const cost = createCost();
    const twoThousandWrite = usage(2_000, 0, 2_000, 0);

    // Default and explicit 30m quote $0.0125 (2000 * $6.25 / 1M).
    for (const payload of [
      { model: SOL },
      { model: SOL, prompt_cache_options: {} },
      { model: SOL, prompt_cache_options: { ttl: "30m" } },
      { model: SOL, prompt_cache_options: { mode: "implicit", ttl: "30m" } },
      { model: SOL, prompt_cache_options: { mode: "explicit", ttl: "30m" } },
    ]) {
      const est = cost.estimate({
        provider: "openai",
        payload,
        costHints: twoThousandWrite,
      });
      expect(est.usd).toBeCloseTo(0.0125, 10);
      expect(est.warnings).toEqual([]);
      expect(
        evaluateDeclaredUsage("openai", SOL, payload, twoThousandWrite).usd
      ).toBeCloseTo(0.0125, 10);
    }

    // Exact ac-k0mwj9 reproduction: request-level prompt_cache_options.ttl "12h"
    // must fail closed rather than returning $0.0125 at the 30m rate.
    const request12h = {
      model: SOL,
      prompt_cache_options: { ttl: "12h" },
    };
    expectUnknown(
      cost.estimate({
        provider: "openai",
        payload: request12h,
        costHints: twoThousandWrite,
      }),
      "extended cache writes"
    );
    expectUnknown(
      evaluateDeclaredUsage("openai", SOL, request12h, twoThousandWrite),
      "extended cache writes"
    );

    // Implicit mode with 12h default still places a 12h implicit breakpoint
    // even when every explicit breakpoint overrides to 30m.
    expectUnknown(
      sol(twoThousandWrite, {
        prompt_cache_options: { mode: "implicit", ttl: "12h" },
        input: [
          {
            role: "developer",
            content: [
              {
                type: "input_text",
                text: "Shared instructions",
                prompt_cache_breakpoint: { mode: "explicit", ttl: "30m" },
              },
            ],
          },
        ],
      }),
      "extended cache writes"
    );

    // Explicit mode with 12h default fails closed when no visible input
    // breakpoints override it, or when any breakpoint omits ttl (mixed).
    expectUnknown(
      sol(twoThousandWrite, {
        prompt_cache_options: { mode: "explicit", ttl: "12h" },
      }),
      "extended cache writes"
    );
    expectUnknown(
      sol(twoThousandWrite, {
        prompt_cache_options: { mode: "explicit", ttl: "12h" },
        input: [
          {
            role: "developer",
            content: [
              {
                type: "input_text",
                text: "Short block",
                prompt_cache_breakpoint: { mode: "explicit", ttl: "30m" },
              },
            ],
          },
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: "Inherits 12h",
                prompt_cache_breakpoint: { mode: "explicit" },
              },
            ],
          },
        ],
      }),
      "extended cache writes"
    );

    // Explicit mode with 12h default prices at 30m when every visible input
    // breakpoint explicitly overrides to 30m and no prior history is attached.
    const allOverriddenTo30m = {
      model: SOL,
      prompt_cache_options: { mode: "explicit", ttl: "12h" },
      input: [
        {
          role: "developer",
          content: [
            {
              type: "input_text",
              text: "Shared instructions",
              prompt_cache_breakpoint: { mode: "explicit", ttl: "30m" },
            },
          ],
        },
      ],
    };
    expect(
      cost.estimate({
        provider: "openai",
        payload: allOverriddenTo30m,
        costHints: twoThousandWrite,
      }).usd
    ).toBeCloseTo(0.0125, 10);

    // Default or 30m request with a 12h breakpoint override (including mixed
    // 12h + 30m breakpoints) fails closed.
    for (const options of [
      undefined,
      { mode: "explicit", ttl: "30m" },
      { mode: "implicit", ttl: "30m" },
    ]) {
      expectUnknown(
        sol(twoThousandWrite, {
          ...(options ? { prompt_cache_options: options } : {}),
          input: [
            {
              role: "developer",
              content: [
                {
                  type: "input_text",
                  text: "Stable prefix",
                  prompt_cache_breakpoint: { mode: "explicit", ttl: "12h" },
                },
              ],
            },
            {
              role: "user",
              content: [
                {
                  type: "input_text",
                  text: "Session context",
                  prompt_cache_breakpoint: { mode: "explicit" },
                },
              ],
            },
          ],
        }),
        "extended cache writes"
      );
    }

    // Invalid TTL, mode, or malformed option/breakpoint values fail closed.
    for (const [patch, phrase] of [
      [{ prompt_cache_options: "12h" }, "prompt_cache_options must be"],
      [{ prompt_cache_options: { ttl: "1h" } }, "prompt_cache_options.ttl"],
      [{ prompt_cache_options: { mode: "auto" } }, "prompt_cache_options.mode"],
      [{ prompt_cache_retention: "48h" }, "prompt_cache_retention"],
      [
        {
          input: [
            {
              role: "user",
              content: [
                {
                  type: "input_text",
                  text: "x",
                  prompt_cache_breakpoint: { mode: "explicit", ttl: "1h" },
                },
              ],
            },
          ],
        },
        "prompt_cache_breakpoint.ttl",
      ],
      [
        {
          input: [
            {
              role: "user",
              content: [
                {
                  type: "input_text",
                  text: "x",
                  prompt_cache_breakpoint: "explicit",
                },
              ],
            },
          ],
        },
        "prompt_cache_breakpoint must be",
      ],
    ] as const) {
      expectUnknown(sol(twoThousandWrite, patch), phrase);
    }
  });
});

describe("openai declared usage on models without cache rates", () => {
  it("fails closed on a cache count the row has no rate for", () => {
    const est = computeEstimate({
      provider: "openai",
      payload: { model: "o4-mini" },
      costHints: {
        inputTokens: 1_000,
        outputTokens: 500,
        cacheReadInputTokens: 100,
      },
    });
    expectUnknown(est, "has no bundled cached-input rate");
    expectUnknown(
      computeEstimate({
        provider: "openai",
        payload: { model: "o4-mini" },
        costHints: {
          inputTokens: 1_000,
          outputTokens: 500,
          cacheWriteInputTokens: 100,
        },
      }),
      "has no bundled cache-write rate"
    );
    const zero = computeEstimate({
      provider: "openai",
      payload: { model: "o4-mini" },
      costHints: {
        inputTokens: 1_000,
        outputTokens: 500,
        cacheReadInputTokens: 0,
      },
    });
    expect(zero.usd).toBeCloseTo(0.0033, 9);
  });
});
