// Vectors for endpoint estimation and the two quote resolvers.
//
//   endpoint-records   `estimateEndpoint` for every billing record, with no
//                      payload, and for every metered one with real payloads
//   endpoint-forecast  forecast mode: every token row's text route, what a
//                      forecast refuses, and Anthropic batches
//   endpoint-quotes    `resolveFalDynamicEstimate`, its cache and its cache
//                      key, and `resolveMachGenUpscaleEstimate`
//
// A resolver takes the caller's network function. Here that function gives a
// scripted answer and notes what it was asked, so a vector holds both what
// was asked and what came back. The Rust side replays them in
// tests/endpoint_vectors.rs with the same scripted answers.
import { load, vector, vectorAsync, writeVectors } from "./lib.mjs";
import { perUnitKeys, rowPayloads, tokenKeys } from "./payloads.mjs";
import { requestFor } from "./requests.mjs";

const { PRICING } = await load("pricing/index");
const { estimateEndpoint } = await load("estimate-endpoint");
const { ENDPOINT_BILLING } = await load("endpoint-billing");
const { ENDPOINT_PRICING_KEYS } = await load("endpoint-pricing-keys");
const { FAL_DYNAMIC_PRICING_ENDPOINTS } = await load("pricing/fal");
const falDynamic = await load("fal-dynamic");
const machgenQuote = await load("machgen-quote");

/** Every endpoint with a billing record, and the kind of the record. A
 * record for a whole provider names no endpoint, so it stands for one that
 * nobody listed. */
const RECORDS = ENDPOINT_BILLING.map(({ match, billing }) => ({
  method: "POST",
  dotPath: "nobody.listed.this",
  ...match,
  kind: billing.kind,
}));

function endpointVector(id, input) {
  return vector(id, "estimateEndpoint", input, () => estimateEndpoint(input));
}

function numbered(prefix, requests) {
  return requests.map((input, index) =>
    endpointVector(`${prefix}|${index}`, input)
  );
}

// ---------------------------------------------------------------------------
// Every billing record.

const nameOf = ({ provider, method, dotPath }) =>
  `${provider} ${method} ${dotPath}`;

/** The endpoint of a billing record, with what one call carries. */
function callOf({ provider, method, dotPath }, call = {}) {
  const { payload, endpoint, baseURL, costHints, mode } = call;
  return {
    provider,
    method,
    dotPath,
    ...(payload !== undefined ? { payload } : {}),
    ...(endpoint !== undefined ? { endpoint } : {}),
    ...(baseURL !== undefined ? { baseURL } : {}),
    ...(costHints !== undefined ? { costHints } : {}),
    ...(mode !== undefined ? { mode } : {}),
  };
}

/** A few cases from a list, spread evenly over it. */
function spread(items, count) {
  if (items.length <= count) return items;
  const step = (items.length - 1) / (count - 1);
  return Array.from(
    { length: count },
    (_, index) => items[Math.round(index * step)]
  );
}

/** The cases of an endpoint bound to one row: the row is not named again. */
function boundCalls(provider, key) {
  const usage = { inputTokens: 1000, outputTokens: 100 };
  if (PRICING[provider]?.[key]?.kind === "tokens") {
    return [{ payload: { model: key }, costHints: usage }, { payload: {} }];
  }
  return spread(rowPayloads(provider, key), 8).map(({ payload, hints }) => ({
    payload,
    costHints: hints,
  }));
}

/** The cases of an endpoint that reads the model from the payload: a few
 * rows of its provider, others for each endpoint. */
function modelCalls(provider, turn) {
  const keys = [...perUnitKeys(provider), ...tokenKeys(provider)];
  return Array.from({ length: Math.min(6, keys.length) }, (_, index) => {
    const key = keys[(turn * 6 + index) % keys.length];
    const states = rowPayloads(provider, key);
    const state = states[1] ?? {
      payload: { messages: [{ role: "user", content: "Hello" }] },
      hints: { inputTokens: 1000, outputTokens: 100 },
    };
    return requestFor(provider, key, state, 1);
  });
}

function meteredCalls(record, turn) {
  const { provider } = record;
  if (!Object.hasOwn(PRICING, provider)) return [{ payload: { model: "m" } }];
  const key = ENDPOINT_PRICING_KEYS[nameOf(record)];
  return key === undefined
    ? modelCalls(provider, turn)
    : boundCalls(provider, key);
}

function recordVectors() {
  const metered = RECORDS.filter(({ kind }) => kind === "metered");
  const bare = RECORDS.map((record) =>
    endpointVector(`record|${nameOf(record)}`, callOf(record))
  );
  const called = metered.flatMap((record, turn) =>
    numbered(
      `call|${nameOf(record)}`,
      meteredCalls(record, turn).map((call) => callOf(record, call))
    )
  );
  return [...bare, ...called, ...oddRecordVectors()];
}

/** Endpoints with no record, and the default model of googleflow videos. */
function oddRecordVectors() {
  const videos = {
    provider: "googleflow",
    method: "POST",
    dotPath: "v1.videos",
  };
  const payloads = [
    {},
    { duration: 8 },
    { model: null },
    { model: "veo-3.1-quality" },
    { model: "nope" },
  ];
  return numbered("odd", [
    { provider: "nope", method: "POST", dotPath: "v1.x" },
    { provider: "openai", method: "GET", dotPath: "nope" },
    { provider: "constructor", method: "POST", dotPath: "toString" },
    { provider: "s3", method: "GET", dotPath: "nope" },
    { provider: "", method: "", dotPath: "" },
    ...payloads.flatMap((payload) => [
      callOf(videos, { payload }),
      callOf(videos, { payload, endpoint: "veo-3.1-fast" }),
      callOf(videos, { payload, costHints: { googleFlowPlan: "ultra" } }),
    ]),
  ]);
}

// ---------------------------------------------------------------------------
// Forecasts.

// The coding plans are left out: their routes are flat-rate, so no forecast
// is ever asked of them.
const TEXT_ROUTES = {
  openai: "v1.responses",
  anthropic: "v1.messages",
  xai: "v1.responses",
  alibaba: "compatibleMode.v1.chat.completions",
  fireworks: "inference.v1.chat.completions",
  google: "v1.publishers.google.models.generateContent",
};

/** The billing record of a provider's text route. */
function textRoute(provider) {
  const found = RECORDS.find(
    (record) =>
      record.provider === provider &&
      record.kind === "metered" &&
      record.dotPath === TEXT_ROUTES[provider]
  );
  if (!found) throw new Error(`${provider}: ${TEXT_ROUTES[provider]} is gone`);
  return found;
}

const TALK = [{ role: "user", content: "Tell me about monitor lizards." }];

const cached = (ttl) => [
  {
    type: "text",
    text: "A long preamble.",
    cache_control: { type: "ephemeral", ...(ttl ? { ttl } : {}) },
  },
];

const FORECAST_PAYLOADS = [
  { messages: TALK, max_tokens: 500 },
  { input: "Tell me.", max_output_tokens: 500 },
  { messages: TALK },
  { messages: [], max_tokens: 500 },
  { messages: TALK, max_tokens: 0 },
  { messages: TALK, max_tokens: 1.5 },
  { messages: TALK, max_tokens: 2 ** 53 },
  { messages: TALK, max_tokens: 500, tools: [] },
  { messages: TALK, max_tokens: 500, audio: null },
  { messages: TALK, max_tokens: 500, modalities: ["text"] },
  { messages: TALK, max_tokens: 500, service_tier: "priority" },
  { messages: TALK, max_tokens: 500, service_tier: "auto" },
  { messages: TALK, max_tokens: 500, speed: "fast" },
  { messages: TALK, max_tokens: 500, inference_geo: "us" },
  { messages: TALK, max_tokens: 500, system: cached() },
  { messages: TALK, max_tokens: 500, system: cached("1h") },
  { messages: TALK, max_tokens: 500, system: cached("2h") },
  { messages: TALK, max_tokens: 500, prompt_cache_retention: "24h" },
  ...[
    { type: "image_url", image_url: { url: "https://a/b.png" } },
    { type: "text", text: "x", file_id: "f" },
    { type: "text", text: "x", attachments: [] },
    { type: "text", text: "x", cache_control: { image_url: 1 } },
    { type: "tool_use", input: {} },
    { type: 5, text: "x" },
    { type: "text", text: "x", nested: [{ deep: { audio: 1 } }] },
  ].map((part) => ({
    messages: [...TALK, { role: "user", content: [part] }],
    max_tokens: 500,
  })),
  { messages: TALK, input: [{ type: "message", content: [{ audio: 1 }] }] },
  { messages: [{ content: "\u{1f98e}\u4f60".repeat(3000) }], max_tokens: 9 },
];

function forecastVectors() {
  return Object.keys(TEXT_ROUTES).flatMap((provider) => {
    const route = textRoute(provider);
    const writing = tokenKeys(provider).filter((key) => {
      const { cacheWrite, cacheWrite5m } = PRICING[provider][key].rate;
      return (cacheWrite ?? cacheWrite5m) !== undefined;
    });
    const plain = tokenKeys(provider).find((key) => !writing.includes(key));
    const shown = writing.length > 0 ? writing : [plain];
    const every = [shown[0], plain, "nope", "constructor"].filter(Boolean);
    const long = "word ".repeat(200000);
    const unsent = callOf(route, { mode: "forecast" });
    const lines = [
      ...every.flatMap((model) =>
        FORECAST_PAYLOADS.map((payload) => ({ model, ...payload }))
      ),
      ...shown.flatMap((model) => [
        { model, messages: TALK, max_tokens: 1234 },
        { model, messages: [{ content: long }], max_tokens: 64000 },
      ]),
      { messages: TALK, max_tokens: 5 },
    ].flatMap((payload, index) => {
      const id = `forecast|${provider}|${index}`;
      const forecast = callOf(route, { payload, mode: "forecast" });
      const plainly = [endpointVector(id, forecast)];
      if (index >= FORECAST_PAYLOADS.length) return plainly;
      const strict = callOf(route, { payload, mode: "strict" });
      const hinted = { ...forecast, costHints: {} };
      return [
        ...plainly,
        endpointVector(`${id}|strict`, strict),
        endpointVector(`${id}|hinted`, hinted),
      ];
    });
    return [endpointVector(`forecast|${provider}|unsent`, unsent), ...lines];
  });
}

function batchPayloads() {
  const models = tokenKeys("anthropic");
  const item = (params) => ({ custom_id: "a", params });
  const good = models.map((model) =>
    item({ model, messages: TALK, max_tokens: 321 })
  );
  const hour = item({
    model: models[0],
    messages: TALK,
    max_tokens: 7,
    system: cached("1h"),
  });
  const lists = [
    undefined,
    null,
    {},
    "x",
    [],
    [null],
    ["x"],
    [{}],
    [[]],
    [item(null)],
    [item([])],
    [item("x")],
    [item({})],
    [item({ model: 5 })],
    [item({ model: "nope" })],
    [item({ model: "constructor" })],
    [item({ model: models[0] })],
    [good[0]],
    [good[0], hour],
    [good[0], item({ model: models[0], messages: TALK })],
    good,
    Array.from({ length: 7 }, () => good[1]),
  ];
  return lists.map((requests) => (requests === undefined ? {} : { requests }));
}

function batchVectors() {
  const batches = {
    provider: "anthropic",
    method: "POST",
    dotPath: "v1.messages.batches",
  };
  const calls = batchPayloads().flatMap((payload) => [
    { payload, mode: "forecast" },
    { payload },
    { payload, mode: "forecast", costHints: { inputTokens: 1 } },
  ]);
  return numbered(
    "batch",
    [{ mode: "forecast" }, ...calls].map((call) => callOf(batches, call))
  );
}

// ---------------------------------------------------------------------------
// fal's pricing API.

const QUANTITIES = [
  {},
  { unitQuantity: 5 },
  { unitQuantity: 0.041770316 },
  { unitQuantity: 0.000001 },
  { unitQuantity: 0.0000009 },
  { unitQuantity: 0 },
  { unitQuantity: -0 },
  { unitQuantity: -1 },
  { unitQuantity: NaN },
  { unitQuantity: Infinity },
  { callQuantity: 1 },
  { callQuantity: 1e21 },
  { callQuantity: 0 },
  { callQuantity: 1.5 },
  { callQuantity: NaN },
  { unitQuantity: 1, callQuantity: 1 },
  { unitQuantity: 0, callQuantity: 1 },
];

const ANSWERS = [
  { total_cost: 0.25, currency: "USD", estimate_type: "unit_price" },
  { total_cost: 0, currency: "usd" },
  { total_cost: -1 },
  { total_cost: 1, currency: "" },
  { total_cost: 1, currency: null },
  { total_cost: 1, currency: "EUR" },
  { total_cost: 1, currency: 5 },
  { total_cost: 1, currency: 0 },
  { total_cost: "1", currency: "USD" },
  { total_cost: null },
  { currency: "USD" },
  {},
  [],
  null,
  "0.25",
  5,
];

const FAILURES = ["fetch failed", ""];

/** A network function with one scripted outcome, noting what it was asked. */
function scripted(outcome, asked) {
  return async (request) => {
    asked.push(structuredClone(request));
    if ("fails" in outcome) throw new Error(outcome.fails);
    return outcome.answer;
  };
}

function falVector(id, { endpoint, payload, options, outcome }) {
  const input = { endpoint, payload, options, outcome };
  return vectorAsync(id, "resolveFalDynamicEstimate", input, async () => {
    const asked = [];
    const estimate = await falDynamic.resolveFalDynamicEstimate(
      endpoint,
      payload,
      scripted(outcome, asked),
      options
    );
    return { estimate, asked };
  });
}

const FLOOR = { duration: 6, resolution: "768P" };

function falCases() {
  const floored = "minimax/h3-max/reference-to-video";
  const hinted = "minimax/h3-max/3d-to-video";
  const formerly = "kling/v4/text-to-image";
  const priced = perUnitKeys("fal")[0];
  const good = { answer: ANSWERS[0] };
  const some = [
    FAL_DYNAMIC_PRICING_ENDPOINTS[0],
    floored,
    formerly,
    priced,
    "nope",
    "constructor",
  ];
  const hints = { durationSeconds: 7 };
  return [
    ...FAL_DYNAMIC_PRICING_ENDPOINTS.flatMap((endpoint) =>
      [{}, { unitQuantity: 3 }, { callQuantity: 2 }].map((options) => ({
        endpoint,
        payload: FLOOR,
        options,
        outcome: good,
      }))
    ),
    ...some.flatMap((endpoint) =>
      QUANTITIES.flatMap((options) =>
        [{}, FLOOR].map((payload) => ({
          endpoint,
          payload,
          options,
          outcome: good,
        }))
      )
    ),
    ...[floored, formerly, some[0]].flatMap((endpoint) =>
      [{ unitQuantity: 5 }, { callQuantity: 3 }].flatMap((options) =>
        [
          ...ANSWERS.map((answer) => ({ answer })),
          ...FAILURES.map((fails) => ({ fails })),
        ].map((outcome) => ({ endpoint, payload: {}, options, outcome }))
      )
    ),
    { endpoint: priced, payload: {}, options: { hints }, outcome: good },
    ...QUANTITIES.map((options) => ({
      endpoint: hinted,
      payload: { resolution: "480P" },
      options: { ...options, hints },
      outcome: good,
    })),
  ];
}

/** Two lookups after another through one cache: what is asked again. */
function cachedVector(id, { endpoint, lookups, withKey }) {
  const input = { endpoint, lookups, withKey };
  return vectorAsync(
    id,
    "resolveFalDynamicEstimate.cached",
    input,
    async () => {
      const kept = [];
      const store = new Map();
      const cache = {
        get: (key) => store.get(key),
        set(key, value) {
          kept.push(key);
          store.set(key, value);
        },
      };
      const asked = [];
      const estimates = [];
      for (const { payload, options, outcome } of lookups) {
        estimates.push(
          await falDynamic.resolveFalDynamicEstimate(
            endpoint,
            payload,
            scripted(outcome, asked),
            {
              ...options,
              cache,
              ...(withKey ? { keyFor: falDynamic.falEstimateCacheKey } : {}),
            }
          )
        );
      }
      return { estimates, asked, kept };
    }
  );
}

function cachedCases() {
  const [endpoint] = FAL_DYNAMIC_PRICING_ENDPOINTS;
  const first = { answer: { total_cost: 1.25, currency: "USD" } };
  const second = { answer: { total_cost: 9, currency: "USD" } };
  const euro = { answer: { total_cost: 1, currency: "EUR" } };
  const look = (options, outcome, payload = { a: 1 }) => ({
    payload,
    options,
    outcome,
  });
  const unit = { unitQuantity: 5 };
  const call = { callQuantity: 5 };
  const sequences = [
    [look(unit, first), look(unit, second)],
    [look(unit, first), look(call, second), look(call, first)],
    [look(unit, euro), look(unit, second), look(unit, first)],
    [look(unit, { fails: "down" }), look(unit, first), look(unit, second)],
    [look(unit, { answer: null }), look(unit, first)],
    [look(unit, first), look({ unitQuantity: 5.5 }, second)],
    [look(unit, first), look(unit, second, { a: 2 }), look(unit, second)],
    [look({}, first), look({ unitQuantity: 0 }, first)],
  ];
  return sequences.flatMap((lookups) =>
    [false, true].map((withKey) => ({ endpoint, lookups, withKey }))
  );
}

/** Run a script of steps against the bundled cache, with a clock that only
 * moves when a step says so. */
function runCache(options, steps) {
  const clock = Date.now;
  let now = 1000;
  Date.now = () => now;
  try {
    const cache = falDynamic.createFalEstimateCache(options);
    const found = [];
    for (const [step, key, value] of steps) {
      if (step === "wait") now += key;
      if (step === "set") cache.set(key, value);
      if (step === "get") found.push(cache.get(key) ?? null);
    }
    return found;
  } finally {
    Date.now = clock;
  }
}

function cacheVectors() {
  const value = (total_cost) => ({ total_cost, currency: "USD" });
  const steps = [
    ["get", "a"],
    ["set", "a", value(1)],
    ["get", "a"],
    ["wait", 5],
    ["set", "b", value(2)],
    ["wait", 5],
    ["get", "a"],
    ["get", "b"],
    ["set", "a", value(3)],
    ["set", "b", value(4)],
    ["set", "c", value(5)],
    ["get", "a"],
    ["get", "b"],
    ["get", "c"],
    ["wait", 9],
    ["get", "b"],
    ["wait", 1],
    ["get", "b"],
    ["get", "c"],
  ];
  const settings = [
    { ttlMs: 10 },
    { ttlMs: 10, maxEntries: 2 },
    { ttlMs: 10, maxEntries: 1 },
    { ttlMs: 10, maxEntries: 1.5 },
    { ttlMs: 1e9, maxEntries: 2 },
    { ttlMs: 0.5 },
    { ttlMs: 0 },
    { ttlMs: -1 },
    { ttlMs: NaN },
    { ttlMs: Infinity },
    { ttlMs: 10, maxEntries: 0 },
    { ttlMs: 10, maxEntries: NaN },
    { ttlMs: 10, maxEntries: Infinity },
    { ttlMs: 0, maxEntries: 0 },
  ];
  return settings.map((options, index) =>
    vector(`cache|${index}`, "createFalEstimateCache", { options, steps }, () =>
      runCache(options, steps)
    )
  );
}

function keyVectors() {
  const payloads = [
    {},
    { b: 1, a: [1, { d: 2, c: null }], 10: "x", 2: true },
    { "\u{1f98e}": 1, "\uffff": 2, z: '\u2028"\\\u0007', "": 0 },
    { n: [1e21, 1e-7, 0.1, -0, 123456789012345680000] },
    { nested: { z: {}, y: [], x: [[]] } },
  ];
  return payloads.map((payload, index) =>
    vector(
      `key|${index}`,
      "falEstimateCacheKey",
      { endpoint: "e/f", payload },
      () => falDynamic.falEstimateCacheKey("e/f", payload)
    )
  );
}

function dynamicFlagVectors() {
  return [
    ...FAL_DYNAMIC_PRICING_ENDPOINTS,
    ...perUnitKeys("fal").slice(0, 20),
    "",
    "constructor",
  ].map((endpoint, index) =>
    vector(
      `dynamic|${index}`,
      "isFalDynamicPricingEndpoint",
      { endpoint },
      () => falDynamic.isFalDynamicPricingEndpoint(endpoint)
    )
  );
}

// ---------------------------------------------------------------------------
// MachGen's upscale quote.

function machgenPayloads() {
  const models = [
    "Topaz-Video-Precision",
    ...perUnitKeys("machgen"),
    undefined,
    null,
    5,
    "",
    "constructor",
    ["MiniMax-H3"],
    { a: 1 },
  ];
  const named = models.map((model) => (model === undefined ? {} : { model }));
  const config = { video_config: { height: 1080, duration_secs: 4 } };
  return named.flatMap((payload) => [
    { ...payload, task_type: "UPSCALE", ...config },
    { ...payload, task_type: "TEXT_TO_VIDEO", ...config },
    { ...payload, task_type: "upscale" },
  ]);
}

const MICROS = [149000, 0, 1, 0.5, -1, "149000", null, 1e300];

function machgenVector(id, { payload, hints, outcome }) {
  const input = { payload, hints, outcome };
  return vectorAsync(id, "resolveMachGenUpscaleEstimate", input, async () => {
    const asked = [];
    const estimate = await machgenQuote.resolveMachGenUpscaleEstimate(
      payload,
      scripted(outcome, asked),
      hints === undefined ? {} : { hints }
    );
    return { estimate, asked };
  });
}

function machgenCases() {
  const topaz = { model: "Topaz-Video-Precision", task_type: "UPSCALE" };
  const outcomes = [
    ...MICROS.map((cost_micros) => ({ answer: { cost_micros } })),
    ...[{}, null, [], "x", 5].map((answer) => ({ answer })),
    ...FAILURES.map((fails) => ({ fails })),
  ];
  const quoted = { answer: { cost_micros: 149000 } };
  return [
    ...machgenPayloads().map((payload) => ({ payload, outcome: quoted })),
    ...outcomes.map((outcome) => ({ payload: topaz, outcome })),
    { payload: topaz, hints: { durationSeconds: 5 }, outcome: quoted },
    {
      payload: { ...topaz, model: "MiniMax-H3" },
      hints: { durationSeconds: 5 },
      outcome: quoted,
    },
  ];
}

function quotePricedVectors() {
  return machgenPayloads().map((payload, index) =>
    vector(`quoted|${index}`, "isMachGenQuotePriced", { payload }, () =>
      machgenQuote.isMachGenQuotePriced(payload)
    )
  );
}

function inOrder(cases, prefix, make) {
  return Promise.all(
    cases.map((one, index) => make(`${prefix}|${index}`, one))
  );
}

export async function generate() {
  writeVectors("endpoint-records", recordVectors());
  writeVectors("endpoint-forecast", [...forecastVectors(), ...batchVectors()]);
  writeVectors("endpoint-quotes", [
    ...dynamicFlagVectors(),
    ...(await inOrder(falCases(), "fal", falVector)),
    ...(await inOrder(cachedCases(), "fal-cached", cachedVector)),
    ...cacheVectors(),
    ...keyVectors(),
    ...quotePricedVectors(),
    ...(await inOrder(machgenCases(), "machgen", machgenVector)),
  ]);
}
