// Requests to try a schema with: those the test suite really sent, the same
// with a few things changed, and ones made up from the exported schema tables
// (`export-schemas.mjs`). The numbers and texts a hand-written check compares
// with are used as values, so its branches are reached. The same seed gives
// the same requests.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const REPO = path.resolve(import.meta.dirname, "../../..");
const SPEC = path.join(REPO, "rust/spec");

// ---------------------------------------------------------------------------
// Chance
// ---------------------------------------------------------------------------

/** A small generator (mulberry32): the same seed gives the same run. */
export class Dice {
  constructor(seed) {
    this.state = seed >>> 0;
  }

  /** A number from 0 up to 1. */
  roll() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let mixed = this.state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  }

  chance(part) {
    return this.roll() < part;
  }

  below(count) {
    return Math.floor(this.roll() * count);
  }

  pick(items) {
    return items[this.below(items.length)];
  }
}

export function seedOf(text) {
  let hash = 2166136261;
  for (const char of text) {
    hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  }
  return hash >>> 0;
}

// ---------------------------------------------------------------------------
// Files, which JSON cannot hold
// ---------------------------------------------------------------------------

const isPlain = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function mapValues(value, change) {
  if (Array.isArray(value)) return value.map((item) => change(item));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, change(item)])
  );
}

const files = new WeakMap();

/**
 * The value as a caller has it: `{"$blob": {..}}` turned into a file, and
 * `{"$bytes": {..}}` into bytes.
 */
export function revive(value) {
  if (value === null || typeof value !== "object") return value;
  if (isPlain(value) && isPlain(value.$bytes)) {
    const bytes = new Uint8Array(Buffer.from(value.$bytes.base64, "base64"));
    files.set(bytes, value);
    return bytes;
  }
  if (isPlain(value) && isPlain(value.$blob)) {
    const { filename, type, base64 } = value.$blob;
    const bytes = [Buffer.from(base64 ?? "", "base64")];
    const file =
      typeof filename === "string"
        ? new File(bytes, filename, { type })
        : new Blob(bytes, { type });
    files.set(file, value);
    return file;
  }
  return mapValues(value, revive);
}

function stoodFor(value) {
  return !(isPlain(value) && value.$undefined === true);
}

/** A described value without what only stands for `undefined`. */
function defined(value) {
  if (Array.isArray(value)) return value.map(defined);
  if (!isPlain(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, item]) => stoodFor(item))
      .map(([key, item]) => [key, defined(item)])
  );
}

/** The value that a described one, as a vector holds it, stands for. */
export function valueFrom(described) {
  return stoodFor(described) ? revive(defined(described)) : undefined;
}

/** What JSON.stringify keeps of a result, files written back as they came. */
function written(value) {
  if (files.has(value)) return files.get(value);
  if (typeof value === "function") return undefined;
  if (value === null || typeof value !== "object") return value;
  return mapValues(value, written);
}

// ---------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------

const TEXTS = [
  "",
  " ",
  "a",
  "abc",
  "naïve 你好",
  "👩‍🚀 up",
  "line\nbreak",
  "0",
  "12",
  "-1",
  "true",
  "auto",
  "16:9",
  "1024x1024",
  "https://example.com/a.png",
  "http://example.com",
  "https:/broken",
  "ftp://example.com/x",
  "  https://example.com/pad  ",
  "https://exa\nmple.com/b.mp4",
  "https://example.com:8443/v.mp4?x=1#f",
  "data:image/png;base64,iVBORw0KGgo=",
  "asset://abc",
  "2026-02-29",
  "2024-02-29",
  "2026-13-01",
  "2026-01-31",
  "YWJj",
  "YWJ=",
  "toString",
  "__proto__",
];

const NUMBERS = [
  0, 1, -1, 2, 3, 5, 7, 8, 10, 16, 30, 64, 100, 512, 1000, 1024, 0.1, 0.5, 1.5,
  -0.5, 0.07, 2.03, 1e-7, 1e21, 9007199254740991, 9007199254740992,
  -9007199254740992, 4294967296,
];

const FILES = [
  {
    $blob: { filename: "a.png", type: "image/png", base64: "iVBORw==" },
  },
  { $blob: { type: "audio/mpeg", base64: "SUQz" } },
];

const LONG = [40, 200, 1001, 5001, 20001];

/** Numbers and texts a set of trees mentions, with their neighbours. */
function constantsIn(tree, found) {
  if (typeof tree === "number") {
    for (const near of [tree - 1, tree, tree + 1]) found.numbers.add(near);
  }
  if (typeof tree === "string" && tree.length < 200) found.texts.add(tree);
  if (Array.isArray(tree)) tree.slice(1).forEach((x) => constantsIn(x, found));
}

/** Everything one schema leads to: its nodes, and what its checks mention. */
export class Reach {
  constructor(tables, root) {
    this.tables = tables;
    this.nodes = new Set();
    this.functions = new Set();
    this.values = new Set();
    this.found = { numbers: new Set(), texts: new Set() };
    this.node(root);
    this.numbers = [...this.found.numbers];
    this.texts = [...this.found.texts];
  }

  refer(tree) {
    for (const [, mark, place] of JSON.stringify(tree).matchAll(
      /\["i","([#@])(\d+)"\]/g
    )) {
      if (mark === "#") this.code(Number(place));
      else this.shared(Number(place));
    }
  }

  code(place) {
    if (this.functions.has(place)) return;
    this.functions.add(place);
    const { code, names } = this.tables.code.functions[place];
    constantsIn(code, this.found);
    for (const tree of Object.values(names)) {
      constantsIn(tree, this.found);
      this.refer(tree);
    }
  }

  shared(place) {
    if (this.values.has(place)) return;
    this.values.add(place);
    const tree = this.tables.code.values[place];
    if (JSON.stringify(tree).length < 4000) constantsIn(tree, this.found);
    this.refer(tree);
  }

  node(place) {
    if (this.nodes.has(place)) return;
    this.nodes.add(place);
    const { checks = [] } = this.tables.nodes[place];
    for (const { rule } of checks) {
      const call = rule.refine?.call ?? rule.super_refine ?? rule.overwrite;
      if (call !== undefined) this.code(call);
    }
    for (const next of partsOf(this.tables.nodes[place].kind)) this.node(next);
  }
}

function partsOf(kind) {
  if (typeof kind === "string" || kind.one_of) return [];
  const { object, tuple, record, union, tagged_union: tagged } = kind;
  if (object)
    return [...object.shape.map(([, at]) => at), object.rest ?? []].flat();
  if (tuple) return [...tuple.items, tuple.rest ?? []].flat();
  if (record) return [record.key, record.value];
  if (union) return union;
  if (tagged) return tagged.options;
  if (kind.pipe) return kind.pipe;
  const [only] = Object.values(kind);
  return [Array.isArray(only) ? only[0] : only];
}

/** Makes values up from a schema table. */
export class Maker {
  constructor(tables, reach, texts, dice) {
    this.tables = tables;
    this.reach = reach;
    this.texts = texts;
    this.dice = dice;
    this.wrong = 0.05;
  }

  anything(depth = 0) {
    const { dice } = this;
    const makers = [
      () => null,
      () => dice.chance(0.5),
      () => dice.pick(NUMBERS),
      () => dice.pick(TEXTS),
      () => [],
      () => ({}),
      () => dice.pick(FILES),
      () => [this.anything(depth + 1), dice.pick(NUMBERS)],
      () => ({ length: dice.below(4), a: this.anything(depth + 1) }),
    ];
    return dice.pick(depth > 1 ? makers.slice(0, 6) : makers)();
  }

  /** A value the schema may well accept; `undefined` for a missing one. */
  make(place, depth = 0) {
    if (this.dice.chance(this.wrong)) return this.anything();
    const node = this.tables.nodes[place];
    return this.of(node.kind, node.checks ?? [], depth);
  }

  of(kind, checks, depth) {
    const { dice } = this;
    if (typeof kind === "string") return this.simple(kind, checks);
    if (kind.one_of) return dice.pick(kind.one_of);
    if (kind.object) return this.object(kind.object, depth);
    if (kind.array !== undefined) return this.array(kind.array, checks, depth);
    if (kind.tuple) return this.tuple(kind.tuple, depth);
    if (kind.record) return this.record(kind.record, depth);
    if (kind.union) return this.make(dice.pick(kind.union), depth);
    if (kind.tagged_union) {
      return this.make(dice.pick(kind.tagged_union.options), depth);
    }
    if (kind.nullable !== undefined && dice.chance(0.15)) return null;
    if (kind.lazy !== undefined && depth > 6) return this.anything();
    return this.make(partsOf(kind)[0], depth + 1);
  }

  simple(kind, checks) {
    const { dice } = this;
    switch (kind) {
      case "string":
        return this.text(checks);
      case "number":
        return this.number(checks);
      case "boolean":
        return dice.chance(0.5);
      case "null":
        return null;
      case "custom":
        return dice.chance(0.7) ? dice.pick(FILES) : this.anything();
      case "undefined":
      case "never":
        return undefined;
      default:
        return this.anything();
    }
  }

  bounds(checks) {
    return checks.flatMap(({ rule }) => {
      const value =
        rule.greater_than?.[0] ??
        rule.less_than?.[0] ??
        rule.min_length ??
        rule.max_length ??
        rule.length_equals ??
        rule.multiple_of;
      return value === undefined ? [] : [value];
    });
  }

  number(checks) {
    const { dice, reach } = this;
    const bounds = this.bounds(checks);
    if (reach.numbers.length > 0 && dice.chance(0.4)) {
      return dice.pick(reach.numbers);
    }
    if (bounds.length === 0 || dice.chance(0.15)) return dice.pick(NUMBERS);
    const low = Math.min(...bounds);
    const high = bounds.length > 1 ? Math.max(...bounds) : low + 10;
    const inside = low + dice.roll() * (high - low);
    const near = dice.pick(bounds) + dice.pick([-1, 0, 0, 1, 0.5]);
    return dice.chance(0.3)
      ? near
      : dice.chance(0.8)
        ? Math.round(inside)
        : inside;
  }

  text(checks) {
    const { dice, reach } = this;
    const patterns = checks.flatMap(({ rule }) => rule.regex ?? []);
    if (patterns.length > 0 && dice.chance(0.85)) {
      const fits = this.fitting(
        new RegExp(
          checks.find((c) => c.rule.regex).rule.regex[0],
          checks.find((c) => c.rule.regex).rule.regex[1]
        )
      );
      if (fits.length > 0) return dice.pick(fits);
    }
    if (checks.some(({ rule }) => rule.url) && dice.chance(0.85)) {
      return dice.pick(this.fitting(/^https?:\/\//));
    }
    const lengths = this.bounds(checks);
    if (lengths.length > 0 && dice.chance(0.25)) {
      const length = dice.pick(lengths) + dice.pick([-1, 0, 1]);
      return dice
        .pick(["x", "é", "😀"])
        .repeat(Math.max(0, Math.min(length, 30000)));
    }
    if (reach.texts.length > 0 && dice.chance(0.35))
      return dice.pick(reach.texts);
    if (dice.chance(0.03)) return "y".repeat(dice.pick(LONG));
    return dice.pick(
      dice.chance(0.5) && this.texts.length > 0 ? this.texts : TEXTS
    );
  }

  fitting(pattern) {
    const all = [...this.texts, ...TEXTS, ...this.reach.texts];
    return all.filter((text) => pattern.test(text));
  }

  object({ shape, rest }, depth) {
    const { dice } = this;
    const made = {};
    const often = depth > 3 ? 0.3 : dice.pick([0.2, 0.5, 0.9]);
    for (const [key, place] of shape) {
      const { absent } = this.tables.nodes[place];
      if (absent ? !dice.chance(often) : dice.chance(this.wrong)) continue;
      const value = this.make(place, depth + 1);
      if (value !== undefined) made[key] = value;
    }
    if (dice.chance(rest === undefined ? 0.08 : 0.12)) {
      const key = dice.pick([
        "extra",
        "0",
        "$x",
        ...this.reach.texts,
        "constructor",
      ]);
      made[key] =
        rest === undefined || dice.chance(0.4)
          ? this.anything()
          : this.make(rest, depth + 1);
    }
    return withoutMissing(made);
  }

  array(place, checks, depth) {
    const { dice } = this;
    const [low = 0, high = low + 3] = this.bounds(checks).sort((a, b) => a - b);
    const near = Math.max(
      0,
      dice.pick([low, low + 1, high, high + 1, low - 1])
    );
    const length = Math.min(
      near,
      depth > 4 ? 1 : 40,
      dice.chance(0.7) ? low + 3 : 40
    );
    const items = Array.from({ length }, () => this.make(place, depth + 1));
    // The same item twice, for the checks that ask for different ones.
    if (items.length > 1 && dice.chance(0.2)) items[1] = items[0];
    return items.map((item) => item ?? null);
  }

  tuple({ items, rest }, depth) {
    const made = items.map((place) => this.make(place, depth + 1) ?? null);
    if (this.dice.chance(0.2)) made.pop();
    if (this.dice.chance(0.3)) {
      made.push(rest === undefined ? 1 : (this.make(rest, depth + 1) ?? null));
    }
    return made;
  }

  record({ key, value, keys }, depth) {
    const made = {};
    const names =
      keys ??
      Array.from({ length: this.dice.below(4) }, () =>
        this.make(key, depth + 1)
      );
    for (const name of names) {
      if (this.dice.chance(0.1)) continue;
      const item = this.make(value, depth + 1);
      if (item !== undefined) made[String(name)] = item;
    }
    return withoutMissing(made);
  }
}

/** Without own `__proto__` keys, which no JSON of ours carries. */
function withoutMissing(object) {
  return Object.fromEntries(
    Object.entries(object).filter(
      ([key, value]) => value !== undefined && key !== "__proto__"
    )
  );
}

// ---------------------------------------------------------------------------
// Changing a real request
// ---------------------------------------------------------------------------

/** Every place in a value: a container and a key in it. */
function* places(value) {
  if (value === null || typeof value !== "object" || value.$blob) return;
  for (const key of Object.keys(value)) {
    yield [value, key];
    yield* places(value[key]);
  }
}

function near(value, maker) {
  const { dice, reach } = maker;
  if (typeof value === "number" && dice.chance(0.8)) {
    const known = reach.numbers.length > 0 ? dice.pick(reach.numbers) : 1;
    return dice.pick([
      value + 1,
      value - 1,
      -value,
      value + 0.5,
      value * 2,
      known,
    ]);
  }
  if (typeof value === "string" && dice.chance(0.8)) {
    const known = reach.texts.length > 0 ? dice.pick(reach.texts) : "a";
    const other = maker.texts.length > 0 ? dice.pick(maker.texts) : "b";
    return dice.pick([
      known,
      known,
      other,
      "",
      `${value} `,
      value.toUpperCase(),
    ]);
  }
  if (typeof value === "boolean" && dice.chance(0.8)) return !value;
  return maker.anything();
}

function change(root, maker) {
  const { dice } = maker;
  const all = [...places(root)];
  if (all.length === 0) return maker.anything();
  const [container, key] = dice.pick(all);
  if (Array.isArray(container)) {
    if (dice.chance(0.3))
      container.push(...container.slice(0, 1 + dice.below(4)));
    else if (dice.chance(0.4)) container.splice(Number(key), 1);
    else container[key] = near(container[key], maker);
  } else if (dice.chance(0.35)) {
    delete container[key];
  } else if (dice.chance(0.1)) {
    container[dice.pick(["extra", "zz", ...Object.keys(root)])] =
      maker.anything();
  } else {
    container[key] = near(container[key], maker);
  }
  return root;
}

// ---------------------------------------------------------------------------
// Judging
// ---------------------------------------------------------------------------

export function judge(schema, input) {
  const isMissing = isPlain(input) && input.$undefined === true;
  try {
    const result = schema.safeParse(isMissing ? undefined : revive(input));
    if (!result.success) return { issues: result.error.issues };
    const data = written(result.data);
    return data === undefined ? {} : { data };
  } catch (error) {
    return { thrown: String(error?.message ?? error) };
  }
}

/** The start of a JPEG, for what a trace only names: a file of the tests. */
const SOME_BYTES = { base64: "/9j/4A==" };

const withoutFixtures = (key, value) =>
  key === "$bytes" && value.base64 === undefined ? SOME_BYTES : value;

/** The bodies the test suite sent, by endpoint. */
export function realBodies(provider) {
  const file = path.join(SPEC, `traces/${provider}.jsonl.gz`);
  const bodies = new Map();
  if (!fs.existsSync(file)) return bodies;
  const lines = zlib.gunzipSync(fs.readFileSync(file)).toString("utf8");
  for (const line of lines.split("\n").filter(Boolean)) {
    const { endpoint, input } = JSON.parse(line);
    if (!endpoint || input?.body === undefined) continue;
    const key = `${endpoint.method} ${endpoint.dotPath}`;
    const text = JSON.stringify(input.body, withoutFixtures);
    if (text.length > 20000) continue;
    if (!bodies.has(key)) bodies.set(key, new Set());
    bodies.get(key).add(text);
  }
  return bodies;
}

/** Every text of moderate length in the bodies a provider was sent. */
export function textsOf(real) {
  const found = new Set();
  for (const bodies of real.values()) {
    for (const text of bodies) textsIn(JSON.parse(text), found);
  }
  return [...found];
}

function textsIn(value, found) {
  if (typeof value === "string" && value.length < 300) found.add(value);
  if (value !== null && typeof value === "object") {
    Object.values(value).forEach((item) => textsIn(item, found));
  }
}

/**
 * No request, `null`, `{}`, then up to `each` bodies the suite sent and as
 * many changed or made up. {"$undefined": true} stands for no request.
 */
export function* inputsFor(real, maker, root, each) {
  yield { $undefined: true };
  yield null;
  yield {};
  const bodies = [...real];
  yield* bodies.slice(0, each).map((text) => JSON.parse(text));
  for (let count = 0; count < each; count += 1) {
    const { dice } = maker;
    maker.wrong = dice.pick([0, 0.01, 0.05]);
    const isChanged = bodies.length > 0 && dice.chance(0.6);
    let input = isChanged
      ? JSON.parse(dice.pick(bodies))
      : (maker.make(root) ?? { $undefined: true });
    const changes = isChanged ? 1 + dice.below(3) : dice.below(2);
    for (let at = 0; at < changes; at += 1) {
      if (!input?.$undefined) input = change(input, maker);
    }
    yield input;
  }
}
