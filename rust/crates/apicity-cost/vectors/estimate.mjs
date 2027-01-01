// Vectors for `computeEstimate` and the rules beneath it.
//
//   estimate-rows    every per-unit row, over the cases `rowPayloads` finds
//   estimate-tokens  every token row: text only, declared usage, and each way
//                    a declared usage can be wrong
//   estimate-routes  what the providers' routes decide before a row is read:
//                    scopes, base URLs, tiers, caches, unknown models
//   estimate-mixed   repeatable random requests that put awkward values and
//                    unrelated fields together
//   estimate-parts   the exported rules called directly
//
// The Rust side replays them in tests/estimate_vectors.rs.
import { load, randomSource, vector, writeVectors } from "./lib.mjs";
import {
  PRICED_PROVIDERS,
  perUnitKeys,
  rowPayloads,
  tokenKeys,
} from "./payloads.mjs";
import { request, requestFor } from "./requests.mjs";

const { PRICING } = await load("pricing/index");
const { computeEstimate, evaluateDeclaredUsage } = await load("compute");
const { ALIBABA_CHAT } = await load("pricing/alibaba-chat");
const { ALIBABA_SCOPED_MEDIA_ROWS, ALIBABA_SCOPED_TOKEN_RATES } =
  await load("pricing/alibaba");
const { FAL_DYNAMIC_PRICING_ENDPOINTS } = await load("pricing/fal");
const { GOOGLE_MULTI_REGION_MODELS } = await load("pricing/google");
const { FIREWORKS_EMBEDDING_RATES } = await load("pricing/fireworks");

function estimateVector(id, input) {
  return vector(id, "computeEstimate", input, () => computeEstimate(input));
}

function numbered(prefix, requests) {
  return requests.map((input, index) =>
    estimateVector(`${prefix}|${index}`, input)
  );
}

// ---------------------------------------------------------------------------
// Per-unit rows.

function rowVectors() {
  return PRICED_PROVIDERS.flatMap((provider) =>
    perUnitKeys(provider).flatMap((key) =>
      numbered(
        `row|${provider}|${key}`,
        rowPayloads(provider, key).map((state, index) =>
          requestFor(provider, key, state, index)
        )
      )
    )
  );
}

// ---------------------------------------------------------------------------
// Token rows.

const CHAT = {
  messages: [
    { role: "system", content: "You are terse." },
    {
      role: "user",
      content: [
        {
          type: "text",
          text: "What is in this picture, na\u00efve \u{1f98e}?",
        },
        { type: "image_url", image_url: { url: "https://example.com/a.png" } },
      ],
    },
    { role: "assistant", content: "A monitor lizard." },
  ],
};

const COUNT_FIELDS = [
  "inputTokens",
  "outputTokens",
  "cacheReadInputTokens",
  "cacheWriteInputTokens",
  "cacheWrite1hInputTokens",
  "audioInputTokens",
  "imageInputTokens",
  "videoInputTokens",
  "cacheReadAudioInputTokens",
  "cacheReadImageInputTokens",
  "cacheReadVideoInputTokens",
  "audioOutputTokens",
  "imageOutputTokens",
  "videoOutputTokens",
];

const TITLE = { audio: "Audio", image: "Image", video: "Video" };

function modalityUsage(name, rate) {
  return {
    [`${name}InputTokens`]: 1100,
    ...(rate.cacheRead !== undefined
      ? { [`cacheRead${TITLE[name]}InputTokens`]: 70 }
      : {}),
    ...(rate.output !== undefined ? { [`${name}OutputTokens`]: 230 } : {}),
  };
}

/** A usage that gives a row every count it asks for. */
function wholeUsage(entry) {
  const { rate, modalityRates } = entry;
  const writes = rate.cacheWrite ?? rate.cacheWrite5m;
  const modalities = Object.entries(modalityRates ?? {}).map(([name, own]) =>
    modalityUsage(name, own)
  );
  return Object.assign(
    { inputTokens: 12345, outputTokens: 1777 },
    rate.cacheRead !== undefined ? { cacheReadInputTokens: 2048 } : {},
    writes !== undefined ? { cacheWriteInputTokens: 1031 } : {},
    ...modalities
  );
}

function scaled(usage, factor) {
  return Object.fromEntries(
    Object.entries(usage).map(([field, count]) => [field, count * factor])
  );
}

function without(object, field) {
  return Object.fromEntries(
    Object.entries(object).filter(([key]) => key !== field)
  );
}

/** Usages at each side of the row's long-context boundary. */
function boundaryUsages(entry, usage) {
  const above = entry.longContext?.aboveInputTokens;
  if (above === undefined) return [];
  return [above - 1, above, above + 1, above * 3].map((inputTokens) => ({
    ...usage,
    inputTokens,
  }));
}

/** What every token row is asked. */
function commonTokenStates(entry) {
  const usage = wholeUsage(entry);
  return [
    { payload: { ...CHAT, max_tokens: 1000 } },
    { payload: CHAT },
    { payload: { input: "Hello, world", max_output_tokens: 0 } },
    { payload: { ...CHAT, tools: [{ type: "function" }] }, hints: usage },
    { payload: {}, hints: scaled(usage, 0) },
    { payload: {}, hints: scaled(usage, 97) },
    { payload: {}, hints: scaled(usage, 1e10) },
    { payload: {}, hints: { inputTokens: 1000, outputTokens: 7 } },
    { payload: {}, hints: { ...usage, inputTokens: 1 } },
    { payload: { service_tier: "priority" }, hints: usage },
    { payload: {}, hints: { ...usage, regionalProcessing: true } },
    ...boundaryUsages(entry, usage).map((hints) => ({ payload: {}, hints })),
  ];
}

const BAD_COUNTS = [-1, 1.5, "5", null, true, 2 ** 53, 1e300, [], {}];

const TIERS = [
  "default",
  "auto",
  "priority",
  "flex",
  "batch",
  "",
  null,
  5,
  { b: 1, 10: "x", 2: null, a: [true, "\u2028"] },
];

const REGIONS = [true, false, "us", null, 0];

/** One declared count changed at a time, to each awkward value. */
function wrongCounts(usage) {
  return COUNT_FIELDS.flatMap((field) => [
    without(usage, field),
    { [field]: 5 },
    { ...usage, [field]: 0 },
    { ...usage, [field]: 60 },
    { ...usage, [field]: 1500 },
    { ...usage, [field]: 20000 },
    ...BAD_COUNTS.map((count) => ({ ...usage, [field]: count })),
  ]);
}

/** What one row of each shape is asked as well. */
function closeTokenStates(entry) {
  const usage = wholeUsage(entry);
  return [
    ...wrongCounts(usage).map((hints) => ({ payload: {}, hints })),
    ...TIERS.flatMap((tier) => [
      { payload: { service_tier: tier }, hints: usage },
      { payload: {}, hints: { ...usage, serviceTier: tier } },
      { payload: { service_tier: tier, ...CHAT, max_tokens: 9 } },
    ]),
    ...REGIONS.map((region) => ({
      payload: {},
      hints: { ...usage, regionalProcessing: region },
    })),
    { payload: { ...CHAT, tools: [] }, hints: usage },
    { payload: { speed: "fast" }, hints: usage },
    { payload: { speed: "standard" }, hints: usage },
    { payload: { inference_geo: "us" }, hints: usage },
    { payload: { inference_geo: "global" }, hints: usage },
    { payload: {}, hints: {} },
    { payload: { ...CHAT, max_tokens: 5 }, hints: {} },
    { payload: {}, hints: { durationSeconds: 5 } },
  ];
}

function rowShape(provider, entry) {
  const modalities = Object.entries(entry.modalityRates ?? {}).map(
    ([name, rate]) => `${name}:${Object.keys(rate)}`
  );
  return [
    provider,
    Object.keys(entry.rate),
    entry.longContext !== undefined,
    ...modalities,
  ].join(" ");
}

function tokenVectors() {
  const shapes = new Set();
  return PRICED_PROVIDERS.flatMap((provider) =>
    tokenKeys(provider).flatMap((key) => {
      const entry = PRICING[provider][key];
      const shape = rowShape(provider, entry);
      const states = shapes.has(shape)
        ? commonTokenStates(entry)
        : [...commonTokenStates(entry), ...closeTokenStates(entry)];
      shapes.add(shape);
      return numbered(
        `tokens|${provider}|${key}`,
        states.map((state, index) => requestFor(provider, key, state, index))
      );
    })
  );
}

// ---------------------------------------------------------------------------
// Routes: Alibaba.

const ALIBABA_SCOPES = [
  "International",
  "Chinese mainland",
  "Global",
  "US",
  "EU",
  "Japan",
  "Hong Kong",
];

const ALIBABA_URLS = [
  "https://dashscope.aliyuncs.com",
  "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
  "https://ws-1.cn-beijing.maas.aliyuncs.com",
  "https://ws-1.ap-southeast-1.maas.aliyuncs.com/x?y#z",
  "https://a.b.ap-southeast-1.maas.aliyuncs.com",
  "https://ws-1.us-east-1.maas.aliyuncs.com",
  "https://ws-1.eu-central-1.maas.aliyuncs.com",
  "https://token-plan.ap-southeast-1.maas.aliyuncs.com",
  "https://token-plan.ap-southeast-1.maas.aliyuncs.com./v1",
  "HTTPS://DashScope.AliyunCS.com:443",
  "https://user:pw@dashscope.aliyuncs.com:8443/",
  "https://dashscope-us.aliyuncs.com",
  "https://example.com",
  "http://localhost:8080",
  "https://127.1/",
  "https://[::1]/",
  "https://b\u00fccher.example",
  "dashscope.aliyuncs.com",
  "not a url",
  "",
  "//dashscope.aliyuncs.com",
  "https://",
];

const THINKING = [undefined, true, false, "true"];

/** The input counts at each side of a scope's published tiers. */
function tierCounts(rows) {
  const edges = rows.flatMap(([low, high]) => [low, high]);
  return [...new Set(edges)]
    .filter((edge) => Number.isSafeInteger(edge))
    .flatMap((edge) => [edge, edge + 1]);
}

function alibabaChatRequests() {
  return Object.entries(ALIBABA_CHAT).flatMap(([model, scopes]) =>
    Object.entries(scopes).flatMap(([scope, rows]) =>
      tierCounts(rows).flatMap((inputTokens) =>
        THINKING.map((thinking) =>
          request("alibaba", {
            payload: {
              model,
              ...(thinking !== undefined ? { enable_thinking: thinking } : {}),
            },
            costHints: {
              alibabaDeploymentScope: scope,
              inputTokens,
              outputTokens: 321,
            },
          })
        )
      )
    )
  );
}

function alibabaScopedRequests() {
  const usage = {
    inputTokens: 900,
    outputTokens: 80,
    audioInputTokens: 500,
    audioOutputTokens: 60,
  };
  return Object.keys(ALIBABA_SCOPED_TOKEN_RATES).flatMap((model) =>
    ALIBABA_SCOPES.flatMap((scope) =>
      [
        { inputTokens: 900, outputTokens: 80 },
        usage,
        { ...usage, imageInputTokens: 1 },
      ].map((counts) =>
        request("alibaba", {
          payload: { model, modalities: ["text", "audio"] },
          costHints: { alibabaDeploymentScope: scope, ...counts },
        })
      )
    )
  );
}

function alibabaUrlRequests() {
  const media = perUnitKeys("alibaba");
  const models = [
    Object.keys(ALIBABA_CHAT)[0],
    media[0],
    media.find((key) => key.endsWith("-us")),
    "nope",
    "constructor",
    "",
  ];
  const hints = [
    undefined,
    ...[...ALIBABA_SCOPES, "Mars", 5, null].map((alibabaDeploymentScope) => ({
      alibabaDeploymentScope,
      inputTokens: 10,
      outputTokens: 10,
    })),
  ];
  const one = models.flatMap((model) =>
    [undefined, ...ALIBABA_URLS].map((baseURL) =>
      request("alibaba", { payload: { model }, baseURL })
    )
  );
  const both = hints.flatMap((costHints) =>
    [undefined, ...ALIBABA_URLS.slice(0, 8)].flatMap((baseURL) =>
      models
        .slice(0, 3)
        .map((model) =>
          request("alibaba", { payload: { model }, baseURL, costHints })
        )
    )
  );
  return [...one, ...both];
}

/** A payload wrapped the way the asynchronous task endpoints take it. */
function alibabaNestedRequests() {
  const [model] = perUnitKeys("alibaba");
  const payload = { parameters: { resolution: "720P", duration: 5 } };
  const baseURL = ALIBABA_URLS[1];
  return [
    { payload: { model, ...payload } },
    payload,
    {},
    { model },
    { model: "", payload: { model } },
    { model: 5, payload: { model, ...payload } },
    { payload: [model] },
  ].map((wrapped) => request("alibaba", { payload: wrapped, baseURL }));
}

// ---------------------------------------------------------------------------
// Routes: scoped payloads (Alibaba chat and Google).

const SCOPED_PAYLOADS = [
  {},
  { contents: [{ parts: [{ text: "hi" }] }] },
  { contents: [{ parts: [{ inlineData: { mimeType: "image/png" } }] }] },
  { contents: [{ parts: [{ inlineData: { mimeType: " IMAGE/PNG " } }] }] },
  { contents: [{ parts: [{ inlineData: { mimeType: "audio/wav" } }] }] },
  { contents: [{ parts: [{ fileData: { mimeType: "video/mp4" } }] }] },
  { contents: [{ parts: [{ fileData: { mimeType: 5 } }] }] },
  { contents: [{ parts: [{ inlineData: "image/png" }] }] },
  { contents: [{ parts: [{ inline_data: { mimeType: "image/png" } }] }] },
  { messages: [{ content: [{ type: "image", source: {} }] }] },
  { messages: [{ content: [{ type: "video" }] }] },
  { messages: [{ content: [{ type: "audio" }] }] },
  { messages: [{ content: [{ type: "image_url", image_url: {} }] }] },
  { messages: [{ content: [{ type: "input_audio", input_audio: 1 }] }] },
  { image: null },
  { generationConfig: { responseModalities: ["TEXT"] } },
  { generationConfig: { responseModalities: ["IMAGE", "text"] } },
  { generationConfig: { responseModalities: ["AUDIO"] } },
  { generationConfig: { responseModalities: ["VIDEO"] } },
  { generationConfig: { responseModalities: "TEXT" } },
  { generationConfig: { responseModalities: null } },
  { generationConfig: { responseModalities: [] } },
  { generationConfig: null, response_modalities: ["image"] },
  { generationConfig: "x", modalities: ["audio"] },
  { modalities: ["text", "image"] },
  { service_tier: "deferred" },
  { service_tier: "flex" },
  { tools: [{}] },
];

/** One Google model of each shape of token row. */
function googleModels() {
  const byShape = new Map();
  for (const key of tokenKeys("google")) {
    const shape = rowShape("google", PRICING.google[key]);
    if (!byShape.has(shape)) byShape.set(shape, key);
  }
  return [...byShape.values()];
}

function googleRequests() {
  return googleModels().flatMap((model) => {
    const costHints = wholeUsage(PRICING.google[model]);
    return [
      ...SCOPED_PAYLOADS.map((payload) =>
        request("google", { payload, endpoint: model, costHints })
      ),
      request("google", {
        payload: { model },
        costHints: { ...costHints, serviceTier: "batch" },
      }),
      request("google", {
        payload: { model },
        costHints: { ...costHints, imageInputTokens: 1 },
      }),
    ];
  });
}

const GOOGLE_URLS = [
  "https://aiplatform.googleapis.com",
  "https://aiplatform.googleapis.com/v1/projects/p/locations/global/x",
  "https://aiplatform.googleapis.com/v1/projects/p/locations/us-east1/x",
  "https://us-central1-aiplatform.googleapis.com/v1",
  "https://aiplatform.us.rep.googleapis.com",
  "https://aiplatform.eu.rep.googleapis.com/v1/projects/p/locations/eu",
  "https://aiplatform.eu.rep.googleapis.com/v1/projects/p/locations/us/",
  "https://aiplatform.asia.rep.googleapis.com",
  "https://generativelanguage.googleapis.com",
  "https://AIPLATFORM.googleapis.com/a/../locations/global",
  "nope",
  "",
];

function googleUrlRequests() {
  const listed = Object.keys(GOOGLE_MULTI_REGION_MODELS);
  const plain = tokenKeys("google").find((key) => !listed.includes(key));
  const models = [
    ...listed,
    plain,
    perUnitKeys("google")[0],
    "nope",
    "toString",
  ];
  return models.flatMap((model) =>
    GOOGLE_URLS.map((baseURL) =>
      request("google", {
        payload: {},
        endpoint: model,
        baseURL,
        costHints: { inputTokens: 100, outputTokens: 10 },
      })
    )
  );
}

function alibabaScopedPayloadRequests() {
  const [model] = Object.keys(ALIBABA_CHAT);
  const audio = Object.keys(ALIBABA_SCOPED_TOKEN_RATES)[1];
  const usage = { inputTokens: 10, outputTokens: 5 };
  return [model, audio].flatMap((name) =>
    SCOPED_PAYLOADS.map((payload) =>
      request("alibaba", {
        payload: { model: name, enable_thinking: false, ...payload },
        costHints: usage,
      })
    )
  );
}

// ---------------------------------------------------------------------------
// Routes: caches.

const breakpoint = (value) => ({
  input: [
    { role: "user", content: [{ type: "input_text", text: "hi" }] },
    { role: "user", content: [{ prompt_cache_breakpoint: value }] },
  ],
});

const OPENAI_CACHE_PAYLOADS = [
  ...[null, "in_memory", "30m", "12h", "24h", "1h", 5, {}].map((value) => ({
    prompt_cache_retention: value,
  })),
  ...[null, {}, "x", [], { mode: null, ttl: null }].map((value) => ({
    prompt_cache_options: value,
  })),
  ...["implicit", "explicit", "other", 5].flatMap((mode) =>
    [undefined, "30m", "12h", "24h", "5m", 0].map((ttl) => ({
      prompt_cache_options: { mode, ...(ttl !== undefined ? { ttl } : {}) },
      ...breakpoint({ mode: "explicit", ttl: "30m" }),
    }))
  ),
  ...[
    null,
    "x",
    [],
    {},
    { mode: "explicit" },
    { mode: "implicit" },
    { mode: null, ttl: null },
    { ttl: "30m" },
    { ttl: "12h" },
    { ttl: "24h" },
    { ttl: "5m" },
    { ttl: { a: 1 } },
  ].flatMap((value) => [
    breakpoint(value),
    { ...breakpoint(value), prompt_cache_options: { ttl: "12h" } },
    {
      ...breakpoint(value),
      prompt_cache_options: { mode: "explicit", ttl: "12h" },
    },
  ]),
  ...["", null, "resp_1", { id: "conv_1" }].flatMap((value) => [
    {
      ...breakpoint({ ttl: "30m" }),
      prompt_cache_options: { mode: "explicit", ttl: "12h" },
      previous_response_id: value,
    },
    {
      ...breakpoint({ ttl: "30m" }),
      prompt_cache_options: { mode: "explicit", ttl: "12h" },
      conversation: value,
    },
  ]),
  { prompt_cache_options: { mode: "explicit", ttl: "12h" }, input: "text" },
  { prompt_cache_options: { mode: "explicit", ttl: "12h" }, input: [] },
];

const cached = (ttl) => ({
  type: "text",
  text: "x",
  cache_control: { type: "ephemeral", ...(ttl !== undefined ? { ttl } : {}) },
});

const ANTHROPIC_CACHE_PAYLOADS = [
  {},
  { cache_control: { type: "ephemeral" } },
  { cache_control: { type: "ephemeral", ttl: "1h" } },
  { cache_control: "1h" },
  { cache_control: null },
  { cache_control: [{ ttl: "1h" }] },
  ...[undefined, "5m", "1h", "2h", 5, null].flatMap((ttl) => [
    { system: [cached(ttl)] },
    { messages: [{ role: "user", content: [cached("1h"), cached(ttl)] }] },
    { tools: [{ name: "t", cache_control: { ttl } }] },
  ]),
];

function cacheRequests() {
  const openai = tokenKeys("openai");
  const plain = openai.find(
    (key) => PRICING.openai[key].rate.cacheWrite === undefined
  );
  const written = openai.find(
    (key) => PRICING.openai[key].rate.cacheWrite !== undefined
  );
  const [anthropic] = tokenKeys("anthropic");
  const usage = wholeUsage(PRICING.anthropic[anthropic]);
  const hours = [undefined, 0, 1031, 1032, -1, "5"];
  return [
    ...[plain, written].flatMap((model) =>
      OPENAI_CACHE_PAYLOADS.map((payload) =>
        request("openai", {
          payload: { model, ...payload },
          costHints: wholeUsage(PRICING.openai[model]),
        })
      )
    ),
    ...OPENAI_CACHE_PAYLOADS.map((payload) =>
      request("openai", { payload: { model: plain, ...payload } })
    ),
    ...ANTHROPIC_CACHE_PAYLOADS.flatMap((payload) => [
      request("anthropic", { payload: { model: anthropic, ...payload } }),
      ...tokenKeys("kimicoding").map((model) =>
        request("kimicoding", { payload: { model, ...payload } })
      ),
      ...hours.map((cacheWrite1hInputTokens) =>
        request("anthropic", {
          payload: { model: anthropic, ...payload },
          costHints: { ...usage, cacheWrite1hInputTokens },
        })
      ),
    ]),
  ];
}

// ---------------------------------------------------------------------------
// Routes: texts and single providers.

const TEXT_PAYLOADS = [
  {},
  { prompt: "one two three" },
  { text: "one two three" },
  { input: "one two three" },
  { input: ["one", "two"] },
  { input: [{ role: "user", content: "one" }] },
  { input: [{ content: [{ type: "input_text", text: "one" }] }] },
  { messages: "one" },
  { messages: [] },
  { messages: [null, 5, "x", {}, { content: null }, { content: "abc" }] },
  {
    messages: [
      { content: [null, { type: "text" }, { type: "text", text: 5 }] },
    ],
  },
  {
    messages: [{ content: [{ type: "output_text", text: "\u{1f98e}\u00e9" }] }],
  },
  { messages: [{ content: "a" }], prompt: "b", text: "c", input: "d" },
  { instructions: "Be brief.", input: "one" },
  { instructions: "", input: "one" },
  { instructions: 5, prompt: "one" },
  { system: "Be brief.", messages: [{ content: "one" }] },
  { system: [{ text: "a" }, null, { text: 5 }, { text: "b" }], messages: [] },
  { system: "", messages: [{ content: "one" }] },
  { prompt: "x", max_tokens: 10, max_output_tokens: 20 },
  { prompt: "x", max_tokens: "10", max_output_tokens: 20 },
  { prompt: "x", max_completion_tokens: 30 },
  { prompt: "x", max_tokens: -5 },
  { prompt: "x", max_tokens: 1.5 },
  { prompt: "\u4f60\u597d".repeat(50), max_tokens: 1e15 },
];

const CHAT_PROVIDERS = [
  "openai",
  "xai",
  "anthropic",
  "fireworks",
  "kimicoding",
  "zaicoding",
  "alibaba",
  "google",
];

const ODD_MODELS = [
  undefined,
  "",
  5,
  null,
  "nope",
  "constructor",
  "toString",
  "hasOwnProperty",
  "__proto__",
];

function textRequests() {
  return CHAT_PROVIDERS.flatMap((provider) => {
    const [first] = tokenKeys(provider).filter(
      (key) =>
        PRICING[provider][key].rate.cacheWrite === undefined &&
        PRICING[provider][key].longContext === undefined
    );
    const model = first ?? tokenKeys(provider)[0];
    return [
      ...TEXT_PAYLOADS.map((payload) =>
        request(provider, { payload: { model, ...payload } })
      ),
      ...ODD_MODELS.flatMap((odd) =>
        [undefined, { inputTokens: 100, outputTokens: 10 }].map((costHints) =>
          request(provider, {
            payload: odd === undefined ? {} : { model: odd, prompt: "x" },
            costHints,
          })
        )
      ),
    ];
  });
}

/** A key no table has, and the names every object inherits, by endpoint. */
function oddEndpointRequests() {
  const names = [undefined, "", "nope", "constructor", "__proto__", "valueOf"];
  return PRICED_PROVIDERS.flatMap((provider) =>
    names.flatMap((endpoint) => [
      request(provider, { payload: {}, endpoint }),
      request(provider, { payload: { model: "nope" }, endpoint }),
      request(provider, { payload: { model_id: "toString" }, endpoint }),
    ])
  );
}

const EMBEDDING_INPUTS = [
  undefined,
  "",
  "one two three",
  [],
  ["one", "two three"],
  ["one", ""],
  [1, 2, 3],
  [1, -2],
  [1, 2.5],
  [[1, 2], [3]],
  [[1, 2], []],
  [[1, "2"]],
  ["one", 2],
  5,
  {},
];

function fireworksRequests() {
  const embeddings = Object.keys(FIREWORKS_EMBEDDING_RATES);
  const models = [...embeddings, tokenKeys("fireworks")[0]];
  const endpoints = [undefined, "chat", "embeddings", "rerank", "images", ""];
  const usages = [
    undefined,
    { inputTokens: 40 },
    { inputTokens: 40, outputTokens: 0 },
    { inputTokens: 40, outputTokens: 5 },
    { serviceTier: "priority" },
    { serviceTier: "batch" },
    { regionalProcessing: true },
  ];
  return models.flatMap((model) => [
    ...endpoints.flatMap((endpoint) =>
      usages.map((costHints) =>
        request("fireworks", {
          payload: { model, input: "one two three" },
          endpoint,
          costHints,
        })
      )
    ),
    ...EMBEDDING_INPUTS.map((input) =>
      request("fireworks", {
        payload: { model, ...(input !== undefined ? { input } : {}) },
        endpoint: "embeddings",
      })
    ),
  ]);
}

function s3Requests() {
  const keys = [...perUnitKeys("s3"), undefined, "nope"];
  const payloads = [
    {},
    { region: "us-east-1" },
    { region: "eu-west-1" },
    { region: null },
    { storageClass: "STANDARD" },
    { storageClass: "EXPRESS_ONEZONE" },
    { storageClass: "GLACIER", region: "ap-southeast-1" },
  ];
  return keys.flatMap((endpoint) =>
    payloads.map((payload) => request("s3", { payload, endpoint }))
  );
}

function xaiRequests() {
  const fixed = [
    "text-to-speech",
    "speech-to-text",
    "speech-to-text-streaming",
    "collections-search",
    "file-download",
  ];
  const processing = [
    ...TIERS.map((serviceTier) => ({ serviceTier })),
    ...REGIONS.map((regionalProcessing) => ({ regionalProcessing })),
  ];
  const payload = { text: "hello", input: "hello", duration: 5 };
  const priority = tokenKeys("xai").flatMap((model) =>
    [
      { serviceTier: "priority" },
      { regionalProcessing: true },
      { serviceTier: "priority", regionalProcessing: true },
    ].map((hints) =>
      request("xai", {
        payload: { model, ...CHAT, max_tokens: 77, tools: [{}] },
        costHints: hints,
      })
    )
  );
  return [
    ...priority,
    ...fixed.flatMap((endpoint) =>
      processing.map((costHints) =>
        request("xai", { payload, endpoint, costHints })
      )
    ),
    ...TIERS.map((tier) =>
      request("xai", {
        payload: { ...payload, service_tier: tier },
        endpoint: "text-to-speech",
      })
    ),
  ];
}

function bachRequests() {
  const names = [
    ...perUnitKeys("bach").flatMap((key) => [key, key.toUpperCase()]),
    "nope",
    "constructor",
    "CONSTRUCTOR",
    "toString",
    "__proto__",
    "",
    5,
    null,
    [],
  ];
  const [{ payload }] = rowPayloads("bach", perUnitKeys("bach")[0]).slice(1);
  return names.flatMap((name) => [
    request("bach", { payload: { ...payload, model_name: name } }),
    request("bach", { payload: { ...payload, model: name } }),
    request("bach", { payload: { ...payload, model_id: name } }),
    ...(typeof name === "string"
      ? [request("bach", { payload, endpoint: name })]
      : []),
  ]);
}

function elevenlabsRequests() {
  const [model] = perUnitKeys("elevenlabs");
  const endpoints = [
    undefined,
    "auto-convert",
    "music-stem-separation",
    "production-order",
    "project-conversion",
    "nope",
  ];
  const payloads = [
    {},
    { auto_convert: true },
    { auto_convert: true, model_id: model },
    { auto_convert: false, model_id: model },
    { session: { model } },
    { session: "x" },
    { model_id: 5, model },
    { model_id: "eleven_multilingual_v2", text: "Hello" },
    { model_id: "eleven_multilingual_v2" },
  ];
  const hints = [undefined, { model }, { characters: 40 }, { model: 5 }];
  return endpoints.flatMap((endpoint) =>
    payloads.flatMap((payload) =>
      hints.map((costHints) =>
        request("elevenlabs", { payload, endpoint, costHints })
      )
    )
  );
}

function kieRequests() {
  const usage = { inputTokens: 50, outputTokens: 9 };
  const inputs = [
    undefined,
    { output_format: "svg" },
    { output_format: "png" },
    null,
    "svg",
    ["svg"],
  ];
  return tokenKeys("kie").flatMap((endpoint) => [
    ...inputs.map((input) =>
      request("kie", {
        payload: input === undefined ? {} : { input },
        endpoint,
        costHints: wholeUsage(PRICING.kie[endpoint]),
      })
    ),
    request("kie", { payload: { tools: [{}] }, endpoint, costHints: usage }),
    request("kie", {
      payload: { service_tier: "flex" },
      endpoint,
      costHints: usage,
    }),
    request("kie", {
      payload: {},
      endpoint,
      costHints: { ...usage, cacheReadInputTokens: 60 },
    }),
  ]);
}

/** The dynamically priced endpoints, with each thing that sets a length. */
function falDynamicRequests() {
  const cases = [
    { payload: {} },
    { payload: { duration: 6, resolution: "768P" } },
    { payload: { duration: 6, resolution: "768p" } },
    { payload: { resolution: "480P" }, costHints: { durationSeconds: 16 } },
    { payload: { resolution: "480P" }, costHints: { durationSeconds: 2 } },
  ];
  return FAL_DYNAMIC_PRICING_ENDPOINTS.flatMap((endpoint) =>
    cases.map((own) => request("fal", { ...own, endpoint }))
  );
}

function otherRequests() {
  return [
    request("free-media-upload", { payload: {} }),
    request("free-media-upload", {
      payload: { a: 1 },
      endpoint: "x",
      costHints: { inputTokens: 5 },
    }),
    request("x", { payload: { text: "hi" }, endpoint: "media-upload" }),
    request("quo", { payload: { content: "hi", to: ["+15550100123"] } }),
    request("openf1", { payload: {} }),
    request("nope", {
      payload: { b: [1, 2.5, null], 10: "x", 2: "\u2028\u0007\u{1f98e}" },
      endpoint: "e",
      baseURL: "https://example.com",
      costHints: { inputTokens: 1e21 },
    }),
    request("constructor", { payload: {} }),
    request("", { payload: {} }),
  ];
}

function alibabaScopedMediaRequests() {
  const models = Object.keys(ALIBABA_SCOPED_MEDIA_ROWS);
  const hints = [
    undefined,
    { durationSeconds: 10 },
    { durationSeconds: 10, standbySeconds: 0 },
    { durationSeconds: 10, standbySeconds: 4 },
    { durationSeconds: 10, standbySeconds: 10 },
    { durationSeconds: 10, standbySeconds: -1 },
    { durationSeconds: 10, standbySeconds: 11 },
    { durationSeconds: 10, standbySeconds: "2" },
    { standbySeconds: 2 },
  ];
  return models.flatMap((model) =>
    ["International", "Chinese mainland", "EU"].flatMap((scope) =>
      hints.map((extra) =>
        request("alibaba", {
          payload: { model },
          costHints: { alibabaDeploymentScope: scope, ...extra },
        })
      )
    )
  );
}

const ROUTES = {
  "alibaba-chat": alibabaChatRequests,
  "alibaba-scoped": alibabaScopedRequests,
  "alibaba-scoped-media": alibabaScopedMediaRequests,
  "alibaba-url": alibabaUrlRequests,
  "alibaba-nested": alibabaNestedRequests,
  "alibaba-payload": alibabaScopedPayloadRequests,
  google: googleRequests,
  "google-url": googleUrlRequests,
  cache: cacheRequests,
  text: textRequests,
  "odd-endpoint": oddEndpointRequests,
  fireworks: fireworksRequests,
  s3: s3Requests,
  xai: xaiRequests,
  bach: bachRequests,
  elevenlabs: elevenlabsRequests,
  kie: kieRequests,
  "fal-dynamic": falDynamicRequests,
  other: otherRequests,
};

function routeVectors() {
  return Object.entries(ROUTES).flatMap(([name, requests]) =>
    numbered(`route|${name}`, requests())
  );
}

// ---------------------------------------------------------------------------
// Random requests.

const HINT_FIELDS = [
  ...COUNT_FIELDS,
  "durationSeconds",
  "inputDurationSeconds",
  "standbySeconds",
  "outputImages",
  "inputWidth",
  "inputHeight",
  "characters",
  "resources",
  "downloadBytes",
  "inputResolution",
  "aspectRatio",
  "googleFlowPlan",
  "alibabaDeploymentScope",
  "serviceTier",
  "regionalProcessing",
  "model",
];

const MIXED_VALUES = [
  0,
  1,
  3,
  5,
  10,
  60,
  1000,
  0.1,
  2.5,
  -1,
  1e9,
  1e21,
  "",
  "5",
  "8s",
  "auto",
  "default",
  "priority",
  "480p",
  "720p",
  "1080p",
  "1K",
  "2K",
  "4K",
  "16:9",
  "9:16",
  "1:1",
  "high",
  "pro",
  "US",
  "International",
  "1024x1024",
  "Hello \u4f60\u597d \u{1f98e}",
  true,
  false,
  null,
  [],
  ["https://example.com/a.png"],
  {},
  { width: 1024, height: 768 },
];

const MIXED_FIELDS = [
  "duration",
  "resolution",
  "size",
  "image_size",
  "aspect_ratio",
  "quality",
  "n",
  "num_images",
  "text",
  "prompt",
  "input",
  "messages",
  "tools",
  "service_tier",
  "seconds",
  "mode",
  "generate_audio",
  "max_tokens",
  "image_urls",
  "video_url",
];

function mixer(seed) {
  const random = randomSource(seed);
  const below = (limit) => Math.floor(random() * limit);
  const pick = (values) => values[below(values.length)];
  const fields = (names, most) =>
    Object.fromEntries(
      Array.from({ length: below(most + 1) }, () => [
        pick(names),
        pick(MIXED_VALUES),
      ])
    );
  return { below, pick, fields };
}

/** A provider's case, its row asked for by the usual name or a wrong one. */
function mixedRequest({ below, pick, fields }) {
  const provider = pick(PRICED_PROVIDERS);
  const key = pick(Object.keys(PRICING[provider]));
  const entry = PRICING[provider][key];
  const states = rowPayloads(provider, key);
  const state =
    states.length > 0
      ? pick(states)
      : { payload: pick(TEXT_PAYLOADS), hints: wholeUsage(entry) };
  const mixed = {
    payload: { ...state.payload, ...fields(MIXED_FIELDS, 3) },
    hints: { ...state.hints, ...fields(HINT_FIELDS, 3) },
  };
  const made = requestFor(provider, key, mixed, below(6));
  const endpoint = below(12) === 0 ? key : made.endpoint;
  return request(provider, { ...made, endpoint });
}

export function mixedRequests(seed, count) {
  const source = mixer(seed);
  return Array.from({ length: count }, () => mixedRequest(source));
}

// ---------------------------------------------------------------------------
// The exported rules, called directly.

const PART_HINTS = [
  undefined,
  {},
  { inputTokens: 0, outputTokens: 0 },
  { inputTokens: 100, outputTokens: 5, cacheReadInputTokens: 10 },
];

const OWN_ENTRY = {
  kind: "tokens",
  rate: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
  longContext: {
    aboveInputTokens: 200000,
    rate: { input: 6, output: 22.5, cacheRead: 0.6, cacheWrite: 7.5 },
  },
  modalityRates: { audio: { input: 7, output: 30, cacheRead: 0.5 } },
  source: { url: "https://example.com/pricing", asOf: "2026-01-02" },
};

const ownRow = (rate, modalityRates) => ({
  kind: "tokens",
  rate,
  ...(modalityRates ? { modalityRates } : {}),
  source: OWN_ENTRY.source,
});

/** Rows with combinations of rates no bundled row has today. */
const OWN_ROWS = [
  ownRow({ input: 3, output: 15 }),
  ownRow({ input: 3, output: 15, cacheWrite: 3.75 }),
  ownRow({ input: 3, output: 15, cacheRead: 0.3, cacheWrite5m: 3.75 }),
  ownRow({ input: 3, output: 15, cacheWrite5m: 3.75, cacheWrite1h: 6 }),
  ownRow({ input: 3, output: 15 }, { video: { input: 9 } }),
  ownRow(
    { input: 3, output: 15, cacheRead: 0.3 },
    {
      audio: { input: 7, output: 30, cacheRead: 0.5 },
      image: { input: 8 },
      video: { input: 9, output: 40, cacheRead: 0.9 },
    }
  ),
];

const WHOLE = { inputTokens: 1000, outputTokens: 50 };
const NO_MODALITY = Object.fromEntries(
  COUNT_FIELDS.slice(5).map((field) => [field, 0])
);

const OWN_USAGES = [
  WHOLE,
  { ...WHOLE, cacheReadInputTokens: 600 },
  { ...WHOLE, cacheWriteInputTokens: 300 },
  { ...WHOLE, cacheWrite1hInputTokens: 10 },
  { ...WHOLE, cacheWrite1hInputTokens: 0 },
  { ...WHOLE, cacheWriteInputTokens: 300, cacheWrite1hInputTokens: 10 },
  { ...WHOLE, cacheReadInputTokens: 800, cacheWriteInputTokens: 300 },
  { ...WHOLE, ...NO_MODALITY },
  { ...WHOLE, ...NO_MODALITY, cacheReadInputTokens: 600 },
  { audioInputTokens: 900 },
  { videoInputTokens: 400, cacheReadVideoInputTokens: 100 },
  { videoInputTokens: 400, videoOutputTokens: 20 },
  { videoInputTokens: 400, cacheReadVideoInputTokens: 401 },
  { imageInputTokens: 30, imageOutputTokens: 5 },
  { imageInputTokens: 30, cacheReadImageInputTokens: 5 },
  {
    audioInputTokens: 300,
    cacheReadAudioInputTokens: 200,
    audioOutputTokens: 7,
    imageInputTokens: 30,
    videoInputTokens: 400,
    cacheReadVideoInputTokens: 100,
    videoOutputTokens: 20,
  },
].map((usage, index) =>
  index < 9
    ? usage
    : { ...WHOLE, ...NO_MODALITY, cacheReadInputTokens: 600, ...usage }
);

const ONE_HOUR = { system: [cached("1h")] };

/** The rows above under every usage above. */
function ownRowCases() {
  return OWN_ROWS.flatMap((entry) =>
    OWN_USAGES.flatMap((hints) =>
      [{}, ONE_HOUR].map((payload) => ["any", payload, hints, entry])
    )
  );
}

function declaredVector(id, provider, model, payload, hints, entry) {
  const input = { provider, model, payload, hints, entry };
  return vector(id, "evaluateDeclaredUsage", input, () =>
    evaluateDeclaredUsage(provider, model, payload, hints, entry)
  );
}

/** Every provider asked for one row of each kind and for rows it lacks. */
function declaredVectors() {
  const usage = wholeUsage(OWN_ENTRY);
  return PRICED_PROVIDERS.flatMap((provider) => {
    const models = [
      tokenKeys(provider)[0],
      perUnitKeys(provider)[0],
      "nope",
      "constructor",
      "__proto__",
    ].filter((model) => model !== undefined);
    const plain = models.flatMap((model) =>
      PART_HINTS.map((hints) => [model, {}, hints, undefined])
    );
    const own = [usage, { ...usage, inputTokens: 200001 }, undefined].map(
      (hints) => ["any", { tools: [{}] }, hints, OWN_ENTRY]
    );
    return [...plain, ...own].map((args, index) =>
      declaredVector(`declared|${provider}|${index}`, provider, ...args)
    );
  });
}

function ownRowVectors() {
  return ["anthropic", "google", "openai"].flatMap((provider) =>
    ownRowCases().map((args, index) =>
      declaredVector(`own-row|${provider}|${index}`, provider, ...args)
    )
  );
}

function calls(name, run, argumentLists) {
  return argumentLists.map((args, index) =>
    vector(`${name}|${index}`, name, args, () => run(args))
  );
}

/** `createCost().estimate` for a few requests of each kind. */
async function createdVectors() {
  const { createCost } = await load("cost");
  const { estimate } = createCost();
  return mixedRequests(5, 60).map((input, index) =>
    vector(`createCost|${index}`, "createCost().estimate", input, () =>
      estimate(input)
    )
  );
}

async function partVectors() {
  const { openaiCacheProblem } = await load("openai-cache");
  const { anthropicCacheTtl } = await load("anthropic-cache");
  const deployment = await load("deployment");
  const messages = await load("extract/messages");
  const { extractChat } = await load("extract/chat");
  const { extractOpenAi } = await load("extract/openai");
  const { extractXai } = await load("extract/xai");
  const { extractAnthropic } = await load("extract/anthropic");
  const withModel = TEXT_PAYLOADS.flatMap((payload) => [
    { payload },
    { payload: { model: "m", ...payload } },
    { payload: { model: "", ...payload } },
  ]);
  const scopes = [undefined, ...ALIBABA_URLS].flatMap((baseURL) =>
    [undefined, {}, { alibabaDeploymentScope: "US" }].flatMap((hints) =>
      [undefined, "happywan-prime-us", "nope"].map((model) => ({
        baseURL,
        hints,
        model,
      }))
    )
  );
  const entries = [
    ...Object.keys(ALIBABA_SCOPED_TOKEN_RATES),
    Object.keys(ALIBABA_CHAT)[0],
    "nope",
    "constructor",
  ].flatMap((model) =>
    ALIBABA_SCOPES.flatMap((scope) =>
      [undefined, { inputTokens: 0 }, { inputTokens: 1e9 }].map((hints) => ({
        model,
        scope,
        payload: { enable_thinking: true },
        hints,
      }))
    )
  );
  const modalities = [
    undefined,
    true,
    false,
    {},
    { image: true },
    { audio: true, video: true },
  ];
  const scoped = ["google", "alibaba"].flatMap((provider) =>
    SCOPED_PAYLOADS.flatMap((payload) =>
      modalities.map((allowed) => ({ provider, payload, allowed }))
    )
  );
  return [
    ...declaredVectors(),
    ...ownRowVectors(),
    ...(await createdVectors()),
    ...calls(
      "openaiCacheProblem",
      ({ payload }) => openaiCacheProblem(payload),
      [{}, ...OPENAI_CACHE_PAYLOADS].map((payload) => ({ payload }))
    ),
    ...calls(
      "anthropicCacheTtl",
      ({ value }) => anthropicCacheTtl(value),
      [null, 5, "x", [], ...ANTHROPIC_CACHE_PAYLOADS].map((value) => ({
        value,
      }))
    ),
    ...calls(
      "alibabaScope",
      ({ baseURL, hints, model }) =>
        deployment.alibabaScope(baseURL, hints, model),
      scopes
    ),
    ...calls(
      "alibabaTokenEntry",
      ({ model, scope, payload, hints }) =>
        deployment.alibabaTokenEntry(model, scope, payload, hints),
      entries
    ),
    ...calls(
      "alibabaAllowedModalities",
      ({ model }) => deployment.alibabaAllowedModalities(model),
      [
        ...Object.keys(ALIBABA_SCOPED_TOKEN_RATES),
        "nope",
        "constructor",
        "__proto__",
      ].map((model) => ({ model }))
    ),
    ...calls(
      "scopedPayloadProblem",
      ({ provider, payload, allowed }) =>
        deployment.scopedPayloadProblem(provider, payload, undefined, allowed),
      scoped
    ),
    ...calls(
      "flattenMessages",
      ({ messages: value }) => messages.flattenMessages(value),
      TEXT_PAYLOADS.map((payload) => ({
        messages: payload.messages ?? payload.input ?? null,
      }))
    ),
    ...calls(
      "pickMaxOutputTokens",
      ({ payload }) => messages.pickMaxOutputTokens(payload),
      TEXT_PAYLOADS.map((payload) => ({ payload }))
    ),
    ...["kimicoding", "zaicoding", "fireworks", "alibaba"].flatMap((provider) =>
      withModel.map(({ payload }, index) =>
        vector(
          `extractChat|${provider}|${index}`,
          "extractChat",
          { provider, payload },
          () => extractChat(provider, payload)
        )
      )
    ),
    ...calls(
      "extractOpenAi",
      ({ payload }) => extractOpenAi(payload),
      withModel
    ),
    ...calls("extractXai", ({ payload }) => extractXai(payload), withModel),
    ...calls(
      "extractAnthropic",
      ({ payload }) => extractAnthropic(payload),
      withModel
    ),
  ];
}

export async function generate() {
  writeVectors("estimate-rows", rowVectors());
  writeVectors("estimate-tokens", tokenVectors());
  writeVectors("estimate-routes", routeVectors());
  writeVectors("estimate-mixed", numbered("mixed", mixedRequests(1, 12000)));
  writeVectors("estimate-parts", await partVectors());
}
