import { describe, it, expect } from "vitest";
import { extractActual } from "../../packages/provider/cost/src/actual";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  classifyEstimate,
  isCostPolicyKnown,
} from "../../packages/provider/cost/src/cost-tier";
import type {
  CostEstimate,
  CostHints,
  ProviderExchange,
} from "../../packages/provider/cost/src/types";

// Declared OpenAI Realtime usage (ac-ow167y). gpt-realtime-2.1 rates verified
// 2026-10-19, USD per million tokens: text 4 / 0.40 cached / 24 output, audio
// 32 / 0.40 / 64, image 5 / 0.50 (input only).

const RT = "gpt-realtime-2.1";

function rt(costHints?: CostHints): CostEstimate {
  return computeEstimate({
    provider: "openai",
    payload: { model: RT },
    costHints,
  });
}

function realtimeExchange(usage: unknown): ProviderExchange {
  return {
    provider: "openai",
    method: "POST",
    dotPath: "v1.realtime.calls",
    url: "https://api.openai.com/v1/realtime/calls",
    status: 200,
    requestBody: { model: RT },
    responseHeaders: {},
    responseBody: { type: "response.done", response: { usage } },
  };
}

function counts(
  inputTokens: number,
  cacheReadInputTokens: number,
  outputTokens: number,
  audio: [input: number, cached: number, output: number],
  image: [input: number, cached: number]
): CostHints {
  return {
    inputTokens,
    cacheReadInputTokens,
    outputTokens,
    audioInputTokens: audio[0],
    cacheReadAudioInputTokens: audio[1],
    audioOutputTokens: audio[2],
    imageInputTokens: image[0],
    cacheReadImageInputTokens: image[1],
  };
}

function expectUnknown(est: CostEstimate, warning: string): void {
  expect(est.usd).toBe(0);
  expect(est.source).toBe("declared-tokens+table");
  expect(est.breakdown.inputUsdPerMillion).toBeUndefined();
  expect(est.breakdown.modalities).toBeUndefined();
  expect(isCostPolicyKnown(est)).toBe(false);
  expect(classifyEstimate(est)).toBe("prohibitive");
  expect(est.warnings).toHaveLength(1);
  expect(est.warnings[0]).toContain(warning);
}

describe("extractActual openai realtime modality usage", () => {
  it("prices an explicit non-zero cached audio split", () => {
    const usage = {
      input_tokens: 10_000,
      output_tokens: 2_000,
      input_token_details: {
        audio_tokens: 8_000,
        image_tokens: 0,
        cached_tokens: 6_000,
        cached_tokens_details: { audio_tokens: 5_000, image_tokens: 0 },
      },
      output_token_details: { audio_tokens: 1_500 },
    };
    const hints = counts(10_000, 6_000, 2_000, [8_000, 5_000, 1_500], [0, 0]);
    const actual = extractActual(realtimeExchange(usage));
    expect(actual.usage.cacheReadAudioInputTokens).toBe(5_000);
    expect(actual.usage.cacheReadImageInputTokens).toBe(0);
    expect(actual.derivedUsd).toBeCloseTo(rt(hints).usd, 9);
    expect(actual.derivedUsd).toBeCloseTo(0.2104, 9);
  });
});

describe("openai gpt-realtime-2.1 fails closed", () => {
  it.each([
    [
      counts(100, 0, 10, [80, 0, 0], [30, 0]),
      "exceed costHints.inputTokens (100)",
    ],
    [
      counts(100, 10, 10, [5, 6, 0], [0, 0]),
      "cacheReadAudioInputTokens (6) exceeds",
    ],
    [
      counts(100, 10, 10, [0, 0, 0], [5, 6]),
      "cacheReadImageInputTokens (6) exceeds",
    ],
    [
      counts(100, 4, 10, [10, 5, 0], [0, 0]),
      "exceed costHints.cacheReadInputTokens (4)",
    ],
    [counts(100, 90, 10, [50, 0, 0], [0, 0]), "cached text tokens (90) exceed"],
    [counts(100, 0, 10, [0, 0, 11], [0, 0]), "audioOutputTokens (11) exceeds"],
  ])("refuses an inconsistent partition (%#)", (hints, warning) => {
    expectUnknown(rt(hints), warning);
  });

  it("refuses modality counts on a model without modality rates", () => {
    const sol = (extra: CostHints): CostEstimate =>
      computeEstimate({
        provider: "openai",
        payload: { model: "gpt-5.6-sol" },
        costHints: {
          inputTokens: 100,
          outputTokens: 10,
          cacheReadInputTokens: 0,
          cacheWriteInputTokens: 0,
          ...extra,
        },
      });
    expectUnknown(
      sol({ audioInputTokens: 5 }),
      "has no bundled audio-token rate"
    );
    expectUnknown(
      sol({ imageInputTokens: 5 }),
      "has no bundled image-token rate"
    );
    // Zero modality counts change nothing.
    expect(sol({ audioInputTokens: 0, imageInputTokens: 0 }).usd).toBeCloseTo(
      (100 * 5 + 10 * 30) / 1_000_000,
      9
    );
  });
});
