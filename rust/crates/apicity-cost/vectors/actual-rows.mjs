// One made-up answer for every row of the pricing tables, for `extractActual`:
// the recordings hold answers for some of the rows only.
//
// A per-unit row is asked with payloads `rowPayloads` finds, and its answer
// reports seconds, images and characters under every name a reader knows. A
// token row is answered with usage in the form its provider reports it.
import {
  PRICED_PROVIDERS,
  perUnitKeys,
  rowPayloads,
  tokenKeys,
} from "./payloads.mjs";
import { requestFor } from "./requests.mjs";

const PAYLOADS_PER_ROW = 5;

const URLS = {
  alibaba: () => "https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/x",
  fal: (key) => `https://fal.run/${key}`,
  google: (key) =>
    `https://aiplatform.googleapis.com/v1/publishers/google/models/${key}:generateContent`,
};

const urlOf = (provider, key) =>
  (URLS[provider] ?? (() => `https://api.example.com/${provider}`))(key);

const UNIT_ANSWERS = [
  { duration: 7.5, image_count: 3 },
  { image_count: 3 },
  {},
];

/** One finished answer that reports the units under every known name. */
function unitAnswer(key, usage) {
  const { duration } = usage;
  return {
    model: key,
    data: { model: key, status: "completed", timings: { inference: 1 } },
    usage,
    ...(duration !== undefined
      ? { audio_duration_secs: duration, video: { duration } }
      : {}),
    metadata: { charging: { tts_usage: { total_characters: 90 } } },
  };
}

function unitExchange(provider, key, state, index) {
  const { payload } = requestFor(provider, key, state, 0);
  return {
    provider,
    dotPath: null,
    method: "POST",
    url: urlOf(provider, key),
    status: 200,
    requestBody: { ...payload, model: key },
    responseHeaders: { "x-fal-billable-units": "2.5", "character-cost": "12" },
    responseBody: unitAnswer(key, UNIT_ANSWERS[index % UNIT_ANSWERS.length]),
  };
}

/** `count` items of a list, taken evenly from its start to its end. */
function spread(list, count) {
  if (list.length <= count) return list;
  const step = (list.length - 1) / (count - 1);
  return Array.from({ length: count }, (_, at) => list[Math.round(at * step)]);
}

const messagesUsage = {
  input_tokens: 900,
  output_tokens: 70,
  cache_read_input_tokens: 100,
  cache_creation_input_tokens: 40,
};

const chatUsage = {
  prompt_tokens: 1000,
  completion_tokens: 70,
  prompt_tokens_details: { cached_tokens: 100 },
};

const textCount = (tokenCount) => [{ modality: "TEXT", tokenCount }];

const googleUsage = {
  promptTokenCount: 1000,
  candidatesTokenCount: 60,
  thoughtsTokenCount: 10,
  cachedContentTokenCount: 100,
  promptTokensDetails: textCount(1000),
  candidatesTokensDetails: textCount(60),
  cacheTokensDetails: textCount(100),
};

const longer = (usage) =>
  JSON.parse(JSON.stringify(usage), (_, value) =>
    typeof value === "number" ? value * 1000 : value
  );

function tokenAnswers(provider, key) {
  if (provider === "google") {
    return [googleUsage, longer(googleUsage)].map((usageMetadata) => ({
      modelVersion: key,
      usageMetadata,
    }));
  }
  const usages = [messagesUsage, chatUsage];
  return [...usages, ...usages.map(longer)].map((usage) => ({
    model: key,
    usage,
  }));
}

function tokenExchange(provider, key, responseBody) {
  return {
    provider,
    dotPath: null,
    method: "POST",
    url: urlOf(provider, key),
    status: 200,
    requestBody: { model: key },
    responseHeaders: {},
    responseBody,
  };
}

/** `[id, exchange]` for every row. */
export function rowExchanges() {
  return PRICED_PROVIDERS.flatMap((provider) => [
    ...perUnitKeys(provider).flatMap((key) =>
      spread(rowPayloads(provider, key), PAYLOADS_PER_ROW).map(
        (state, index) => [
          `row|${provider}|${key}|${index}`,
          unitExchange(provider, key, state, index),
        ]
      )
    ),
    ...tokenKeys(provider).flatMap((key) =>
      tokenAnswers(provider, key).map((body, index) => [
        `row|${provider}|${key}|${index}`,
        tokenExchange(provider, key, body),
      ])
    ),
  ]);
}
