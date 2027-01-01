// Vectors for the tables (endpoint billing, cost tiers, gated endpoints,
// pricing keys, the rate tables' own data, slugs), for compareCost, and for
// the JavaScript rules that src/js.rs and src/js_value.rs carry over to Rust.
//
// Writes rust/spec/cost/vectors/tables-<part>.jsonl.gz. The table vectors
// call the built package and are replayed by ../tests/tables_vectors.rs. The
// rule vectors (tables-js-*) call the JavaScript operation itself
// (`String(x)`, `x.toFixed(d)`, `JSON.stringify(v)`, ...), which is what the
// Rust helper stands in for, and are replayed by ../tests/js_vectors.rs.
import { load, randomSource, vector, writeVectors } from "./lib.mjs";

// ---------------------------------------------------------------- shared

// A method and a dot path that no table lists.
const UNLISTED_METHOD = "TRACE";
const UNLISTED_PATH = "an.unlisted.leaf";

// Providers no table has: unknown names, near misses of real ones, and names
// every JavaScript object answers to.
const UNKNOWN_PROVIDERS = [
  "",
  "nope",
  "OPENAI",
  "openai ",
  " openai",
  "Kie",
  "constructor",
  "__proto__",
  "toString",
];

// Keys every JavaScript object answers to without having them.
const INHERITED_KEYS = Object.getOwnPropertyNames(Object.prototype).sort();

function unique(values) {
  return [...new Set(values)];
}

/** One call of a function that takes (provider, method, dotPath). */
function endpointVector(id, name, call, endpoint) {
  const { provider, method, dotPath } = endpoint;
  return vector(id, name, endpoint, () => call(provider, method, dotPath));
}

/** The endpoint a row names; a provider-wide row gets a method and a path. */
function endpointOf(match) {
  return {
    provider: match.provider,
    method: match.method ?? "GET",
    dotPath: match.dotPath ?? UNLISTED_PATH,
  };
}

/** A row's endpoint and its near misses: case, an unlisted method or path. */
function endpointVariants(match) {
  const exact = endpointOf(match);
  const { provider, method, dotPath } = exact;
  return [
    ["exact", exact],
    ["lower", { provider, method: method.toLowerCase(), dotPath }],
    ["method", { provider, method: UNLISTED_METHOD, dotPath }],
    ["path", { provider, method, dotPath: `${dotPath}.nope` }],
  ];
}

/** Endpoints of providers that are not there, and of ones asked oddly. */
function strayEndpoints(rows) {
  const samples = [rows[0], rows[Math.floor(rows.length / 2)]];
  const found = [];
  for (const provider of UNKNOWN_PROVIDERS) {
    for (const row of samples) {
      found.push({ ...endpointOf(row.match), provider });
    }
  }
  for (const provider of unique(rows.map((row) => row.match.provider))) {
    found.push({ provider, method: "", dotPath: "" });
    found.push({ provider, method: "GET", dotPath: "" });
    found.push({ provider, method: "", dotPath: UNLISTED_PATH });
    found.push({ provider, method: "POST", dotPath: UNLISTED_PATH });
    found.push({ provider, method: "Get", dotPath: UNLISTED_PATH });
    found.push({
      provider: provider.toUpperCase(),
      method: "GET",
      dotPath: "",
    });
    found.push({ provider: `${provider} `, method: "GET", dotPath: "" });
  }
  return found;
}

/** A whole table, a slice per vector so a mismatch names a short range. */
function tableVectors(name, rows, size) {
  const lines = [
    vector(`${name}.length`, `${name}.length`, {}, () => rows.length),
  ];
  for (let start = 0; start < rows.length; start += size) {
    const end = Math.min(start + size, rows.length);
    lines.push(
      vector(`${name}/${start}`, name, { start, end }, () =>
        rows.slice(start, end)
      )
    );
  }
  return lines;
}

// -------------------------------------------------------------- billing

const BILLING_FUNCTIONS = ["endpointBilling", "resolveEndpointBillingPolicy"];

function billingCalls(cost, id, endpoint) {
  return BILLING_FUNCTIONS.map((name) =>
    endpointVector(`${name}/${id}`, name, cost[name], endpoint)
  );
}

/** Both lookups for every row of ENDPOINT_BILLING and its near misses. */
function billingRowVectors(cost) {
  const lines = [];
  cost.ENDPOINT_BILLING.forEach((policy, index) => {
    for (const [label, endpoint] of endpointVariants(policy.match)) {
      lines.push(...billingCalls(cost, `${index}/${label}`, endpoint));
    }
  });
  return lines;
}

function billingStrayVectors(cost) {
  return strayEndpoints(cost.ENDPOINT_BILLING).flatMap((endpoint, index) =>
    billingCalls(cost, `stray/${index}`, endpoint)
  );
}

/** The providers that have billing rows, sorted: the files the port reads. */
function billingProviderVector(cost) {
  return vector(
    "ENDPOINT_BILLING.providers",
    "ENDPOINT_BILLING.providers",
    {},
    () => unique(cost.ENDPOINT_BILLING.map((row) => row.match.provider)).sort()
  );
}

function billingVectors(cost) {
  return [
    ...billingRowVectors(cost),
    ...billingStrayVectors(cost),
    ...tableVectors("ENDPOINT_BILLING", cost.ENDPOINT_BILLING, 200),
    billingProviderVector(cost),
  ];
}

// ---------------------------------------------------- endpoint cost policy

const POLICY_FUNCTIONS = [
  "classifyEndpoint",
  "resolveEndpointCostPolicy",
  "isEndpointExplicitlyClassified",
  "shouldRunEndpointByDefault",
];

function policyCalls(cost, id, endpoint) {
  return POLICY_FUNCTIONS.map((name) =>
    endpointVector(`${name}/${id}`, name, cost[name], endpoint)
  );
}

/** The four lookups for every policy and its near misses. */
function policyRowVectors(cost) {
  const lines = [];
  cost.ENDPOINT_COST_POLICIES.forEach((policy, index) => {
    for (const [label, endpoint] of endpointVariants(policy.match)) {
      lines.push(...policyCalls(cost, `policy/${index}/${label}`, endpoint));
    }
  });
  return lines;
}

/** The four lookups for the endpoint of every billing row. */
function policyBillingVectors(cost) {
  return cost.ENDPOINT_BILLING.flatMap((row, index) =>
    policyCalls(cost, `billing/${index}`, endpointOf(row.match))
  );
}

function policyStrayVectors(cost) {
  return strayEndpoints(cost.ENDPOINT_COST_POLICIES).flatMap(
    (endpoint, index) => policyCalls(cost, `stray/${index}`, endpoint)
  );
}

function policyTableVectors(cost) {
  return [
    ...tableVectors("ENDPOINT_COST_POLICIES", cost.ENDPOINT_COST_POLICIES, 200),
    vector("GATED_COST_TIERS", "GATED_COST_TIERS", {}, () => [
      ...cost.GATED_COST_TIERS,
    ]),
  ];
}

// ------------------------------------------------------------ cost tier

const scratch = new DataView(new ArrayBuffer(8));

/** The double one step from `x`, toward +Infinity when `direction` is 1. */
function neighbour(x, direction) {
  if (!Number.isFinite(x)) return x;
  if (x === 0) return direction * Number.MIN_VALUE;
  scratch.setFloat64(0, x);
  const away = x > 0 === direction > 0;
  scratch.setBigUint64(0, scratch.getBigUint64(0) + (away ? 1n : -1n));
  return scratch.getFloat64(0);
}

function above(x) {
  return neighbour(x, 1);
}

function below(x) {
  return neighbour(x, -1);
}

/** Costs at and around both tier bounds, and every value that is not one. */
function tierCosts(cost) {
  const cheap = cost.CHEAP_MAX_USD;
  const expensive = cost.EXPENSIVE_MAX_USD;
  return [
    0,
    -0,
    Number.MIN_VALUE,
    -Number.MIN_VALUE,
    -0.01,
    -1,
    0.005,
    below(cheap),
    cheap,
    above(cheap),
    0.01 + 1e-17,
    0.02,
    0.5,
    below(expensive),
    expensive,
    above(expensive),
    1.5,
    100,
    Number.MAX_VALUE,
    NaN,
    Infinity,
    -Infinity,
  ];
}

function costVectors(cost) {
  const inputs = [undefined, null, ...tierCosts(cost)];
  return inputs.map((usd, index) =>
    vector(`classifyCostUsd/${index}`, "classifyCostUsd", { usd }, () =>
      cost.classifyCostUsd(usd)
    )
  );
}

// Where an estimate says its figure came from, and names it never says.
const ESTIMATE_SOURCES = [
  "free",
  "per-unit-table",
  "tokens-heuristic+table",
  "declared-tokens+table",
  "other",
  "",
  "FREE",
];

// Breakdowns with and without a rate. A rate that is there counts, zero
// included; a rate set to undefined is not there.
const BREAKDOWNS = [
  {},
  { inputUsdPerMillion: 3 },
  { outputUsdPerMillion: 15 },
  { perUnitUsd: 0.08 },
  { inputUsdPerMillion: 0 },
  { outputUsdPerMillion: 0 },
  { perUnitUsd: 0 },
  { inputUsdPerMillion: 3, outputUsdPerMillion: 15 },
  { inputUsdPerMillion: 3, outputUsdPerMillion: 15, perUnitUsd: 0.08 },
  {
    inputUsdPerMillion: undefined,
    outputUsdPerMillion: undefined,
    perUnitUsd: undefined,
  },
  { units: 5, unit: "seconds" },
  { inputTokens: 10, outputTokens: 20 },
  { units: 5, unit: "seconds", perUnitUsd: 0.08, extraUsd: 0.5 },
];

function tierEstimates(cost) {
  const estimates = [undefined, null];
  for (const source of ESTIMATE_SOURCES) {
    for (const breakdown of BREAKDOWNS) {
      for (const usd of tierCosts(cost)) {
        estimates.push({ usd, source, breakdown });
      }
    }
  }
  return estimates;
}

function estimateTierVectors(cost) {
  const lines = [];
  tierEstimates(cost).forEach((estimate, index) => {
    for (const name of ["isCostPolicyKnown", "classifyEstimate"]) {
      lines.push(
        vector(`${name}/${index}`, name, { estimate }, () =>
          cost[name](estimate)
        )
      );
    }
  });
  return lines;
}

function tierConstantVectors(cost) {
  return [
    vector("COST_TIERS", "COST_TIERS", {}, () => [...cost.COST_TIERS]),
    vector("CHEAP_MAX_USD", "CHEAP_MAX_USD", {}, () => cost.CHEAP_MAX_USD),
    vector("EXPENSIVE_MAX_USD", "EXPENSIVE_MAX_USD", {}, () => {
      return cost.EXPENSIVE_MAX_USD;
    }),
  ];
}

function policyVectors(cost) {
  return [
    ...policyRowVectors(cost),
    ...policyBillingVectors(cost),
    ...policyStrayVectors(cost),
    ...policyTableVectors(cost),
    ...costVectors(cost),
    ...estimateTierVectors(cost),
    ...tierConstantVectors(cost),
  ];
}

// -------------------------------------------------------------- compare

const BASES = ["stated", "derived", "usage-only", "none"];

// Quotes: none, zero, zero that warns (the estimator failing closed), free
// by source or by status, with and without warnings, and plain figures.
const ESTIMATES = [
  null,
  { usd: 0 },
  { usd: 0, warnings: [] },
  { usd: 0, warnings: ["no rate for this model"] },
  { usd: 0, source: "per-unit-table", warnings: [] },
  { usd: 0, source: "per-unit-table", warnings: ["first", "second"] },
  { usd: 0, source: "free" },
  { usd: 0, source: "free", warnings: ["a free call that warns"] },
  { usd: 0, status: "zero" },
  { usd: 0, status: "zero", warnings: ["a followup that warns"] },
  { usd: 0, status: "priced", warnings: ["priced at nothing"] },
  { usd: 0, status: "unavailable", warnings: ["no answer"] },
  { usd: 0, source: "FREE", status: "Zero", warnings: ["wrong case"] },
  { usd: -0 },
  { usd: -0, warnings: ["negative zero that warns"] },
  { usd: 0.5 },
  { usd: 0.5, source: "free" },
  { usd: 0.5, status: "zero" },
  { usd: 0.5, source: "per-unit-table", status: "priced", warnings: ["w"] },
  { usd: 0.98 },
  { usd: 0.9799999999999999 },
  { usd: 1 },
  { usd: 1.02 },
  { usd: 1.0200000000000002 },
  { usd: 2 },
  { usd: -1 },
  { usd: 1e-12 },
  { usd: 1e12 },
  { usd: NaN },
  { usd: Infinity },
  { usd: -Infinity },
];

// What the provider stated before credits, and what was paid.
const ACTUAL_FIGURES = [
  [null, null],
  [null, 0],
  [null, -0],
  [null, 0.5],
  [null, 1],
  [0, null],
  [0, 1],
  [1, null],
  [1, 0.5],
  [0.5, 0],
  [null, -1],
  [null, 1e-12],
  [null, NaN],
  [null, Infinity],
];

// The share of the actual that still counts as a match.
const TOLERANCE_OPTIONS = [
  {},
  { tolerance: undefined },
  { tolerance: null },
  { tolerance: 0.02 },
  { tolerance: 0 },
  { tolerance: 0.5 },
  { tolerance: 1 },
  { tolerance: -0.5 },
  { tolerance: NaN },
  { tolerance: Infinity },
];

/** A whole CostActual; compareCost reads four of its fields. */
function actualOf(statedListUsd, usd, basis, settled) {
  return {
    provider: "openai",
    dotPath: "v1.chat.completions",
    model: "gpt-compare",
    usage: {},
    evidence: [],
    statedUsd: usd,
    statedListUsd,
    derivedUsd: null,
    usd,
    basis,
    settled,
    rateAsOf: null,
    warnings: [],
  };
}

function compareVector(cost, id, estimate, actual, options) {
  const input =
    options === undefined
      ? { estimate, actual }
      : { estimate, actual, options };
  return vector(`compareCost/${id}`, "compareCost", input, () =>
    options === undefined
      ? cost.compareCost(estimate, actual)
      : cost.compareCost(estimate, actual, options)
  );
}

/** Every quote against every figure, settled or not, under every basis. */
function compareGridVectors(cost) {
  const lines = [];
  ESTIMATES.forEach((estimate, e) => {
    ACTUAL_FIGURES.forEach(([list, usd], a) => {
      for (const basis of BASES) {
        for (const settled of [true, false]) {
          const id = `grid/${e}/${a}/${basis}/${settled}`;
          const actual = actualOf(list, usd, basis, settled);
          lines.push(compareVector(cost, id, estimate, actual, undefined));
        }
      }
    });
  });
  return lines;
}

/** Every quote against a few figures under every tolerance option. */
function compareToleranceVectors(cost) {
  const figures = [
    [null, null],
    [null, 0],
    [null, 1],
    [1, 0.5],
    [null, -1],
    [null, Infinity],
  ];
  const lines = [];
  ESTIMATES.forEach((estimate, e) => {
    figures.forEach(([list, usd], a) => {
      TOLERANCE_OPTIONS.forEach((options, t) => {
        const id = `tolerance/${e}/${a}/${t}`;
        const actual = actualOf(list, usd, "stated", true);
        lines.push(compareVector(cost, id, estimate, actual, options));
      });
    });
  });
  return lines;
}

/** Quotes at, just inside and just outside what a tolerance allows. */
function boundaryQuotes(actualUsd, tolerance) {
  const share = tolerance ?? 0.02;
  const allowed = Math.abs(actualUsd) * share;
  const high = actualUsd + allowed;
  const low = actualUsd - allowed;
  return unique([
    actualUsd,
    above(actualUsd),
    below(actualUsd),
    high,
    above(high),
    below(high),
    low,
    above(low),
    below(low),
    actualUsd * (1 + share),
    actualUsd * (1 - share),
    0,
    actualUsd * 2,
    actualUsd / 2,
  ]);
}

function compareBoundaryVectors(cost) {
  const actuals = [
    0.01, 0.07, 0.1, 1, 3.37, 1234.5678, 123456.789, 1e-9, 1e12, -1, -3.37,
  ];
  const tolerances = [undefined, 0.02, 0, 0.5, 1, 0.1, 1e-9];
  const lines = [];
  actuals.forEach((actualUsd, a) => {
    tolerances.forEach((tolerance, t) => {
      boundaryQuotes(actualUsd, tolerance).forEach((usd, q) => {
        const estimate = { usd, source: "per-unit-table", warnings: [] };
        const actual = actualOf(null, actualUsd, "stated", true);
        const options = tolerance === undefined ? undefined : { tolerance };
        const id = `boundary/${a}/${t}/${q}`;
        lines.push(compareVector(cost, id, estimate, actual, options));
      });
    });
  });
  return lines;
}

function compareVectors(cost) {
  return [
    ...compareGridVectors(cost),
    ...compareToleranceVectors(cost),
    ...compareBoundaryVectors(cost),
  ];
}

// ------------------------------------------- paid endpoints, pricing keys

const PAID_FUNCTIONS = ["lookupPaidEndpoint", "isPaidEndpoint"];

function paidCalls(cost, id, endpoint) {
  return PAID_FUNCTIONS.map((name) =>
    endpointVector(`${name}/${id}`, name, cost[name], endpoint)
  );
}

/** A gated endpoint asked with one field off: case, a space, a swap. */
function paidVariants(key) {
  const { provider, method, dotPath } = key;
  return [
    ["exact", key],
    ["lower", { provider, method: method.toLowerCase(), dotPath }],
    ["provider-case", { provider: provider.toUpperCase(), method, dotPath }],
    ["path-case", { provider, method, dotPath: dotPath.toUpperCase() }],
    ["path-prefix", { provider, method, dotPath: dotPath.slice(0, -1) }],
    ["path-longer", { provider, method, dotPath: `${dotPath}.more` }],
    ["method", { provider, method: UNLISTED_METHOD, dotPath }],
    ["swapped", { provider, method: dotPath, dotPath: method }],
    ["spaced", { provider: ` ${provider}`, method, dotPath }],
    ["empty", { provider, method: "", dotPath: "" }],
  ];
}

function paidVectors(cost) {
  const lines = [];
  cost.PAID_ENDPOINTS.forEach((entry, index) => {
    for (const [label, endpoint] of paidVariants(entry.key)) {
      lines.push(...paidCalls(cost, `paid/${index}/${label}`, endpoint));
    }
  });
  cost.ENDPOINT_BILLING.forEach((row, index) => {
    lines.push(...paidCalls(cost, `billing/${index}`, endpointOf(row.match)));
  });
  strayEndpoints(cost.ENDPOINT_BILLING).forEach((endpoint, index) => {
    lines.push(...paidCalls(cost, `stray/${index}`, endpoint));
  });
  lines.push(...tableVectors("PAID_ENDPOINTS", cost.PAID_ENDPOINTS, 200));
  return lines;
}

/** The lookup estimateEndpoint does: one key built from the three parts. */
function pricingKeyVector(cost, id, endpoint) {
  const { provider, method, dotPath } = endpoint;
  return vector(
    `ENDPOINT_PRICING_KEYS.lookup/${id}`,
    "ENDPOINT_PRICING_KEYS.lookup",
    endpoint,
    () => cost.ENDPOINT_PRICING_KEYS[`${provider} ${method} ${dotPath}`]
  );
}

/** The three parts of a key: the dot path keeps any later space. */
function splitPricingKey(key) {
  const [provider, method, ...rest] = key.split(" ");
  return { provider, method, dotPath: rest.join(" ") };
}

function pricingKeyVectors(cost) {
  const table = cost.ENDPOINT_PRICING_KEYS;
  const lines = [
    vector("ENDPOINT_PRICING_KEYS", "ENDPOINT_PRICING_KEYS", {}, () =>
      Object.entries(table)
    ),
  ];
  Object.keys(table).forEach((key, index) => {
    const endpoint = splitPricingKey(key);
    const { provider, method, dotPath } = endpoint;
    lines.push(pricingKeyVector(cost, `key/${index}`, endpoint));
    const lower = { provider, method: method.toLowerCase(), dotPath };
    lines.push(pricingKeyVector(cost, `key/${index}/lower`, lower));
    const longer = { provider, method, dotPath: `${dotPath}.nope` };
    lines.push(pricingKeyVector(cost, `key/${index}/longer`, longer));
  });
  cost.ENDPOINT_BILLING.forEach((row, index) => {
    const endpoint = endpointOf(row.match);
    lines.push(pricingKeyVector(cost, `billing/${index}`, endpoint));
  });
  strayEndpoints(cost.ENDPOINT_BILLING).forEach((endpoint, index) => {
    lines.push(pricingKeyVector(cost, `stray/${index}`, endpoint));
  });
  for (const name of INHERITED_KEYS) {
    const bare = { provider: name, method: "", dotPath: "" };
    lines.push(pricingKeyVector(cost, `inherited/${name}`, bare));
  }
  return lines;
}

// ------------------------------------------------------- the rate tables

const isFunction = (value) => typeof value === "function";

const withoutFunctions = (object) =>
  Object.fromEntries(
    Object.entries(object).filter(([, value]) => !isFunction(value))
  );

/** A row as data: what it says, and which optional functions it has. What
 * the functions do is recorded by script.mjs and estimate.mjs. */
function rowData(entry) {
  if (entry.kind !== "perUnit") return entry;
  return {
    ...withoutFunctions(entry),
    select: entry.select.map(withoutFunctions),
    ...(isFunction(entry.warn) ? { warn: true } : {}),
    ...(isFunction(entry.extra) ? { extra: true } : {}),
  };
}

/** Every row of every table, in order. */
function pricingVectors(cost) {
  const constant = (name, read) => vector(name, name, {}, read);
  return [
    constant("PRICING_AS_OF", () => cost.PRICING_AS_OF),
    constant("PRICING.providers", () => Object.keys(cost.PRICING)),
    ...Object.entries(cost.PRICING).map(([provider, table]) =>
      vector(`PRICING/${provider}`, "PRICING", { provider }, () =>
        Object.entries(table).map(([key, entry]) => [key, rowData(entry)])
      )
    ),
  ];
}

// ---------------------------------------------------------------- slugs

const SLUG_FUNCTIONS = ["modelSlug", "modelDisplay"];

// Models no table has, for a provider that is there.
const UNKNOWN_MODELS = ["", " ", "nope", "no/such/model", "unpriced"];

// What a provider that is not there is asked for: the text goes into the
// TypeError's message as it is.
const STRAY_MODELS = [
  "x",
  "",
  "gpt-x",
  "12",
  "a'b\"c",
  "line\nbreak\ttab",
  "caf\u00e9 \u{1f600}",
  "m".repeat(300),
];

function slugVector(cost, name, id, provider, model) {
  return vector(`${name}/${id}`, name, { provider, model }, () =>
    cost[name](provider, model)
  );
}

function slugCalls(cost, id, provider, model) {
  return SLUG_FUNCTIONS.map((name) =>
    slugVector(cost, name, id, provider, model)
  );
}

/** Every provider of either table with every model either table has. */
function slugModels(cost) {
  const providers = unique([
    ...Object.keys(cost.MODEL_SLUGS),
    ...Object.keys(cost.MODEL_DISPLAY),
  ]);
  return providers.map((provider) => ({
    provider,
    models: unique([
      ...Object.keys(cost.MODEL_SLUGS[provider] ?? {}),
      ...Object.keys(cost.MODEL_DISPLAY[provider] ?? {}),
    ]),
  }));
}

/** Both names of every model, and of near misses of each provider's first. */
function slugKnownVectors(cost) {
  const lines = [];
  for (const { provider, models } of slugModels(cost)) {
    models.forEach((model, index) => {
      lines.push(...slugCalls(cost, `${provider}/${index}`, provider, model));
    });
    const first = models[0];
    const misses = [
      ...UNKNOWN_MODELS,
      first.toUpperCase(),
      `${first} `,
      ` ${first}`,
      first.slice(0, -1),
    ];
    unique(misses).forEach((model, index) => {
      const id = `${provider}/miss/${index}`;
      lines.push(...slugCalls(cost, id, provider, model));
    });
  }
  return lines;
}

function slugStrayVectors(cost) {
  const providers = ["nope", "", "OPENAI", "openai ", " fal", "Kie"];
  const lines = [];
  providers.forEach((provider, p) => {
    STRAY_MODELS.forEach((model, m) => {
      lines.push(...slugCalls(cost, `stray/${p}/${m}`, provider, model));
    });
  });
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

function throwsWhenCalled(run) {
  try {
    run();
    return false;
  } catch {
    return true;
  }
}

/**
 * A provider that names a member every object inherits: the table lookup
 * finds that member, and the model is read from it. Where that read finds
 * nothing, or throws, the TypeScript throws, and the vector records it.
 * Where it finds a property of the member (a function, a number, a name)
 * the TypeScript returns that property; no Rust slug can be one, so those
 * calls are left out.
 */
function slugInheritedVectors(cost) {
  const lines = [];
  for (const provider of INHERITED_KEYS) {
    const models = [...reachableKeys({}[provider]), ...UNKNOWN_MODELS];
    unique(models).forEach((model, index) => {
      for (const name of SLUG_FUNCTIONS) {
        if (!throwsWhenCalled(() => cost[name](provider, model))) continue;
        const id = `inherited/${provider}/${index}`;
        lines.push(slugVector(cost, name, id, provider, model));
      }
    });
  }
  return lines;
}

function slugTableVectors(cost) {
  const lines = [];
  for (const name of ["MODEL_SLUGS", "MODEL_DISPLAY"]) {
    const table = cost[name];
    lines.push(
      vector(`${name}.providers`, `${name}.providers`, {}, () =>
        Object.keys(table)
      )
    );
    for (const provider of Object.keys(table)) {
      lines.push(
        vector(`${name}/${provider}`, name, { provider }, () =>
          Object.entries(table[provider])
        )
      );
    }
  }
  return lines;
}

function slugVectors(cost) {
  return [
    ...slugKnownVectors(cost),
    ...slugStrayVectors(cost),
    ...slugInheritedVectors(cost),
    ...slugTableVectors(cost),
  ];
}

// ------------------------------------------------- JavaScript: numbers

/** A double from its two halves. */
function fromBits(high, low) {
  scratch.setUint32(0, high);
  scratch.setUint32(4, low);
  return scratch.getFloat64(0);
}

function hex32(word) {
  return word.toString(16).padStart(8, "0");
}

/** A double as sixteen hex digits; every NaN is "nan". */
function bitsOf(x) {
  if (Number.isNaN(x)) return "nan";
  scratch.setFloat64(0, x);
  return hex32(scratch.getUint32(0)) + hex32(scratch.getUint32(4));
}

function word(random) {
  return Math.floor(random() * 4294967296);
}

function below32(random, limit) {
  return Math.floor(random() * limit);
}

/** Any double: every sign, exponent and mantissa is as likely as another. */
function anyDouble(random) {
  return fromBits(word(random), word(random));
}

function digitString(random, count) {
  let text = "";
  for (let index = 0; index < count; index += 1) {
    text += below32(random, 10);
  }
  return text;
}

/** One to seventeen digits at a power of ten in the range given. */
function decimalDouble(random, lowest, highest) {
  const digits = digitString(random, 1 + below32(random, 17));
  const exponent = lowest + below32(random, highest - lowest + 1);
  return Number(`${digits}e${exponent}`);
}

function withNeighbours(values) {
  return values.flatMap((value) => [below(value), value, above(value)]);
}

function range(from, to, step = 1) {
  const values = [];
  for (let value = from; value <= to; value += step) values.push(value);
  return values;
}

// Doubles where a rule changes: zero, the notation switches of String(x) at
// 1e21 and 1e-6, the end of exact integers at 2^53, the subnormals, the
// largest and smallest values, and the three that are not numbers.
function edgeDoubles() {
  const named = [
    0,
    -0,
    NaN,
    Infinity,
    -Infinity,
    Number.MIN_VALUE,
    Number.MAX_VALUE,
    Number.EPSILON,
    Number.MAX_SAFE_INTEGER,
    Number.MIN_SAFE_INTEGER,
    2.2250738585072014e-308,
    2.225073858507201e-308,
    4.4501477170144023e-308,
    0.1,
    0.2,
    0.1 + 0.2,
    0.5,
    1.5,
    2.5,
    1 / 3,
    2 / 3,
    100,
    123.456,
    1e21 + 2 ** 17,
    123456789012345680000,
    1.2345678901234568e21,
    0.000001234,
    1.234e-7,
    0.49999999999999994,
    0.5000000000000001,
    4503599627370495.5,
    4503599627370496,
    4503599627370497,
    9007199254740992,
    1e300,
    1e-300,
    5e-320,
    25,
    1.005,
    2.675,
    1.45,
    8.345,
    0.045,
    0.000001,
    0.0000001,
    1e21,
    1e-7,
  ];
  const switches = withNeighbours([1e21, 1e-6, 1e-7, 2 ** 53, 2 ** 52, 1, 10]);
  const signed = [...named, ...switches].flatMap((value) => [value, -value]);
  return unique(signed.map(bitsOf));
}

/** Every power of ten a double can be near, with the doubles beside it. */
function powersOfTen() {
  const values = range(-324, 308).map((exponent) => Number(`1e${exponent}`));
  return withNeighbours(values);
}

function powersOfTwo() {
  return range(-1074, 1023, 2).map((exponent) => 2 ** exponent);
}

function integersNearTheSafeLimit() {
  const limit = 2 ** 53;
  const offsets = range(-4, 4);
  return [
    ...offsets.map((offset) => limit + offset),
    ...offsets.map((offset) => -limit + offset),
    ...offsets.map((offset) => limit * 2 + offset * 2),
  ];
}

function repeated(count, make) {
  return Array.from({ length: count }, (unused, index) => make(index));
}

/** The doubles String(x) is asked for. */
function stringDoubles() {
  const random = randomSource(0x53545231);
  const sampled = [
    ...repeated(3000, () => anyDouble(random)),
    ...repeated(1500, () => decimalDouble(random, -330, 310)),
    ...repeated(600, () => decimalDouble(random, -9, 22)),
    ...repeated(300, () => fromBits(below32(random, 0x100000), word(random))),
    ...repeated(300, () => below32(random, 1000000) / 1000),
  ];
  const fixed = [
    ...powersOfTen(),
    ...powersOfTwo(),
    ...integersNearTheSafeLimit(),
  ];
  const signed = fixed.flatMap((value) => [value, -value]);
  return unique([...edgeDoubles(), ...[...sampled, ...signed].map(bitsOf)]);
}

/** A double back from the text `bitsOf` wrote. */
function doubleOf(bits) {
  if (bits === "nan") return NaN;
  return fromBits(parseInt(bits.slice(0, 8), 16), parseInt(bits.slice(8), 16));
}

function numberToStringVectors() {
  return stringDoubles().map((bits, index) =>
    vector(`String(x)/${index}`, "String(x)", { bits }, () =>
      String(doubleOf(bits))
    )
  );
}

/** A decimal whose digit after `digits` places is a 5: a tie, or nearly. */
function nearTie(random, digits) {
  const whole = below32(random, 1000);
  return Number(`${whole}.${digitString(random, digits)}5`);
}

/** An exact tie at `digits` places: an odd count of 2^-(digits + 1). */
function exactTie(random, digits) {
  const odd = below32(random, 2 ** Math.min(digits + 4, 30)) * 2 + 1;
  return odd / 2 ** (digits + 1);
}

/** The doubles x.toFixed(digits) is asked for, for one digit count. */
function fixedDoubles(random, digits) {
  const sampled = [
    ...repeated(110, () => decimalDouble(random, -24, 21)),
    ...repeated(40, () => decimalDouble(random, -3, 3)),
    ...repeated(25, () => anyDouble(random)),
    ...repeated(30, () => nearTie(random, digits)),
    ...repeated(12, () => exactTie(random, digits)),
    ...repeated(12, () => -exactTie(random, digits)),
  ];
  return unique([...edgeDoubles(), ...sampled.map(bitsOf)]);
}

function toFixedVector(bits, digits, id) {
  return vector(`x.toFixed(d)/${id}`, "x.toFixed(d)", { bits, digits }, () =>
    doubleOf(bits).toFixed(digits)
  );
}

function toFixedVectors() {
  const random = randomSource(0x46495844);
  const lines = [];
  for (const digits of range(0, 20)) {
    fixedDoubles(random, digits).forEach((bits, index) => {
      lines.push(toFixedVector(bits, digits, `${digits}/${index}`));
    });
  }
  for (const digits of [21, 30, 50, 100]) {
    edgeDoubles().forEach((bits, index) => {
      lines.push(toFixedVector(bits, digits, `${digits}/${index}`));
    });
  }
  return lines;
}

// What trim() removes, and characters that look as if it might.
const WHITE_SPACE = [
  "\t",
  "\n",
  "\v",
  "\f",
  "\r",
  " ",
  "\u00a0",
  "\u1680",
  "\u2000",
  "\u2001",
  "\u2002",
  "\u2003",
  "\u2004",
  "\u2005",
  "\u2006",
  "\u2007",
  "\u2008",
  "\u2009",
  "\u200a",
  "\u2028",
  "\u2029",
  "\u202f",
  "\u205f",
  "\u3000",
  "\ufeff",
];

const NOT_WHITE_SPACE = [
  "\u0000",
  "\u0008",
  "\u001c",
  "\u001f",
  "\u007f",
  "\u0085",
  "\u00ad",
  "\u180e",
  "\u200b",
  "\u200c",
  "\u200d",
  "\u2060",
  "\u3164",
];

// Texts Number(s) reads in its own way: signs, a bare point, exponents, the
// three prefixes, the one word, and junk.
const NUMBER_TEXTS = [
  "",
  "0",
  "-0",
  "+0",
  "00",
  "007",
  "-007",
  "0.0",
  "-0.0",
  "00.5",
  "5",
  "+5",
  "-5",
  "+-5",
  "-+5",
  "--5",
  "++5",
  "+ 5",
  "- 5",
  "+",
  "-",
  ".",
  "+.",
  "-.",
  ".5",
  "+.5",
  "-.5",
  "5.",
  "+5.",
  "-5.",
  "5.5",
  "1.2.3",
  "..1",
  "1..",
  "12",
  "12.5",
  "42",
  "42abc",
  "abc42",
  "4 2",
  "4.9",
  "4,9",
  "1,000",
  "1_000",
  "1 000",
  "12px",
  "1e3",
  "1E3",
  "1e+3",
  "1e-3",
  "1e",
  "1e+",
  "1e-",
  "e3",
  ".e3",
  "1.e3",
  ".1e3",
  "1e3.5",
  "1e3e3",
  "1e03",
  "1e0",
  "-1e-0",
  "0e0",
  "-0e0",
  "0e99999999999",
  "1e21",
  "1e22",
  "1e308",
  "1e309",
  "1e400",
  "-1e400",
  "1e-323",
  "1e-324",
  "1e-400",
  "-1e-400",
  "1e99999999999999999999",
  "1e-99999999999999999999",
  "1.7976931348623157e308",
  "1.7976931348623158e308",
  "1.7976931348623159e308",
  "4.9e-324",
  "2.4703282292062328e-324",
  "2.4703282292062327e-324",
  "2.2250738585072011e-308",
  "2.2250738585072014e-308",
  "9007199254740991",
  "9007199254740992",
  "9007199254740993",
  "9007199254740995",
  "-9007199254740993",
  "18446744073709551615",
  "18446744073709551616",
  "123456789012345678901234567890",
  "0.1",
  "0.30000000000000004",
  "0.1000000000000000055511151231257827021181583404541015625",
  "0.10000000000000000555111512312578270211815834045410156250000001",
  "1.00000000000000011102230246251565404236316680908203125",
  "1.00000000000000011102230246251565404236316680908203124",
  "1.00000000000000011102230246251565404236316680908203126",
  "Infinity",
  "+Infinity",
  "-Infinity",
  "+-Infinity",
  "infinity",
  "INFINITY",
  "Inf",
  "inf",
  "-inf",
  "Infinit",
  "Infinityx",
  "Infinity1",
  "NaN",
  "nan",
  "-NaN",
  "0x10",
  "0X10",
  "0x1f",
  "0x1F",
  "0XaB",
  "0x",
  "0X",
  "0xg",
  "0x1g",
  "0x 1",
  "0x1.8",
  "0x1p3",
  "0x-1",
  "-0x10",
  "+0x10",
  "0x0",
  "0x00ff",
  "0x_1",
  "0x1fffffffffffff",
  "0x20000000000000",
  "0x20000000000001",
  "0x20000000000002",
  "0x20000000000003",
  "0x200000000000011",
  "0x200000000000010",
  "0x2000000000000100000001",
  "0x3fffffffffffffffffff",
  "0xffffffffffffffffffffffffffffffff",
  "0b0",
  "0b1",
  "0B101",
  "0b",
  "0b2",
  "0b12",
  "0b1.1",
  "-0b1",
  "0b11111111111111111111111111111111111111111111111111111",
  "0b100000000000000000000000000000000000000000000000000001",
  "0b1000000000000000000000000000000000000000000000000000011",
  "0o0",
  "0o7",
  "0O17",
  "0o",
  "0o8",
  "0o78",
  "-0o7",
  "0o400000000000000001",
  "0o4000000000000000011",
  "017",
  "08",
  "0e",
  "0.",
  "abc",
  "true",
  "false",
  "null",
  "undefined",
  "[object Object]",
  "1n",
  "0n",
  "$5",
  "5%",
  "5e",
  "five",
  "\u0663",
  "\uff11\uff12",
  "12\uff13",
  "1\u0000",
  "\u00001",
  "1\u200b",
  "\u200b1",
  "1\u180e",
  "\u00851",
];

function hexDigits(random, count) {
  let text = "";
  for (let index = 0; index < count; index += 1) {
    text += below32(random, 16).toString(16);
  }
  return text;
}

function radixDigits(random, count, radix) {
  let text = String(1 + below32(random, radix - 1));
  for (let index = 1; index < count; index += 1) {
    text += below32(random, radix);
  }
  return text;
}

/** Prefixed literals of every length, past what a double holds exactly. */
function prefixedTexts(random) {
  const texts = [];
  for (let index = 0; index < 220; index += 1) {
    const digits = hexDigits(random, 1 + below32(random, 30));
    texts.push(`0x${digits}`, `0X${digits.toUpperCase()}`);
  }
  for (let index = 0; index < 120; index += 1) {
    texts.push(`0b${radixDigits(random, 1 + below32(random, 80), 2)}`);
    texts.push(`0o${radixDigits(random, 1 + below32(random, 30), 8)}`);
  }
  return texts;
}

/** The ways JavaScript itself writes a double, read back. */
function writtenTexts(random) {
  const texts = [];
  for (let index = 0; index < 500; index += 1) {
    const x =
      index % 2 === 0 ? anyDouble(random) : decimalDouble(random, -30, 30);
    if (!Number.isFinite(x)) continue;
    texts.push(String(x), x.toExponential(), x.toPrecision(1 + (index % 21)));
    texts.push(x.toExponential(index % 21));
    if (Math.abs(x) < 1e21) texts.push(x.toFixed(index % 21));
  }
  return texts;
}

/** Long digit runs: more digits than a double keeps, to be rounded once. */
function longTexts(random) {
  const texts = [];
  for (let index = 0; index < 260; index += 1) {
    const whole = digitString(random, 1 + below32(random, 40));
    const fraction = digitString(random, 1 + below32(random, 40));
    const exponent = below32(random, 61) - 30;
    texts.push(whole, `${whole}.${fraction}`, `.${fraction}e${exponent}`);
    texts.push(`${whole}e${exponent}`, `-${whole}.${fraction}E+${index % 9}`);
  }
  return texts;
}

/** White space, and what is not white space, around and inside a text. */
function paddedTexts(cores) {
  const texts = [];
  for (const pad of [...WHITE_SPACE, ...NOT_WHITE_SPACE]) {
    for (const core of cores) {
      texts.push(`${pad}${core}`, `${core}${pad}`, `${pad}${core}${pad}`);
      texts.push(`${core.slice(0, 1)}${pad}${core.slice(1)}`);
    }
    texts.push(pad, `${pad}${pad}`);
  }
  texts.push(
    WHITE_SPACE.join(""),
    `${WHITE_SPACE.join("")}7${WHITE_SPACE.join("")}`
  );
  return texts;
}

function numberTexts() {
  const random = randomSource(0x4e554d42);
  return unique([
    ...NUMBER_TEXTS,
    ...paddedTexts(["12", "-1.5", "0x1f", "Infinity", "abc"]),
    ...prefixedTexts(random),
    ...writtenTexts(random),
    ...longTexts(random),
  ]);
}

function stringToNumberVectors() {
  return numberTexts().map((text, index) =>
    vector(`Number(s)/${index}`, "Number(s)", { text }, () =>
      bitsOf(Number(text))
    )
  );
}

/** The doubles Math.round and the integer tests are asked for. */
function roundDoubles() {
  const random = randomSource(0x524f554e);
  const halves = repeated(260, () => below32(random, 2 ** 31) + 0.5);
  const wide = repeated(120, () => Math.floor(random() * 2 ** 52) + 0.5);
  const small = repeated(200, () => random() * 2 - 1);
  const sampled = [
    ...halves,
    ...wide,
    ...small,
    ...repeated(400, () => decimalDouble(random, -4, 17)),
    ...repeated(250, () => anyDouble(random)),
    ...repeated(120, () => below32(random, 2 ** 31)),
    ...withNeighbours(range(-4, 4).map((whole) => whole + 0.5)),
    ...integersNearTheSafeLimit(),
  ];
  const signed = sampled.flatMap((value) => [value, -value]);
  return unique([...edgeDoubles(), ...signed.map(bitsOf)]);
}

function roundVectors() {
  return roundDoubles().map((bits, index) =>
    vector(`Math.round(x)/${index}`, "Math.round(x)", { bits }, () =>
      bitsOf(Math.round(doubleOf(bits)))
    )
  );
}

function integerTestVectors() {
  const tests = [
    ["Number.isInteger(x)", Number.isInteger],
    ["Number.isSafeInteger(x)", Number.isSafeInteger],
  ];
  const lines = [];
  roundDoubles().forEach((bits, index) => {
    for (const [name, test] of tests) {
      lines.push(
        vector(`${name}/${index}`, name, { bits }, () => test(doubleOf(bits)))
      );
    }
  });
  return lines;
}

/** JSON.stringify of a lone number: what `number_value` must write. */
function numberValueVectors() {
  const random = randomSource(0x4e56414c);
  const sampled = [
    ...repeated(300, () => anyDouble(random)),
    ...repeated(300, () => decimalDouble(random, -25, 25)),
    ...repeated(200, () => below32(random, 2 ** 31) - 2 ** 30),
    ...integersNearTheSafeLimit(),
  ];
  const doubles = unique([...edgeDoubles(), ...sampled.map(bitsOf)]);
  return doubles.map((bits, index) =>
    vector(`JSON.stringify(x)/${index}`, "JSON.stringify(x)", { bits }, () =>
      JSON.stringify(doubleOf(bits))
    )
  );
}

function numberConstantVectors() {
  const name = "Number.MAX_SAFE_INTEGER";
  return [vector(name, name, {}, () => bitsOf(Number.MAX_SAFE_INTEGER))];
}

function numberVectors() {
  return [
    ...numberToStringVectors(),
    ...toFixedVectors(),
    ...stringToNumberVectors(),
    ...roundVectors(),
    ...integerTestVectors(),
    ...numberValueVectors(),
    ...numberConstantVectors(),
  ];
}

// --------------------------------------------------- JavaScript: text

// Texts whose length in UTF-16 units is not their length in bytes or in
// characters. A lone surrogate is left out: no Rust string can hold one.
const LENGTH_TEXTS = [
  "",
  "a",
  "abc",
  "\u00e9",
  "e\u0301",
  "\u4e2d\u6587",
  "\u{1f600}",
  "a\u{1f600}b",
  "\u{1f468}\u200d\u{1f469}\u200d\u{1f467}\u200d\u{1f466}",
  "\u{1f1f9}\u{1f1ed}",
  "\u{1d4b3}",
  "\u{10000}",
  "\u{10ffff}",
  "\uffff",
  "\ud7ff\ue000",
  "\u0000",
  "\u0000\u0000",
  "tab\tnew\nline",
  "\u2764\ufe0f",
  "\u{1f44d}\u{1f3fd}",
  "x".repeat(1000),
  "\u{1f600}".repeat(100),
];

function codePoint(random) {
  const pick = below32(random, 10);
  if (pick < 4) return 0x20 + below32(random, 0x5f);
  if (pick < 6) return below32(random, 0xd800);
  if (pick < 8) return 0xe000 + below32(random, 0x2000);
  return 0x10000 + below32(random, 0x100000);
}

function randomText(random) {
  const points = repeated(below32(random, 24), () => codePoint(random));
  return String.fromCodePoint(...points);
}

function lengthVectors() {
  const random = randomSource(0x4c454e47);
  const texts = unique([
    ...LENGTH_TEXTS,
    ...repeated(260, () => randomText(random)),
  ]);
  return texts.map((text, index) =>
    vector(`s.length/${index}`, "s.length", { text }, () => text.length)
  );
}

function trimTexts() {
  const random = randomSource(0x5452494d);
  const cores = ["", "a", "a b", "\u{1f600}", "0"];
  const mixed = repeated(160, () => {
    const pads = [...WHITE_SPACE, ...NOT_WHITE_SPACE, "x", ""];
    const pick = () => pads[below32(random, pads.length)];
    return `${pick()}${pick()}${randomText(random)}${pick()}${pick()}`;
  });
  const texts = [...paddedTexts(cores), ...mixed, ...LENGTH_TEXTS];
  // Padding inside a core can part a surrogate pair, which no Rust string can
  // hold.
  return unique(texts).filter((text) => text.isWellFormed());
}

function trimVectors() {
  return trimTexts().map((text, index) =>
    vector(`s.trim()/${index}`, "s.trim()", { text }, () => text.trim())
  );
}

/** Every code point trim() removes: the whole set, not a sample. */
function whiteSpaceVector() {
  const input = { from: 0, to: 0x10ffff };
  return vector("white space", "white space", input, () => {
    const found = [];
    for (let point = 0; point <= 0x10ffff; point += 1) {
      if (point >= 0xd800 && point <= 0xdfff) continue;
      if (String.fromCodePoint(point).trim() === "") found.push(point);
    }
    return found;
  });
}

// JSON texts, read by JSON.parse here and by serde_json there: every kind
// of value, numbers written in ways JSON.stringify would not write them,
// every escape, keys that are array indices, and keys said twice.
const JSON_TEXTS = [
  "null",
  "true",
  "false",
  "0",
  "-0",
  "0.0",
  "-0.0",
  "-0e5",
  "0e0",
  "1",
  "-1",
  "5",
  "1.0",
  "1.5",
  "-2.5",
  "0.1",
  "100",
  "1e2",
  "1.0e2",
  "1E2",
  "1e+2",
  "1e21",
  "1E21",
  "1e+21",
  "1.5e21",
  "999999999999999900000",
  "123456789012345680000",
  "1e-6",
  "1e-7",
  "0.000001",
  "0.0000001",
  "1.5e-7",
  "1e300",
  "1e-300",
  "5e-324",
  "4.9e-324",
  "2.2250738585072014e-308",
  "1.7976931348623157e308",
  "0.30000000000000004",
  "9007199254740991",
  "9007199254740992",
  "9007199254740993",
  "-9007199254740993",
  "9223372036854775807",
  "9223372036854775808",
  "-9223372036854775808",
  "-9223372036854775809",
  "18446744073709551615",
  "18446744073709551616",
  "123456789012345678901234567890",
  "0.1000000000000000055511151231257827021181583404541015625",
  '""',
  '"a"',
  '"0"',
  '"false"',
  '" "',
  '"null"',
  '"12"',
  '"abc"',
  '"caf\u00e9"',
  '"\u{1f600}"',
  '"\\ud83d\\ude00"',
  '"\\u0041\\u00e9"',
  '"line\\nbreak"',
  '"tab\\there"',
  '"quote\\"back\\\\slash"',
  '"\\u0000\\u0001\\u0007\\u000b\\u000e\\u001f"',
  '"\\b\\f\\r\\n\\t"',
  '"\\/"',
  '"\u007f\u0080\u009f"',
  '"\u2028\u2029"',
  '"\\u2028\\u2029"',
  '"\ufeff\ufffe\uffff"',
  "[]",
  "[1]",
  "[1,2,3]",
  "[null]",
  "[null,null]",
  "[[]]",
  "[[],[]]",
  "[[1,[2,[3]]]]",
  '["a",null,true,1.5]',
  "[{}]",
  '[{"a":1}]',
  "[-0]",
  "[1e21,1e-7]",
  '[""]',
  '["",""]',
  "[[null]]",
  "[true,false]",
  '["x",["y",["z"]]]',
  "{}",
  '{"a":1}',
  '{"a":{"b":{"c":[]}}}',
  '{"b":1,"a":2}',
  '{"2":"two","1":"one","b":0,"a":0,"0":"zero"}',
  '{"10":1,"9":2,"1":3}',
  '{"01":1,"1":2,"00":3,"0":4}',
  '{"-1":1,"1":2,"-0":3}',
  '{"1.5":1,"1":2,"1e3":3,"+1":4," 1":5}',
  '{"4294967294":1,"4294967295":2,"4294967296":3,"1":4}',
  '{"9007199254740991":1,"2":2,"b":3,"1":4}',
  '{"a":1,"b":2,"a":3}',
  '{"1":"first","a":0,"1":"again"}',
  '{"__proto__":1,"a":2}',
  '{"constructor":1,"toString":2,"valueOf":3}',
  '{"":1," ":2}',
  '{"a b":1,"\u00e9":2,"\u{1f600}":3}',
  '{"key\\nwith\\"escapes":1}',
  '{"a":[],"b":{},"c":null}',
  '{"nested":{"2":{"1":{"0":"deep"}}}}',
  '{"a":-0,"b":1e21,"c":1.0}',
  ' { "a" : [ 1 , 2 ] , "b" : { } } ',
  '[{"b":[{"2":1,"1":[]}],"a":{"x":[[],{}]}}]',
];

// Keys a random object draws from: names, array indices and near indices.
const RANDOM_KEYS = [
  "a",
  "b",
  "key",
  "0",
  "1",
  "2",
  "10",
  "007",
  "-1",
  "1.5",
  "",
  " ",
  "\u00e9",
  'quote"d',
  "new\nline",
  "4294967294",
  "4294967295",
];

function randomScalar(random) {
  const pick = below32(random, 8);
  if (pick === 0) return null;
  if (pick === 1) return random() < 0.5;
  if (pick === 2) return below32(random, 2000) - 1000;
  if (pick === 3) return decimalDouble(random, -12, 24);
  if (pick === 4) return randomText(random);
  if (pick === 5) return "";
  if (pick === 6) return below32(random, 3) - 1;
  return `${WHITE_SPACE[below32(random, 6)]}"\\${randomText(random)}`;
}

function randomObject(random, depth) {
  const object = {};
  for (let index = below32(random, 5); index > 0; index -= 1) {
    const key = RANDOM_KEYS[below32(random, RANDOM_KEYS.length)];
    object[key] = randomJson(random, depth - 1);
  }
  return object;
}

/** A JSON value of any kind, nested up to `depth` deep. */
function randomJson(random, depth) {
  const pick = below32(random, 10);
  if (depth === 0 || pick < 4) return randomScalar(random);
  if (pick < 7) {
    return repeated(below32(random, 5), () => randomJson(random, depth - 1));
  }
  return randomObject(random, depth);
}

function jsonTexts() {
  const random = randomSource(0x4a534f4e);
  const sampled = repeated(320, () => JSON.stringify(randomJson(random, 4)));
  return unique([...JSON_TEXTS, ...sampled]);
}

/** A number as bits when the value is one; undefined when it is not. */
function numberOf(value) {
  return typeof value === "number" ? bitsOf(value) : undefined;
}

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Each entry's key with its value as JSON text. */
function writtenEntries(value) {
  return Object.entries(value).map(([key, item]) => [
    key,
    JSON.stringify(item),
  ]);
}

const TEXT = "String(v)";

const VALUE_OPERATIONS = [
  ["typeof v", (value) => typeof value],
  ["Boolean(v)", (value) => Boolean(value)],
  [TEXT, (value) => String(value)],
  ["number of v", numberOf],
  ["JSON.stringify(v)", (value) => JSON.stringify(value)],
];

const OBJECT_OPERATIONS = [
  ["Object.keys(v)", (value) => Object.keys(value)],
  ["Object.entries(v)", writtenEntries],
];

/** An object that hides the inherited toString with a value of its own:
 * JavaScript refuses to turn one into text, and `js::to_js_string` does not. */
const hidesToString = (value) =>
  isPlainObject(value) && Object.hasOwn(value, "toString");

function operationsOn(value) {
  const all = isPlainObject(value)
    ? [...VALUE_OPERATIONS, ...OBJECT_OPERATIONS]
    : VALUE_OPERATIONS;
  return hidesToString(value) ? all.filter(([name]) => name !== TEXT) : all;
}

function jsonValueVectors() {
  return jsonTexts().flatMap((json, index) => {
    const value = JSON.parse(json);
    return operationsOn(value).map(([name, run]) =>
      vector(`${name}/${index}`, name, { json }, () => run(value))
    );
  });
}

// Values a pricing rule can hand back: what JSON has, and what it has not.
const JS_VALUES = [
  undefined,
  null,
  true,
  false,
  0,
  -0,
  1,
  -1,
  1.5,
  NaN,
  Infinity,
  -Infinity,
  1e21,
  1e-7,
  123456789,
  0.1 + 0.2,
  Number.MIN_VALUE,
  2 ** 53,
  "",
  " ",
  "0",
  "-0",
  "12",
  " 12 ",
  "1.5",
  "1e3",
  "0x10",
  "0b11",
  "0o7",
  "Infinity",
  "-Infinity",
  "NaN",
  "abc",
  "true",
  "false",
  "null",
  "undefined",
  "12px",
  "\n",
  "\u00a0 7 \ufeff",
  "\u{1f600}",
  [],
  [5],
  ["5"],
  [" 5 "],
  [1, 2],
  [null],
  [undefined],
  [[]],
  [[1]],
  [[1], [2]],
  ["a", null, undefined, 1],
  [true],
  [false],
  [NaN],
  [-0],
  [Infinity],
  [{}],
  [[null, undefined]],
  ["0x10"],
  [""],
  [[[]]],
  [1, [2, [3, [4]]]],
  [undefined, undefined],
  [null, 1e21, -1e-7],
  {},
  { a: 1 },
  { a: undefined },
  { a: undefined, b: 2 },
  { a: null },
  { a: NaN, b: Infinity, c: -0, d: -Infinity },
  { nested: { list: [1, undefined, NaN, -0], gone: undefined } },
  { 2: "two", 1: "one", b: 0, a: 0 },
  { list: [{ gone: undefined, kept: [undefined] }] },
];

/**
 * A value as the vector's input carries it. `encode` in lib.mjs drops an
 * undefined property and writes an undefined item as null; marking each
 * undefined first keeps it, so the Rust side reads the value that was used.
 */
function marked(value) {
  if (value === undefined) return { $undefined: true };
  if (Array.isArray(value)) return value.map(marked);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, marked(item)])
  );
}

/** What JSON keeps of a value: wrapped, so undefined has an answer too. */
function throughJson(value) {
  return JSON.parse(JSON.stringify([value]))[0];
}

const JS_VALUE_OPERATIONS = [
  ["JsValue Number(v)", (value) => bitsOf(Number(value))],
  ["JsValue String(v)", (value) => String(value)],
  ["JsValue Boolean(v)", (value) => Boolean(value)],
  ["JsValue typeof v", (value) => typeof value],
  ["JsValue v == null", (value) => value == null],
  ["JsValue v === undefined", (value) => value === undefined],
  ["JsValue through JSON", throughJson],
];

function jsValueVectors() {
  const lines = [];
  JS_VALUES.forEach((value, index) => {
    for (const [name, run] of JS_VALUE_OPERATIONS) {
      const input = { value: marked(value) };
      lines.push(vector(`${name}/${index}`, name, input, () => run(value)));
    }
  });
  return lines;
}

function textVectors() {
  return [
    ...lengthVectors(),
    ...trimVectors(),
    whiteSpaceVector(),
    ...jsonValueVectors(),
    ...jsValueVectors(),
  ];
}

// ----------------------------------------------------------------- write

export async function generate() {
  const cost = await load("index");
  writeVectors("tables-billing", billingVectors(cost));
  writeVectors("tables-policy", policyVectors(cost));
  writeVectors("tables-compare", compareVectors(cost));
  writeVectors("tables-paid", [
    ...paidVectors(cost),
    ...pricingKeyVectors(cost),
  ]);
  writeVectors("tables-pricing", pricingVectors(cost));
  writeVectors("tables-slugs", slugVectors(cost));
  writeVectors("tables-js-number", numberVectors());
  writeVectors("tables-js-text", textVectors());
}
