// Answers made of the fields a package asks for: each field with every kind
// of value, by itself and among the others, and mixtures of them.

/** The words of the status line, which some packages repeat. */
const REASON = "Zz Reason";

/** Names an array or a text has: a package that asks for one wants no field. */
const OWN_NAMES = new Set([
  ...Object.getOwnPropertyNames(Array.prototype),
  ...Object.getOwnPropertyNames(String.prototype),
  ...Object.getOwnPropertyNames(Object.prototype),
]);

/** Statuses an error answer comes with. */
const FAILURES = [
  400, 401, 402, 403, 404, 408, 409, 413, 422, 429, 451, 500, 502, 503, 504,
  529,
];

const isIndex = (key) => /^\d+$/.test(key);

/** The paths of fields among what was asked for. */
export function fieldPaths(asked) {
  return asked
    .map(({ path }) => path)
    .filter((path) => !path.some((key) => key === "*" || OWN_NAMES.has(key)));
}

/** The paths as a tree: `error.message` is `{ error: { message: {} } }`. */
function treeOf(paths) {
  const tree = {};
  for (const path of paths) {
    path.reduce((node, key) => (node[key] ??= {}), tree);
  }
  return tree;
}

/** Every path of the tree, a field before what is in it. */
function placesIn(node, path = []) {
  return Object.keys(node).flatMap((key) => {
    const place = [...path, key];
    return [place, ...placesIn(node[key], place)];
  });
}

const textAt = (path) => `zz(${path.join(".")})`;

/** `keys` and what `value` gives each, as the list or object they name. */
function composed(keys, value) {
  if (keys.every(isIndex)) return keys.map(value);
  return Object.fromEntries(
    keys.map((key) => [key, value(key)]).filter(([, item]) => item !== ABSENT)
  );
}

const ABSENT = Symbol("absent");

/** `node` with a text in every field. */
function filled(node, path = []) {
  const keys = Object.keys(node);
  if (keys.length === 0) return path.length === 0 ? {} : textAt(path);
  return composed(keys, (key) => filled(node[key], [...path, key]));
}

/** A value of each kind for the field at `path`, `at` its number. */
function kindsAt(path, at) {
  const text = textAt(path);
  return {
    text,
    blank: "",
    space: "  ",
    padded: ` ${text} `,
    long: `${text} ${"zz long ".repeat(150)}`,
    digits: "0",
    number: 4001 + at,
    zero: 0,
    fraction: -1.5,
    status: 404,
    yes: true,
    no: false,
    null: null,
    nothing: {},
    object: { zz_a: 1 },
    none: [],
    list: [`${text}[0]`, 2, null],
    lists: [{ zz_a: text }, { zz_b: [text] }],
    absent: ABSENT,
  };
}

/** `body` with `value` at `path`, or without the field. */
function withValue(body, path, value) {
  const copy = structuredClone(body);
  const key = path.at(-1);
  const parent = path.slice(0, -1).reduce((node, step) => node?.[step], copy);
  if (parent === null || typeof parent !== "object") return copy;
  if (value !== ABSENT) parent[key] = value;
  else if (Array.isArray(parent)) parent.splice(Number(key), 1);
  else delete parent[key];
  return copy;
}

/** A body with nothing but the field at `path`. */
function alone(path, value) {
  return path.reduceRight((inner, key) => {
    if (inner === ABSENT) return isIndex(key) ? [] : {};
    return isIndex(key) ? [inner] : { [key]: inner };
  }, value);
}

/** Numbers from 0 to 1 that are the same on every run: `mulberry32`. */
function dice(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (roll, items) => items[Math.floor(roll() * items.length)];

/** `node` with something in some of its fields. */
function mixed(roll, node, places, path = []) {
  const keys = Object.keys(node);
  const fate = roll();
  const isWhole = path.length === 0 || (keys.length > 0 && fate < 0.55);
  if (isWhole) {
    return composed(keys, (key) =>
      mixed(roll, node[key], places, [...path, key])
    );
  }
  if (keys.length === 0 && fate < 0.4) return textAt(path);
  if (fate > 0.8) return ABSENT;
  const at = places.findIndex((place) => place.join(".") === path.join("."));
  return pick(roll, Object.values(kindsAt(path, at)));
}

/** What may be left where a list has a hole. */
const written = (body) =>
  JSON.stringify(body, (_, value) => (value === ABSENT ? null : value));

/** The bodies one field at a time, by name. */
function plainBodies(tree, places) {
  const all = filled(tree);
  const bodies = [["all", all]];
  for (const [at, path] of places.entries()) {
    const name = path.join(".");
    for (const [kind, value] of Object.entries(kindsAt(path, at))) {
      bodies.push([`${name}=${kind}`, withValue(all, path, value)]);
      bodies.push([`only ${name}=${kind}`, alone(path, value)]);
    }
  }
  // In the order the package asks: without the first, the first two, …
  let rest = all;
  for (const [at, path] of places.entries()) {
    rest = withValue(rest, path, ABSENT);
    bodies.push([`from ${at + 1}`, rest]);
  }
  return bodies;
}

const typed = (type) => (type === undefined ? {} : { "content-type": type });

/** An answer with the text `text`. */
function answer(status, text, type = "application/json") {
  const line = status < 400 ? {} : { statusText: REASON };
  return { status, ...line, headers: typed(type), text };
}

/** How many mixtures the fields of an answer are tried in. */
const mixtures = (places) => 40 + 15 * places.length;

/** The bodies of `paths`, each once: `[name, text]`. */
function bodiesOf(paths) {
  const tree = treeOf(paths);
  const places = placesIn(tree);
  const roll = dice(places.length * 7919);
  const mixes = Array.from({ length: mixtures(places) }, (_, index) => [
    `mix ${index}`,
    mixed(roll, tree, places),
  ]);
  const seen = new Set();
  return [...plainBodies(tree, places), ...mixes]
    .map(([name, body]) => [name, written(body)])
    .filter(([, text]) => !seen.has(text) && seen.add(text));
}

/**
 * Error answers with the fields at `paths`: `[name, answer]`. Every status
 * comes with a whole body, and the mixtures with one or the other.
 */
export function failuresWith(paths) {
  const bodies = bodiesOf(paths);
  const [[, all]] = bodies;
  const roll = dice(4001);
  return [
    ...bodies.map(([name, text]) => {
      const status = name.startsWith("mix") ? pick(roll, FAILURES) : 400;
      return [name, answer(status, text)];
    }),
    ...FAILURES.map((status) => [`status ${status}`, answer(status, all)]),
    ["as text", answer(400, all, "text/plain")],
    ["untyped", { status: 400, headers: {}, base64: base64Of(all) }],
    ["problem", answer(400, all, "application/problem+json; charset=utf-8")],
  ];
}

const base64Of = (text) => Buffer.from(text).toString("base64");

/** Good answers with the fields at `paths`. */
export function resultsWith(paths) {
  return bodiesOf(paths).map(([name, text]) => [name, answer(200, text)]);
}

/** Streams whose second event of three has the fields at `paths`. */
export function streamsWith(paths) {
  return bodiesOf(paths).map(([name, text]) => {
    const events = ['{"n":1}', text, '{"n":2}'];
    const lines = events.map((data) => `data: ${data}\n\n`).join("");
    return [name, answer(200, lines, "text/event-stream")];
  });
}
