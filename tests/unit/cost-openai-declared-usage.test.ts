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

describe("openai gpt-5.6-sol declared usage", () => {
  it.each([
    [10_000, 0, 0, 2_000, 0.11],
    [15_000, 12_000, 3_000, 500, 0.03975],
    [272_000, 0, 0, 1_000, 1.39],
    [272_001, 0, 0, 1_000, 2.76501],
    [272_001, 200_000, 50_000, 1_000, 1.09001],
    [272_000, 200_000, 50_000, 1_000, 0.5525],
    [0, 0, 0, 0, 0],
    [15_000, 12_000, 3_000, 1_500, 0.06975],
  ])(
    "prices %i total / %i cached / %i written / %i output",
    (input, read, write, output, usd) => {
      const est = sol(usage(input, read, write, output));
      expect(est.usd).toBeCloseTo(usd, 9);
      expect(est.source).toBe("declared-tokens+table");
      expect(est.rateAsOf).toBe("2026-12-02");
      expect(est.warnings).toEqual([]);
    }
  );

  it("prices uncached input and output at the short-context rates", () => {
    const est = sol(usage(10_000, 0, 0, 2_000));
    expect(est.usd).toBeCloseTo(0.11, 9);
    expect(est.source).toBe("declared-tokens+table");
    expect(est.rateAsOf).toBe("2026-12-02");
    expect(est.warnings).toEqual([]);
    expect(est.breakdown).toEqual({
      inputTokens: 10_000,
      outputTokens: 2_000,
      unit: "tokens",
      inputUsdPerMillion: 5,
      outputUsdPerMillion: 30,
      cacheReadInputTokens: 0,
      cacheReadUsdPerMillion: 0.5,
      cacheWriteInputTokens: 0,
      cacheWriteUsdPerMillion: 6.25,
      contextTier: "short",
    });
  });

  // OpenAI's prompt-caching guide, request 2: 15,000 input tokens of which
  // 12,000 were read from the cache and 3,000 written to it.
  it("bills cached and cache-write tokens as disjoint subsets of the total", () => {
    const est = sol(usage(15_000, 12_000, 3_000, 500));
    // 0 x 5 + 12,000 x 0.50 + 3,000 x 6.25 + 500 x 30 = 39,750 per million
    expect(est.usd).toBeCloseTo(0.03975, 9);
    expect(est.breakdown.contextTier).toBe("short");
  });

  it("keeps exactly 272,000 input tokens on the short-context rates", () => {
    const est = sol(usage(272_000, 0, 0, 1_000));
    expect(est.usd).toBeCloseTo(1.39, 9);
    expect(est.breakdown.contextTier).toBe("short");
    expect(est.breakdown.inputUsdPerMillion).toBe(5);
  });

  it("bills the whole request long-context at 272,001 input tokens", () => {
    const est = sol(usage(272_001, 0, 0, 1_000));
    expect(est.usd).toBeCloseTo(2.76501, 9);
    expect(est.breakdown).toMatchObject({
      contextTier: "long",
      inputUsdPerMillion: 10,
      outputUsdPerMillion: 45,
      cacheReadUsdPerMillion: 1,
      cacheWriteUsdPerMillion: 12.5,
    });
  });

  it("selects the tier on total input, cached tokens included", () => {
    // 22,001 uncached + 200,000 cached + 50,000 written = 272,001 total.
    const long = sol(usage(272_001, 200_000, 50_000, 1_000));
    expect(long.usd).toBeCloseTo(1.09001, 9);
    expect(long.breakdown.contextTier).toBe("long");
    const short = sol(usage(272_000, 200_000, 50_000, 1_000));
    expect(short.usd).toBeCloseTo(0.5525, 9);
    expect(short.breakdown.contextTier).toBe("short");
  });

  it("accepts zero counts", () => {
    expect(sol(usage(0, 0, 0, 0)).usd).toBe(0);
    expect(isCostPolicyKnown(sol(usage(0, 0, 0, 0)))).toBe(true);
  });

  it("maps Responses and Chat Completions usage to the same price", () => {
    const responses = {
      input_tokens: 15_000,
      input_tokens_details: {
        cached_tokens: 12_000,
        cache_write_tokens: 3_000,
      },
      output_tokens: 1_500,
      output_tokens_details: { reasoning_tokens: 1_200 },
    };
    const chat = {
      prompt_tokens: 15_000,
      prompt_tokens_details: {
        cached_tokens: 12_000,
        cache_write_tokens: 3_000,
      },
      completion_tokens: 1_500,
      completion_tokens_details: { reasoning_tokens: 1_200 },
    };
    const fromResponses = sol({
      inputTokens: responses.input_tokens,
      cacheReadInputTokens: responses.input_tokens_details.cached_tokens,
      cacheWriteInputTokens: responses.input_tokens_details.cache_write_tokens,
      // output_tokens already includes the reasoning tokens.
      outputTokens: responses.output_tokens,
    });
    const fromChat = sol({
      inputTokens: chat.prompt_tokens,
      cacheReadInputTokens: chat.prompt_tokens_details.cached_tokens,
      cacheWriteInputTokens: chat.prompt_tokens_details.cache_write_tokens,
      outputTokens: chat.completion_tokens,
    });
    // 12,000 x 0.50 + 3,000 x 6.25 + 1,500 x 30 = 69,750 per million
    expect(fromResponses.usd).toBeCloseTo(0.06975, 9);
    expect(fromChat.usd).toBe(fromResponses.usd);
  });
});

describe("openai gpt-5.6-sol fails closed", () => {
  it("has no chars/4 heuristic estimate", () => {
    expectUnknown(
      sol(undefined, { max_output_tokens: 1_000 }),
      "costHints.inputTokens, costHints.outputTokens, " +
        "costHints.cacheReadInputTokens, costHints.cacheWriteInputTokens"
    );
    expectUnknown(sol({}), "a chars/4 estimate cannot see");
    // A non-usage hint does not opt in either.
    expectUnknown(sol({ durationSeconds: 5 }), "a chars/4 estimate cannot see");
  });

  it.each([
    [
      "outputTokens",
      { inputTokens: 10, cacheReadInputTokens: 0, cacheWriteInputTokens: 0 },
    ],
    [
      "cacheReadInputTokens",
      { inputTokens: 10, outputTokens: 1, cacheWriteInputTokens: 0 },
    ],
    [
      "cacheWriteInputTokens",
      { inputTokens: 10, outputTokens: 1, cacheReadInputTokens: 0 },
    ],
    [
      "inputTokens",
      { outputTokens: 1, cacheReadInputTokens: 0, cacheWriteInputTokens: 0 },
    ],
  ] as const)("requires %s", (field, hints) => {
    expectUnknown(sol(hints), `pass costHints.${field}`);
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, "100", null])(
    "rejects %s as a token count",
    (bad) => {
      const hints = {
        ...usage(10, 0, 0, 1),
        cacheWriteInputTokens: bad,
      } as unknown as CostHints;
      expectUnknown(
        sol(hints),
        "costHints.cacheWriteInputTokens must be a non-negative integer"
      );
    }
  );

  it("refuses cache subsets larger than the total input (double counting)", () => {
    // An uncached-only input count beside the cached subset.
    expectUnknown(
      sol(usage(3_000, 12_000, 0, 500)),
      "exceed costHints.inputTokens (3000)"
    );
    expectUnknown(sol(usage(15_000, 12_000, 3_001, 500)), "(15001) exceed");
  });

  it.each(["priority", "fast", "flex", "batch", "scale", "standard"])(
    "refuses the declared %s service tier",
    (tier) => {
      expectUnknown(
        sol({ ...usage(10, 0, 0, 1), serviceTier: tier }),
        `service tier "${tier}" is not bundled`
      );
    }
  );

  it("prices Standard service tiers and lets the response's tier win", () => {
    const base = sol(usage(10_000, 0, 0, 2_000)).usd;
    for (const serviceTier of ["default", "auto"]) {
      expect(sol({ ...usage(10_000, 0, 0, 2_000), serviceTier }).usd).toBe(
        base
      );
    }
    expect(sol(usage(10_000, 0, 0, 2_000), { service_tier: null }).usd).toBe(
      base
    );
    expectUnknown(
      sol(usage(10_000, 0, 0, 2_000), { service_tier: "flex" }),
      'service tier "flex" is not bundled'
    );
    // A Fast request downgraded by the ramp-rate limit reports "default"
    // and bills Standard rates.
    expect(
      sol(
        { ...usage(10_000, 0, 0, 2_000), serviceTier: "default" },
        { service_tier: "fast" }
      ).usd
    ).toBe(base);
  });

  it("refuses regional processing and prices regionalProcessing: false", () => {
    expectUnknown(
      sol({ ...usage(10, 0, 0, 1), regionalProcessing: true }),
      "regional processing (data residency) and FedRAMP"
    );
    expect(
      sol({ ...usage(10_000, 0, 0, 2_000), regionalProcessing: false }).usd
    ).toBeCloseTo(0.11, 9);
  });

  it("does not price unknown gpt-5.6 aliases", () => {
    for (const model of ["gpt-5.6", "gpt-5.6-unknown"]) {
      const est = computeEstimate({
        provider: "openai",
        payload: { model },
        costHints: usage(10, 0, 0, 1),
      });
      expectUnknown(est, `model '${model}' not found`);
    }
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
  it("prices declared input and output for a legacy row", () => {
    const est = computeEstimate({
      provider: "openai",
      payload: { model: "o4-mini" },
      costHints: { inputTokens: 1_000, outputTokens: 500 },
    });
    expect(est.usd).toBeCloseTo(0.0033, 9);
    expect(est.source).toBe("declared-tokens+table");
    expect(est.breakdown).toEqual({
      inputTokens: 1_000,
      outputTokens: 500,
      unit: "tokens",
      inputUsdPerMillion: 1.1,
      outputUsdPerMillion: 4.4,
    });
  });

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

  it("keeps the chars/4 heuristic when no usage is declared", () => {
    const payload = {
      model: "gpt-5",
      messages: [{ role: "user", content: "y".repeat(800) }],
      max_completion_tokens: 1000,
      service_tier: "default",
    };
    const plain = computeEstimate({ provider: "openai", payload });
    const hinted = computeEstimate({
      provider: "openai",
      payload,
      costHints: { durationSeconds: 5, serviceTier: "default" },
    });
    expect(plain.source).toBe("tokens-heuristic+table");
    expect(plain.usd).toBeCloseTo((200 * 1.25 + 1000 * 10) / 1_000_000, 9);
    expect(hinted).toEqual(plain);
  });
});

describe("declared usage routing", () => {
  it("prices Anthropic hints while preserving its no-hint heuristic", () => {
    const payload = {
      model: "claude-haiku-4-5",
      messages: [{ role: "user", content: "x".repeat(400) }],
      max_tokens: 200,
    };
    const plain = computeEstimate({ provider: "anthropic", payload });
    const hinted = computeEstimate({
      provider: "anthropic",
      payload,
      costHints: usage(5_000, 1_000, 1_000, 10),
    });
    expect(plain.source).toBe("tokens-heuristic+table");
    expect(hinted.source).toBe("declared-tokens+table");
    expect(hinted.usd).toBeCloseTo(0.0044, 12);
  });

  it("leaves the KIE declared-token models unchanged by cache counts", () => {
    const req = {
      provider: "kie" as const,
      payload: { model: "google/gemini-2-5-pro-tts" },
    };
    const plain = computeEstimate({
      ...req,
      costHints: { inputTokens: 1_000, outputTokens: 1_000 },
    });
    const hinted = computeEstimate({
      ...req,
      costHints: {
        inputTokens: 1_000,
        outputTokens: 1_000,
        cacheReadInputTokens: 500,
        cacheWriteInputTokens: 500,
        serviceTier: "flex",
        regionalProcessing: true,
      },
    });
    expect(hinted).toEqual(plain);
  });
});
