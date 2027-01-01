// Request payloads that exercise a per-unit pricing row.
//
// A per-unit row prices a request through its own small functions (`units`,
// each selector's `pick`, `warn`, `extra`), and each row reads different
// fields. `rowPayloads(provider, key)` finds, for one row, a set of
// `{ payload, hints }` cases that reaches its branches:
//
//   1. It watches which fields the row's functions read (a recording Proxy
//      around the payload and the hints), so it learns the fields from the
//      row itself and not from a hand-kept list.
//   2. It collects the values the row's code compares against: the literals
//      in the row's expression tree (rust/spec/cost/script), the parts of
//      its rate keys, and a fixed pool of ordinary and awkward values (zero,
//      negative, huge, wrong type, empty, long and non-Latin text, arrays).
//   3. It climbs, one field at a time, to a payload the row prices, and to
//      payloads that select several of its rate keys. A change that makes
//      the row read more fields counts as a small step forward, which gets
//      the climb through rules that need several fields at once.
//   4. Around each of those it changes one field at a time and keeps every
//      case whose outcome it has not seen yet.
//   5. It adds the row's cases of `row-corners.mjs`, for branches that only
//      several fields together reach.
//   6. A row that reads almost nothing, such as a flat price per call, gives
//      the search next to no cases. It gets the ordinary and awkward
//      requests of `PLAIN_CASES` too, so that its price is seen to stay.
//
// Nothing here is random and nothing depends on the clock: the same sources
// give the same cases. The cases are inputs only. What the TypeScript returns
// for them is recorded by the generators that call this.
import fs from "node:fs";
import path from "node:path";
import { SPEC_DIR, load } from "./lib.mjs";
import { cornerPayloads } from "./row-corners.mjs";

const { PRICING } = await load("pricing/index");

const ROW_CAP = 40;
const PER_PATH_CAP = 4;
const TARGET_KEYS = 6;
const ASCENT_ROUNDS = 4;
const PATH_CAP = 28;
const PATH_DEPTH = 5;
// What reading one more field is worth while climbing: less than any real
// gain, enough to prefer a case that gets further into the row's code.
const READ_WEIGHT = 0.01;
// The same for a field read only by a selector, `warn` or `extra`: a tenth
// of that, so that it breaks ties and never outweighs `units` getting on.
const OTHER_READ_WEIGHT = 0.001;
const STRING_CAP = 40;
const NUMBER_CAP = 24;
const SIZE_CAP = 6;
const UNSET = Symbol("unset");
const LONG_TEXT = "The quick brown fox jumps over the lazy dog. ".repeat(27);

const plainFields = (text, amount) => ({
  prompt: text,
  duration: amount,
  num_images: amount,
  n: amount,
});

// Requests for a row that reads too little to give the search several cases:
// an ordinary one, zeros, huge amounts and wrong types.
const PLAIN_CASES = [
  {
    payload: { ...plainFields("a cat", 5), resolution: "720p" },
    hints: undefined,
  },
  { payload: { input: plainFields("a cat", 5) }, hints: undefined },
  { payload: plainFields("", 0), hints: { durationSeconds: 0 } },
  {
    payload: plainFields(LONG_TEXT, 1e9),
    hints: { durationSeconds: 1e6, inputDurationSeconds: 7.5, outputImages: 3 },
  },
  { payload: plainFields(7, "5"), hints: { outputImages: "3" } },
];

// Ordinary and awkward values tried for every field a row reads.
const GENERIC_VALUES = [
  null,
  true,
  false,
  0,
  1,
  2,
  5,
  10,
  7.5,
  -1,
  60,
  1e9,
  "",
  "5",
  "10s",
  "abc",
  "Hello, world",
  "\u6f22\u5b57\u3068\u304b\u306a \u{1f600} na\u00efve",
  LONG_TEXT,
  "1920x1080",
  "16:9",
  "+15551234567",
  "https://example.com/a.png",
  [],
  ["a"],
  ["a", "b", "c"],
  [{}],
  [{ url: "https://example.com/a.png" }, { url: "https://example.com/b.png" }],
  {},
];

const HINT_VALUES = [0, 1, 5, 10, 7.5, -1, 30, 1e6, "5", "720p", true, null];

/** The providers with a rate table, in the order PRICING lists them. */
export const PRICED_PROVIDERS = Object.keys(PRICING);

/** The keys of one provider's per-unit rows, in table order. */
export function perUnitKeys(provider) {
  return Object.keys(PRICING[provider]).filter(
    (key) => PRICING[provider][key].kind === "perUnit"
  );
}

/** The keys of one provider's token rows, in table order. */
export function tokenKeys(provider) {
  return Object.keys(PRICING[provider]).filter(
    (key) => PRICING[provider][key].kind === "tokens"
  );
}

// ---------------------------------------------------------------------------
// The literals a row's code compares against, read from its expression tree.

const scripts = new Map();

function readScript(moduleName) {
  const file = path.join(
    SPEC_DIR,
    "script",
    `${path.basename(moduleName)}.json`
  );
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  const items = new Map();
  for (const [kind, name, body] of parsed.items) {
    if (kind !== "do") items.set(name, [kind, body]);
  }
  return { imports: parsed.imports ?? {}, items };
}

function scriptModule(moduleName) {
  if (!scripts.has(moduleName)) scripts.set(moduleName, readScript(moduleName));
  return scripts.get(moduleName);
}

function collectAll(scope, nodes) {
  for (const node of nodes) collectExpression(scope, node);
}

// An array item or a call argument: an expression, a spread or a hole.
function collectElement(scope, item) {
  if (Array.isArray(item) && item[0] === "hole") return;
  if (Array.isArray(item) && item[0] === "...") {
    collectExpression(scope, item[1]);
    return;
  }
  collectExpression(scope, item);
}

// A row's rates and source hold prices and links, and its kind, unit and
// selector names describe the row: none is a value a payload carries, so
// they are left out of the pool.
const SKIPPED_PROPERTIES = new Set([
  "rates",
  "source",
  "kind",
  "unit",
  "name",
  "required",
]);

function collectProperty(scope, property) {
  const [kind, key] = property;
  if (kind === "p" && SKIPPED_PROPERTIES.has(key)) return;
  if (kind === "c") collectExpression(scope, key);
  collectExpression(scope, property[property.length - 1]);
}

function collectProperties(scope, properties) {
  for (const property of properties) collectProperty(scope, property);
}

function collectBinding(scope, part) {
  if (part[0] === "h") return;
  const keyed = part[0] === "k";
  const pattern = keyed ? part[2] : part[1];
  const fallback = keyed ? part[3] : part[2];
  collectPattern(scope, pattern);
  if (fallback !== null && fallback !== undefined) {
    collectExpression(scope, fallback);
  }
}

function collectPattern(scope, pattern) {
  if (pattern[0] === "i") return;
  for (const part of pattern[1]) collectBinding(scope, part);
}

function collectFunction(scope, node) {
  for (const parameter of node[1]) collectBinding(scope, parameter);
  const [kind, body] = node[2];
  if (kind === "e") {
    collectExpression(scope, body);
    return;
  }
  for (const statement of body) collectStatement(scope, statement);
}

function collectOptional(scope, node, collect) {
  if (node !== null && node !== undefined) collect(scope, node);
}

function collectDeclarations(scope, node) {
  for (const [pattern, initial] of node[1]) {
    collectPattern(scope, pattern);
    collectOptional(scope, initial, collectExpression);
  }
}

const STATEMENTS = {
  var: collectDeclarations,
  ret: (scope, node) => collectOptional(scope, node[1], collectExpression),
  if: (scope, node) => {
    collectExpression(scope, node[1]);
    collectStatement(scope, node[2]);
    collectOptional(scope, node[3], collectStatement);
  },
  blk: (scope, node) => {
    for (const statement of node[1]) collectStatement(scope, statement);
  },
  x: (scope, node) => collectExpression(scope, node[1]),
  forof: (scope, node) => {
    collectPattern(scope, node[1]);
    collectExpression(scope, node[2]);
    collectStatement(scope, node[3]);
  },
  for: (scope, node) => {
    collectOptional(scope, node[1], collectStatement);
    collectOptional(scope, node[2], collectExpression);
    collectOptional(scope, node[3], collectExpression);
    collectStatement(scope, node[4]);
  },
  fn: (scope, node) => collectFunction(scope, node[2]),
};

function collectStatement(scope, node) {
  const collect = STATEMENTS[node[0]];
  if (collect) collect(scope, node);
}

function collectCall(scope, node) {
  collectExpression(scope, node[1]);
  for (const argument of node[2]) collectElement(scope, argument);
}

const firstOperand = (scope, node) => collectExpression(scope, node[1]);
const twoOperands = (scope, node) => collectAll(scope, [node[1], node[2]]);

const EXPRESSIONS = {
  i: (scope, node) => collectItem(scope.found, scope.moduleName, node[1]),
  t: (scope, node) =>
    collectAll(
      scope,
      node[2].map(([part]) => part)
    ),
  a: (scope, node) => {
    for (const item of node[1]) collectElement(scope, item);
  },
  o: (scope, node) => collectProperties(scope, node[1]),
  f: collectFunction,
  ".": firstOperand,
  "?.": firstOperand,
  "[]": twoOperands,
  "?[]": twoOperands,
  "()": collectCall,
  "?()": collectCall,
  paren: firstOperand,
  new: (scope, node) => {
    for (const argument of node[2]) collectElement(scope, argument);
  },
  bin: (scope, node) => collectAll(scope, [node[2], node[3]]),
  "&&": twoOperands,
  "||": twoOperands,
  "??": twoOperands,
  "!": firstOperand,
  neg: firstOperand,
  pos: firstOperand,
  typeof: firstOperand,
  "?:": (scope, node) => collectAll(scope, node.slice(1)),
  "=": (scope, node) => collectAll(scope, [node[2], node[3]]),
  "++": firstOperand,
};

// A bare string or number is a literal; an array is a tagged node. A tag this
// walker does not know adds nothing: the pool is a help, not a contract.
function collectExpression(scope, node) {
  if (typeof node === "string") {
    scope.found.strings.add(node);
    return;
  }
  if (typeof node === "number") {
    scope.found.numbers.add(node);
    return;
  }
  if (!Array.isArray(node)) return;
  const collect = EXPRESSIONS[node[0]];
  if (collect) collect(scope, node);
}

// A name used in a module: one of its own items, or an import from another.
function collectItem(found, moduleName, name) {
  const id = `${moduleName}#${name}`;
  if (found.visited.has(id)) return;
  found.visited.add(id);
  const module = scriptModule(moduleName);
  const imported = module.imports[name];
  if (imported) {
    collectItem(found, imported[0], imported[1]);
    return;
  }
  const item = module.items.get(name);
  if (!item) return;
  const scope = { found, moduleName };
  if (item[0] === "table") collectProperties(scope, item[1]);
  else collectExpression(scope, item[1]);
}

// The provider's table: a `table` item, or a small object-literal constant.
function tableProperties(moduleName, provider) {
  const item = scriptModule(moduleName).items.get(provider);
  if (!item) return [];
  if (item[0] === "table") return item[1];
  return Array.isArray(item[1]) && item[1][0] === "o" ? item[1][1] : [];
}

// The expressions that define one row: its own entry, or, when the row comes
// into the table through a spread, every spread of the table.
function rowExpressions(moduleName, provider, key) {
  const properties = tableProperties(moduleName, provider);
  const own = properties.find(
    (property) => property[0] === "p" && property[1] === key
  );
  if (own) return [own[2]];
  return properties
    .filter((property) => property[0] === "s")
    .map((property) => property[property.length - 1]);
}

function usefulString(text) {
  return (
    text.length > 0 &&
    text.length <= 40 &&
    text.split(" ").length <= 3 &&
    !text.startsWith("http")
  );
}

function rowLiterals(provider, key) {
  const moduleName = `pricing/${provider}`;
  const found = { strings: new Set(), numbers: new Set(), visited: new Set() };
  const scope = { found, moduleName };
  for (const expression of rowExpressions(moduleName, provider, key)) {
    collectExpression(scope, expression);
  }
  return {
    strings: [...found.strings].filter(usefulString).slice(0, STRING_CAP),
    numbers: [...found.numbers]
      .filter((number) => Number.isFinite(number))
      .slice(0, NUMBER_CAP),
  };
}

// ---------------------------------------------------------------------------
// The values tried for one row.

// A rate key part such as "2048x1152" also stands for the object a request
// carries the two numbers in.
function sizeForms(text) {
  const match = /^([1-9]\d*)x([1-9]\d*)$/.exec(text);
  if (!match) return [];
  return [{ width: Number(match[1]), height: Number(match[2]) }];
}

function numericForms(text) {
  const match = /^(\d+(?:\.\d+)?)/.exec(text);
  return match ? [Number(match[1])] : [];
}

function neighbours(number) {
  if (!Number.isInteger(number) || Math.abs(number) > 1e6) return [number];
  return [number, number - 1, number + 1];
}

function uniqueValues(values) {
  const seen = new Set();
  const out = [];
  for (const value of values) {
    const id = JSON.stringify(value) ?? "undefined";
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(value);
  }
  return out;
}

// The row's own key comes first: a table keyed by model reads it back from
// `payload.model`.
function rowValues(key, row, literals) {
  const parts = Object.keys(row.rates).flatMap((rate) => rate.split("|"));
  const strings = uniqueValues([key, ...parts, ...literals.strings]).slice(
    0,
    STRING_CAP
  );
  const numbers = [
    ...literals.numbers.flatMap(neighbours),
    ...strings.flatMap(numericForms),
  ];
  const sizes = strings.flatMap(sizeForms).slice(0, SIZE_CAP);
  return uniqueValues([...strings, ...numbers, ...sizes, ...GENERIC_VALUES]);
}

function hintValues(values) {
  const strings = values.filter((value) => typeof value === "string");
  return uniqueValues([...HINT_VALUES, ...strings.slice(0, 12)]);
}

// ---------------------------------------------------------------------------
// Watching what a row reads, and calling it.

const isIndex = (key) => /^(?:0|[1-9]\d*)$/.test(key);

// A trace holds the fields a row has read: `paths` over the whole search (the
// fields worth changing, capped), `reads` during one case, and `unitsReads`,
// how many of those the row's `units` function made (how far it got).
function newTrace() {
  return { paths: new Map(), reads: new Set(), unitsReads: 0 };
}

// A read of an array item is not counted as getting further: turning a text
// into a list makes a row read "more" without reaching anything new.
function noteAccess(trace, keys) {
  const id = keys.join("\u0000");
  if (!isIndex(keys[keys.length - 1])) trace.reads.add(id);
  if (keys.length > PATH_DEPTH || trace.paths.size >= PATH_CAP) return;
  if (!trace.paths.has(id)) trace.paths.set(id, keys);
}

function watchedRead(target, key, keys, trace) {
  if (typeof key === "symbol") return Reflect.get(target, key);
  const item = Reflect.get(target, key);
  if (typeof item === "function") return item;
  const here = [...keys, key];
  // Of an array only the first item is followed: one item shows what a row
  // reads from each, and later ones would leave holes when set alone.
  if (!Array.isArray(target) || key === "0") noteAccess(trace, here);
  return watched(item, here, trace);
}

function watchedProbe(key, keys, trace) {
  if (typeof key === "string") noteAccess(trace, [...keys, key]);
}

// A value that records every field read from it, at any depth.
function watched(value, keys, trace) {
  if (value === null || typeof value !== "object") return value;
  return new Proxy(value, {
    get: (target, key) => watchedRead(target, key, keys, trace),
    has(target, key) {
      watchedProbe(key, keys, trace);
      return Reflect.has(target, key);
    },
    getOwnPropertyDescriptor(target, key) {
      watchedProbe(key, keys, trace);
      return Reflect.getOwnPropertyDescriptor(target, key);
    },
  });
}

function attempt(run) {
  try {
    return { value: run() };
  } catch (error) {
    return { throws: error instanceof Error ? error.message : String(error) };
  }
}

// Everything a row says about one case. The hints are always an object here,
// so that a row's reads of them are seen; a case with no hint set is handed
// out with `hints: undefined`.
function outcomeOf(row, state, trace) {
  trace.reads.clear();
  const payload = watched(state.payload, ["p"], trace);
  const hints = watched(state.hints, ["h"], trace);
  const units = attempt(() => row.units(payload, hints));
  // How far `units` got. The other functions are left out of the count: a
  // warning that gives up early reads less, and that is no step back.
  trace.unitsReads = trace.reads.size;
  return {
    units,
    picks: row.select.map((selector) =>
      attempt(() => selector.pick(payload, hints))
    ),
    warn: attempt(() => row.warn?.(payload, hints)),
    extra: attempt(() => row.extra?.(payload, hints)),
  };
}

function signatureValue(key, value) {
  if (value === undefined) return "$undefined";
  if (typeof value === "number" && !Number.isFinite(value)) return `$${value}`;
  return value;
}

const signatureOf = (outcome) => JSON.stringify(outcome, signatureValue);

function variantKey(outcome) {
  return outcome.picks
    .map((pick) => pick.value)
    .filter(Boolean)
    .join("|");
}

function unitsScore(units) {
  if ("throws" in units) return -10;
  if (typeof units.value !== "number" || !Number.isFinite(units.value)) {
    return 0;
  }
  return units.value > 0 ? 3 : 2;
}

function pickScore(pick) {
  if ("throws" in pick) return -10;
  return pick.value === undefined ? 0 : 1;
}

// How close a case is to one the row prices.
function pricedScore(row, outcome) {
  let total = unitsScore(outcome.units);
  for (const pick of outcome.picks) total += pickScore(pick);
  if (Object.hasOwn(row.rates, variantKey(outcome))) total += 5;
  if ("throws" in outcome.warn || "throws" in outcome.extra) total -= 10;
  return total;
}

// How close a case is to one that selects the rate key `target`.
function targetScore(row, outcome, target) {
  const key = variantKey(outcome);
  const base = pricedScore(row, outcome);
  if (key === target) return 1000 + base;
  const have = key.split("|");
  const shared = target.split("|").filter((part) => have.includes(part));
  return shared.length * 10 + base;
}

// ---------------------------------------------------------------------------
// Changing one field of a case.

function childFor(nextKey) {
  return isIndex(nextKey) ? [] : {};
}

function descend(node, key, nextKey) {
  const next = node[key];
  if (next === null || typeof next !== "object") node[key] = childFor(nextKey);
  return node[key];
}

function assign(root, keys, value) {
  let node = root;
  for (let index = 0; index < keys.length - 1; index += 1) {
    node = descend(node, keys[index], keys[index + 1]);
  }
  const last = keys[keys.length - 1];
  if (value === UNSET) delete node[last];
  else node[last] = structuredClone(value);
}

// The case with one field set (or removed). `keys` starts with "p" for the
// payload or "h" for the hints.
function withValue(state, keys, value) {
  const next = structuredClone(state);
  const root = keys[0] === "p" ? next.payload : next.hints;
  assign(root, keys.slice(1), value);
  return next;
}

// The values tried for one field. An array item is never removed (that
// would leave a hole) and never set to another array.
function candidatesFor(keys, pools) {
  const values = keys[0] === "h" ? pools.hints : pools.payload;
  if (!isIndex(keys[keys.length - 1])) return [UNSET, ...values];
  return values.filter((value) => !Array.isArray(value));
}

// ---------------------------------------------------------------------------
// The search.

// The score of one case: what the search is after, plus a little for every
// field the row read on the way.
function scoreState(search, state) {
  const outcome = outcomeOf(search.row, state, search.trace);
  const { reads, unitsReads } = search.trace;
  return (
    search.scoreOf(outcome) +
    READ_WEIGHT * unitsReads +
    OTHER_READ_WEIGHT * (reads.size - unitsReads)
  );
}

function climbField(search, best, keys) {
  let current = best;
  for (const value of candidatesFor(keys, search.pools)) {
    const state = withValue(current.state, keys, value);
    const score = scoreState(search, state);
    if (score > current.score) current = { state, score };
  }
  return current;
}

// One field at a time, keep whatever raises the score, until a whole pass
// raises nothing. Fields found on the way are visited in the next pass.
function climb(search, start) {
  let best = { state: start, score: scoreState(search, start) };
  for (let round = 0; round < ASCENT_ROUNDS; round += 1) {
    const before = best.score;
    for (const keys of [...search.trace.paths.values()]) {
      best = climbField(search, best, keys);
    }
    if (best.score === before) break;
  }
  return best.state;
}

// A few of the row's rate keys, spread evenly over the table.
function targetKeys(row) {
  const keys = Object.keys(row.rates);
  if (keys.length <= TARGET_KEYS) return keys;
  const step = (keys.length - 1) / (TARGET_KEYS - 1);
  const picked = [];
  for (let index = 0; index < TARGET_KEYS; index += 1) {
    picked.push(keys[Math.round(index * step)]);
  }
  return [...new Set(picked)];
}

// Where a climb starts: the empty payload, and the payload that names the
// row. A table keyed by model reads the key back from `payload.model`, and a
// rule that needs the model and a second field at once gives a climb from
// the empty payload nothing to follow.
function seedStates(key) {
  return [
    { payload: {}, hints: {} },
    { payload: { model: key }, hints: {} },
  ];
}

function bestClimb(search, seeds) {
  const climbed = seeds.map((seed) => climb(search, seed));
  const scores = climbed.map((state) => scoreState(search, state));
  return climbed[scores.indexOf(Math.max(...scores))];
}

function baseStates(key, row, pools, trace) {
  const seeds = seedStates(key);
  const priced = bestClimb(
    { row, pools, trace, scoreOf: (outcome) => pricedScore(row, outcome) },
    seeds
  );
  const targeted = targetKeys(row).map((target) =>
    climb(
      {
        row,
        pools,
        trace,
        scoreOf: (outcome) => targetScore(row, outcome, target),
      },
      priced
    )
  );
  return [seeds[0], priced, ...targeted];
}

// Around one case, the cases that differ in one field and whose outcome has
// not been seen: at most PER_PATH_CAP per field.
function sweepField(sweep, base, keys) {
  let kept = 0;
  for (const value of candidatesFor(keys, sweep.pools)) {
    if (kept >= PER_PATH_CAP) return;
    const state = withValue(base, keys, value);
    const signature = signatureOf(outcomeOf(sweep.row, state, sweep.trace));
    if (sweep.seen.has(signature)) continue;
    sweep.seen.add(signature);
    sweep.byField.get(keys.join("\u0000")).push(state);
    kept += 1;
  }
}

function sweepBase(sweep, base) {
  for (const keys of [...sweep.trace.paths.values()]) {
    const id = keys.join("\u0000");
    if (!sweep.byField.has(id)) sweep.byField.set(id, []);
    sweepField(sweep, base, keys);
  }
}

// Take from every field in turn, so that a cap leaves each field some cases.
function interleave(lists, limit) {
  const out = [];
  for (let round = 0; out.length < limit; round += 1) {
    const taken = lists.filter((list) => round < list.length);
    if (taken.length === 0) break;
    for (const list of taken) out.push(list[round]);
  }
  return out.slice(0, limit);
}

// A request reaches the estimator as JSON, so a case is what JSON carries: a
// place the climb left empty in a list is null and no hole.
function toCase(state) {
  const { payload, hints } = JSON.parse(JSON.stringify(state));
  return { payload, hints: Object.keys(hints).length > 0 ? hints : undefined };
}

function uniqueCases(states) {
  return uniqueValues(states.map(toCase));
}

function searchRow(provider, key) {
  const row = PRICING[provider][key];
  const payloadPool = rowValues(key, row, rowLiterals(provider, key));
  const pools = { payload: payloadPool, hints: hintValues(payloadPool) };
  const trace = newTrace();
  const bases = baseStates(key, row, pools, trace);
  const sweep = { row, pools, trace, seen: new Set(), byField: new Map() };
  for (const base of bases) sweepBase(sweep, base);
  const room = ROW_CAP - bases.length;
  const swept = interleave([...sweep.byField.values()], room);
  return uniqueCases([...bases, ...swept]);
}

function rowCases(provider, key) {
  const cases = [...searchRow(provider, key), ...cornerPayloads(provider, key)];
  return cases.length < PLAIN_CASES.length
    ? uniqueValues([...cases, ...PLAIN_CASES])
    : cases;
}

const cache = new Map();

/**
 * The cases for one per-unit row: `[{ payload, hints }]`, where `hints` is
 * undefined when the case sets none. The first case is the empty payload.
 * A row that is not per-unit (a token row, an unknown key) has no cases.
 */
export function rowPayloads(provider, key) {
  const id = `${provider}\u0000${key}`;
  if (cache.has(id)) return cache.get(id);
  const table = PRICING[provider];
  const isPerUnit =
    table !== undefined &&
    Object.hasOwn(table, key) &&
    table[key].kind === "perUnit";
  const cases = isPerUnit ? rowCases(provider, key) : [];
  cache.set(id, cases);
  return cases;
}
