// How a request names the pricing row it is billed by.
//
// `computeEstimate` finds a row the way each provider is called: by the
// endpoint, by `payload.model`, or by either. `requestFor` writes the request
// that reaches one row, and where a provider can name a row in several ways
// it takes them in turn, so that all of them are covered.
import { load } from "./lib.mjs";

const { PRICING } = await load("pricing/index");
const { alibabaMediaScope } = await load("pricing/alibaba");

const XAI_ENDPOINTS = new Set([
  "text-to-speech",
  "speech-to-text",
  "speech-to-text-streaming",
  "collections-search",
  "file-download",
]);

const INTERNATIONAL = "https://dashscope-intl.aliyuncs.com/api/v1";

const byEndpoint = (key, state) => ({
  payload: state.payload,
  endpoint: key,
  costHints: state.hints,
});

const byModel = (key, state) => ({
  payload: { ...state.payload, model: key },
  costHints: state.hints,
});

const byField = (field) => (key, state) => {
  const payload = { ...state.payload, [field]: key };
  // `payload.model` is read before the other fields that can name a row.
  if (field !== "model") delete payload.model;
  return { payload, costHints: state.hints };
};

function byAlibabaModel(key, state) {
  const request = byModel(key, state);
  if (PRICING.alibaba[key]?.kind !== "perUnit") return request;
  const scope = alibabaMediaScope(key);
  if (scope === "International") return { ...request, baseURL: INTERNATIONAL };
  return {
    ...request,
    costHints: { ...state.hints, alibabaDeploymentScope: scope },
  };
}

const inLowerCase = (key, state) =>
  byField("model_name")(key.toLowerCase(), state);

const WAYS = {
  agnes: () => [byModel, byField("model_id")],
  alibaba: () => [byAlibabaModel],
  anthropic: () => [byModel],
  bach: () => [byEndpoint, byField("model_name"), inLowerCase, byModel],
  elevenlabs: () => [byEndpoint, byField("model_id"), byModel],
  fal: () => [byEndpoint],
  fireworks: () => [byModel],
  google: () => [byEndpoint, byModel],
  googleflow: () => [byEndpoint],
  kie: () => [byEndpoint, byModel, byField("model_id")],
  kimicoding: () => [byModel],
  machgen: () => [byModel, byField("model_id")],
  nunchux: (key) => [key.startsWith("klingai/") ? byEndpoint : byModel],
  openai: () => [byModel],
  quo: () => [byEndpoint],
  s3: () => [byEndpoint],
  wavespeed: () => [byEndpoint],
  x: () => [byEndpoint],
  xai: (key) => [XAI_ENDPOINTS.has(key) ? byEndpoint : byModel],
  zaicoding: () => [byModel],
};

/**
 * The request with its fields in the order the vectors keep them. A field
 * with no value is left out: the TypeScript tells an absent field from one
 * that holds `undefined` nowhere, and JSON carries only the first.
 */
export function request(provider, { payload, endpoint, baseURL, costHints }) {
  return {
    provider,
    payload,
    ...(endpoint !== undefined ? { endpoint } : {}),
    ...(baseURL !== undefined ? { baseURL } : {}),
    ...(costHints !== undefined ? { costHints } : {}),
  };
}

/**
 * The request that reaches `PRICING[provider][key]` with one
 * `{ payload, hints }` case. `turn` picks among the ways to name the row.
 */
export function requestFor(provider, key, state, turn = 0) {
  const ways = WAYS[provider](key);
  return request(provider, ways[turn % ways.length](key, state));
}
