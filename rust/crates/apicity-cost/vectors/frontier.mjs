// Vectors for the frontier registry: the lookup, the tables, the price of
// an endpoint and how prices and scores print.
//
// Writes rust/spec/cost/vectors/frontier.jsonl.gz, replayed by
// ../tests/frontier_vectors.rs.
import { load, randomSource, vector, writeVectors } from "./lib.mjs";

// Names no task type goes by. The registry matches a code, a long name or
// an alias exactly: no trimming, no case folding.
const UNKNOWN_TYPES = [
  "",
  " ",
  "nope",
  "T2I",
  "Text-To-Image",
  " t2i",
  "t2i ",
  "t2i\n",
  "text to image",
  "t2",
  "t2ii",
  "constructor",
  "toString",
  "__proto__",
  "undefined",
  "null",
  'a "quoted" name',
  "back\\slash",
  "tab\tand\u0001control",
  "caf\u00e9 \u{1f600}",
  "line\u2028and\u2029separators\u007f",
];

// Providers no registry endpoint has, and near misses of ones it has.
const OTHER_PROVIDERS = ["", "nope", "FAL", "fal ", " fal", "constructor"];

// Options the function does not know. It reads `provider` and nothing else,
// so a limit, good or bad, changes no row.
const UNREAD_OPTIONS = [
  { limit: 0 },
  { limit: 1 },
  { limit: -1 },
  { limit: 2.5 },
  { limit: "ten" },
  { limit: null },
  { provider: "fal", limit: 1 },
  { provider: "nope", limit: 0 },
  { providers: ["fal"], type: "t2v", rank: 1 },
];

// Numbers a price or a rate could be handed, the registry's own aside.
const EDGE_RATES = [
  0,
  -0,
  1,
  12,
  100,
  0.04,
  0.16,
  0.1 + 0.2,
  1 / 3,
  2 / 3,
  0.00000000005,
  0.00000000004,
  0.00000000015,
  1e-10,
  1e-11,
  9.99999999995,
  0.99999999995,
  123456789.12345679,
  1e15 + 0.3,
  2 ** 53,
  1e20,
  999999999999999900000,
  1e21,
  1.5e21,
  1e30,
  2e40,
  5e-324,
  2.2250738585072014e-308,
  1.7976931348623157e308,
  -0.5,
  -1e-11,
  -12.25,
  -1e21,
  NaN,
  Infinity,
  -Infinity,
];

// Scores a board could carry, the registry's own aside: ties at each
// metric's decimals, whole numbers, and values toFixed writes specially.
const EDGE_SCORES = [
  0,
  -0,
  0.5,
  1.5,
  2.5,
  0.05,
  0.15,
  0.25,
  0.005,
  0.015,
  0.045,
  1.005,
  1.73,
  90.1,
  99.95,
  99.995,
  1162,
  1162.4999,
  1162.5,
  -1.5,
  -0.004,
  -0.005,
  -0.5,
  5e-324,
  2 ** 53,
  1e20,
  1e21,
  1e25,
  -1e21,
  1.7976931348623157e308,
  NaN,
  Infinity,
  -Infinity,
];

const UNITS = [
  "segments",
  "tokens",
  "characters",
  "bytes",
  "seconds",
  "images",
  "songs",
  "generations",
  "megapixels",
  "requests",
  "resources",
  "gib-downloaded",
];

// Keys every JavaScript object answers to without having them.
const INHERITED_KEYS = Object.getOwnPropertyNames(Object.prototype).sort();

function unique(values) {
  return [...new Set(values)];
}

/** Every name a task type goes by: its code, long name and aliases. */
function namesOf(info) {
  return [info.type, info.name, ...info.aliases];
}

/** Every provider any registry endpoint names, in first-seen order. */
function registryProviders(cost) {
  const providers = [];
  for (const snapshot of Object.values(cost.FRONTIER)) {
    for (const entry of snapshot.entries) {
      for (const endpoint of entry.endpoints) providers.push(endpoint.provider);
    }
  }
  return unique(providers);
}

/** Every endpoint of the registry with the type and entry it sits under. */
function registryEndpoints(cost) {
  const found = [];
  for (const [type, snapshot] of Object.entries(cost.FRONTIER)) {
    snapshot.entries.forEach((entry, at) => {
      entry.endpoints.forEach((endpoint, index) => {
        found.push({ id: `${type}/${at}/${index}`, endpoint });
      });
    });
  }
  return found;
}

function frontierVector(cost, id, type, options) {
  const input = options === undefined ? { type } : { type, options };
  return vector(`frontier/${id}`, "frontier", input, () =>
    options === undefined ? cost.frontier(type) : cost.frontier(type, options)
  );
}

/** One type by its code: every provider filter, and options it ignores. */
function codeLookupVectors(cost, code, providers) {
  const lines = providers.map((provider) =>
    frontierVector(cost, `${code}/provider=${JSON.stringify(provider)}`, code, {
      provider,
    })
  );
  const unset = { provider: undefined };
  lines.push(frontierVector(cost, `${code}/provider=undefined`, code, unset));
  UNREAD_OPTIONS.forEach((options, index) => {
    lines.push(frontierVector(cost, `${code}/unread/${index}`, code, options));
  });
  return lines;
}

/** `frontier()` for every name of every type, with and without options. */
function lookupVectors(cost) {
  const lines = [];
  const providers = [...registryProviders(cost), ...OTHER_PROVIDERS];
  for (const info of cost.FRONTIER_TYPES) {
    for (const name of namesOf(info)) {
      lines.push(frontierVector(cost, `${name}`, name, undefined));
      lines.push(frontierVector(cost, `${name}/{}`, name, {}));
      const fal = { provider: "fal" };
      lines.push(frontierVector(cost, `${name}/via-name/fal`, name, fal));
    }
    lines.push(...codeLookupVectors(cost, info.type, providers));
  }
  UNKNOWN_TYPES.forEach((name, index) => {
    lines.push(frontierVector(cost, `unknown/${index}`, name, undefined));
    const options = { provider: "fal" };
    lines.push(frontierVector(cost, `unknown/${index}/fal`, name, options));
  });
  return lines;
}

/** `frontierType()` for every name, and for names nothing goes by. */
function typeVectors(cost) {
  const known = cost.FRONTIER_TYPES.flatMap(namesOf);
  const altered = known.flatMap((name) => [
    name.toUpperCase(),
    ` ${name}`,
    `${name} `,
    name.slice(0, -1),
    `${name}s`,
  ]);
  const inputs = unique([
    ...known,
    ...altered,
    ...UNKNOWN_TYPES,
    ...INHERITED_KEYS,
  ]);
  return inputs.map((input, index) =>
    vector(`frontierType/${index}`, "frontierType", { input }, () =>
      cost.frontierType(input)
    )
  );
}

/** The three exported tables, whole. */
function tableVectors(cost) {
  const lines = [
    vector("FRONTIER_TYPE_CODES", "FRONTIER_TYPE_CODES", {}, () => [
      ...cost.FRONTIER_TYPE_CODES,
    ]),
    vector("FRONTIER_TYPES", "FRONTIER_TYPES", {}, () => cost.FRONTIER_TYPES),
    vector("FRONTIER.keys", "FRONTIER.keys", {}, () =>
      Object.keys(cost.FRONTIER)
    ),
  ];
  for (const type of Object.keys(cost.FRONTIER)) {
    lines.push(
      vector(
        `FRONTIER/${type}`,
        "FRONTIER",
        { type },
        () => cost.FRONTIER[type]
      )
    );
  }
  return lines;
}

function priceVector(price, id, endpoint) {
  return vector(`frontierPrice/${id}`, "frontierPrice", endpoint, () =>
    price.frontierPrice(endpoint)
  );
}

/** The price of every registry endpoint, as the registry writes it. */
function registryPriceVectors(cost, price) {
  return registryEndpoints(cost).map(({ id, endpoint }) => {
    const { provider, dotPath, modelId, pricingKey } = endpoint;
    const asked = { provider, dotPath, modelId, pricingKey };
    return priceVector(price, `registry/${id}`, asked);
  });
}

/** The price of every row of every rate table, by pricing key and by model. */
function tablePriceVectors(cost, price) {
  const lines = [];
  for (const [provider, table] of Object.entries(cost.PRICING)) {
    Object.keys(table).forEach((key, index) => {
      const id = `table/${provider}/${index}`;
      const dotPath = "some.leaf";
      lines.push(
        priceVector(price, id, { provider, dotPath, pricingKey: key })
      );
      const shared = { provider, dotPath, modelId: key };
      lines.push(priceVector(price, `${id}/modelId`, shared));
    });
  }
  return lines;
}

/** Fal ids priced from delivered units, asked of fal and of another provider. */
function dynamicPriceVectors(price, fal) {
  const lines = [];
  fal.FAL_DYNAMIC_PRICING_ENDPOINTS.forEach((key, index) => {
    const dotPath = "a.dynamic.leaf";
    const id = `dynamic/${index}`;
    const asked = { provider: "fal", dotPath, pricingKey: key };
    lines.push(priceVector(price, id, asked));
    if (index % 25 !== 0) return;
    const elsewhere = { provider: "kie", dotPath, pricingKey: key };
    lines.push(priceVector(price, `${id}/kie`, elsewhere));
    const shared = { provider: "fal", dotPath, modelId: key };
    lines.push(priceVector(price, `${id}/modelId`, shared));
  });
  return lines;
}

/** Endpoints the registry never writes: no key, both keys, unknown names. */
function oddPriceVectors(cost, price) {
  const tokenModel = Object.keys(cost.PRICING.openai)[0];
  const unitModel = Object.keys(cost.PRICING.agnes)[0];
  const dotPath = "v1.leaf";
  const cases = [
    { provider: "openai", dotPath },
    { provider: "", dotPath: "" },
    { provider: "nope", dotPath },
    { provider: "openai", dotPath, pricingKey: "unpriced" },
    { provider: "nope", dotPath, pricingKey: "unpriced" },
    { provider: "openai", dotPath, modelId: "unpriced" },
    {
      provider: "openai",
      dotPath,
      pricingKey: "unpriced",
      modelId: tokenModel,
    },
    { provider: "agnes", dotPath, pricingKey: unitModel, modelId: "unpriced" },
    { provider: "agnes", dotPath, pricingKey: unitModel, modelId: "nope" },
    { provider: "agnes", dotPath, pricingKey: "nope", modelId: unitModel },
    { provider: "openai", dotPath, pricingKey: tokenModel },
    { provider: "nope", dotPath, pricingKey: tokenModel },
    { provider: "FAL", dotPath, pricingKey: unitModel },
    { provider: "agnes", dotPath, pricingKey: "" },
    { provider: "agnes", dotPath, modelId: "" },
    { provider: "agnes", dotPath, pricingKey: unitModel.toUpperCase() },
    { provider: "agnes", dotPath, pricingKey: 'a "quoted" key' },
    { provider: "agnes", dotPath, pricingKey: "back\\slash\nline" },
    { provider: "agnes", dotPath, pricingKey: "caf\u00e9 \u{1f600}\u0007" },
    { provider: "a b", dotPath: "c d", pricingKey: "e f" },
  ];
  return cases.map((endpoint, index) =>
    priceVector(price, `odd/${index}`, endpoint)
  );
}

/**
 * A key that names a member every object inherits, asked of every rate
 * table: `PRICING[provider][key]` finds the member, which has no rates.
 */
function inheritedKeyPriceVectors(cost, price) {
  const lines = [];
  const dotPath = "an.inherited.key";
  for (const provider of Object.keys(cost.PRICING)) {
    for (const key of INHERITED_KEYS) {
      const id = `inherited-key/${provider}/${key}`;
      lines.push(
        priceVector(price, id, { provider, dotPath, pricingKey: key })
      );
      const shared = { provider, dotPath, modelId: key };
      lines.push(priceVector(price, `${id}/modelId`, shared));
    }
  }
  return lines;
}

/** Every string key a value answers to, its own and the ones it inherits. */
function reachableKeys(value) {
  const names = [];
  for (let at = value; at !== null; at = Object.getPrototypeOf(at)) {
    names.push(...Object.getOwnPropertyNames(at));
  }
  return unique(names);
}

/**
 * A provider that names an inherited member: `PRICING[provider]` finds that
 * member (a built-in function, or Object.prototype), and the key is then
 * read from it. Every key the member answers to is asked, and a few it does
 * not.
 */
function inheritedProviderPriceVectors(price) {
  const lines = [];
  const dotPath = "an.inherited.provider";
  for (const provider of INHERITED_KEYS) {
    const member = {}[provider];
    const keys = [...reachableKeys(member), "nope", "", "unpriced", "keys2"];
    unique(keys).forEach((key, index) => {
      const id = `inherited-provider/${provider}/${index}`;
      lines.push(
        priceVector(price, id, { provider, dotPath, pricingKey: key })
      );
    });
    const bare = `inherited-provider/${provider}`;
    lines.push(priceVector(price, `${bare}/no-key`, { provider, dotPath }));
    const shared = { provider, dotPath, modelId: "name" };
    lines.push(priceVector(price, `${bare}/modelId`, shared));
  }
  return lines;
}

function formatPriceVector(cost, id, price) {
  return vector(
    `formatFrontierPrice/${id}`,
    "formatFrontierPrice",
    { price },
    () => cost.formatFrontierPrice(price)
  );
}

/** The price of every row `frontier()` returns, as it prints. */
function rowPriceVectors(cost) {
  const lines = [];
  for (const type of cost.FRONTIER_TYPE_CODES) {
    cost.frontier(type).forEach((row, index) => {
      lines.push(formatPriceVector(cost, `row/${type}/${index}`, row.price));
    });
  }
  return lines;
}

/** Prices built from the edge rates: equal ends, and each rate beside 0.04. */
function edgePrices() {
  const prices = [null, { unit: "dynamic" }];
  const source = { asOf: "2026-01-01", url: "https://example.com/pricing" };
  for (const unit of UNITS) {
    prices.push({ unit, min: 0.04, max: 0.16, ...source });
    prices.push({ unit, min: 0.08, max: 0.08, ...source });
    prices.push({ unit, min: 0, max: 0, ...source });
    prices.push({ unit, min: 1e-11, max: 1e30, asOf: "", url: "" });
  }
  EDGE_RATES.forEach((rate, index) => {
    const unit = UNITS[index % UNITS.length];
    prices.push({ unit, min: rate, max: rate, ...source });
    prices.push({ unit, min: 0.04, max: rate, ...source });
    prices.push({ unit, min: rate, max: 0.04, ...source });
  });
  return prices;
}

function edgePriceVectors(cost) {
  return edgePrices().map((price, index) =>
    formatPriceVector(cost, `edge/${index}`, price)
  );
}

/** Every distinct rate of every rate table. */
function tableRates(cost) {
  const rates = [];
  for (const table of Object.values(cost.PRICING)) {
    for (const row of Object.values(table)) {
      if (row.kind === "perUnit") rates.push(...Object.values(row.rates));
    }
  }
  return unique(rates);
}

/** Repeatable rates of every size a table could hold, some with noise. */
function sampledRates() {
  const random = randomSource(0x46524f4e);
  const rates = [];
  for (let index = 0; index < 600; index += 1) {
    const exponent = Math.floor(random() * 26) - 13;
    const digits = Math.floor(random() * 1e6) / 1e6;
    const rate = digits * 10 ** exponent;
    rates.push(rate, rate * 3, rate / 3);
  }
  return rates;
}

function rateVectors(cost, price) {
  const rates = unique([...EDGE_RATES, ...tableRates(cost), ...sampledRates()]);
  const lines = [];
  rates.forEach((value, index) => {
    lines.push(
      vector(`cleanFrontierRate/${index}`, "cleanFrontierRate", { value }, () =>
        price.cleanFrontierRate(value)
      )
    );
    lines.push(
      vector(
        `formatFrontierRate/${index}`,
        "formatFrontierRate",
        { value },
        () => price.formatFrontierRate(value)
      )
    );
  });
  return lines;
}

function scoreVector(cost, id, score, metric) {
  return vector(
    `formatFrontierScore/${id}`,
    "formatFrontierScore",
    { score, metric },
    () => cost.formatFrontierScore(score, metric)
  );
}

/** Every score the registry holds, under its board's metric. */
function registryScoreVectors(cost) {
  const lines = [];
  for (const [type, snapshot] of Object.entries(cost.FRONTIER)) {
    snapshot.entries.forEach((entry, at) => {
      const id = `entry/${type}/${at}`;
      lines.push(scoreVector(cost, id, entry.score, snapshot.metric));
    });
  }
  return lines;
}

/** The score of every row `frontier()` returns, under its type's metric. */
function rowScoreVectors(cost) {
  const lines = [];
  for (const info of cost.FRONTIER_TYPES) {
    cost.frontier(info.type).forEach((row, index) => {
      const id = `row/${info.type}/${index}`;
      lines.push(scoreVector(cost, id, row.score, info.metric));
    });
  }
  return lines;
}

/** Every metric the registry uses, and each key with and without a unit. */
function edgeMetrics(cost) {
  const metrics = new Map();
  for (const info of cost.FRONTIER_TYPES) {
    metrics.set(JSON.stringify(info.metric), info.metric);
  }
  for (const key of ["elo", "wer", "index"]) {
    const bare = { key, label: key, higherIsBetter: key !== "wer" };
    metrics.set(`${key} bare`, bare);
    metrics.set(`${key} %`, { ...bare, unit: "%" });
    metrics.set(`${key} pts`, { ...bare, unit: " pts" });
    metrics.set(`${key} empty`, { ...bare, unit: "" });
  }
  return [...metrics.values()];
}

function edgeScoreVectors(cost) {
  const lines = [];
  edgeMetrics(cost).forEach((metric, at) => {
    EDGE_SCORES.forEach((score, index) => {
      lines.push(scoreVector(cost, `edge/${at}/${index}`, score, metric));
    });
  });
  return lines;
}

export async function generate() {
  const cost = await load("index");
  const price = await load("frontier/price");
  const fal = await load("pricing/fal");
  writeVectors("frontier", [
    ...lookupVectors(cost),
    ...typeVectors(cost),
    ...tableVectors(cost),
    ...registryPriceVectors(cost, price),
    ...tablePriceVectors(cost, price),
    ...dynamicPriceVectors(price, fal),
    ...oddPriceVectors(cost, price),
    ...inheritedKeyPriceVectors(cost, price),
    ...inheritedProviderPriceVectors(price),
    ...rowPriceVectors(cost),
    ...edgePriceVectors(cost),
    ...rateVectors(cost, price),
    ...registryScoreVectors(cost),
    ...rowScoreVectors(cost),
    ...edgeScoreVectors(cost),
  ]);
}
