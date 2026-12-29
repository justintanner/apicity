// Which fields of an answer a package asks for.
//
// A probe only shows what a package makes of the fields the probe sends. A
// name nobody thought of, like Dropbox's `error_summary`, stays unknown. So
// the JSON of an answer is parsed into objects that note every name they are
// asked for, whether or not they have it.
//
// What cannot be seen is a comparison: a field that is only asked for when
// another one holds a certain word (`status === "failed"`) is not found.

/** The field that tells the JSON of an answer from any other JSON. */
export const MARK = "zz_watched";

/** What the language itself asks an object for: `await` and `stringify`. */
const NOT_THE_PACKAGE = new Set(["then", "toJSON"]);

/** How many items of a stream are read at most. */
const MOST_ITEMS = 64;

/**
 * `value`, noting through `note(target, path, key, how)` what its objects are
 * asked for. The same object is always the same watched object.
 */
function watched(value, path, note, known) {
  if (value === null || typeof value !== "object") return value;
  if (known.has(value)) return known.get(value);
  const inner = (key, item) => watched(item, [...path, key], note, known);
  const proxy = new Proxy(value, {
    get(target, key) {
      note(target, path, key, "get");
      const item = Reflect.get(target, key);
      return typeof key === "string" ? inner(key, item) : item;
    },
    has(target, key) {
      note(target, path, key, "in");
      return Reflect.has(target, key);
    },
    getOwnPropertyDescriptor(target, key) {
      note(target, path, key, "own");
      return Reflect.getOwnPropertyDescriptor(target, key);
    },
    ownKeys(target) {
      note(target, path, "*", "keys");
      return Reflect.ownKeys(target);
    },
  });
  known.set(value, proxy);
  return proxy;
}

/** While `work` runs, JSON with the mark in it is parsed as watched objects. */
async function whileWatching(note, work) {
  const { parse } = JSON;
  const { json } = Response.prototype;
  const known = new WeakMap();
  JSON.parse = (text, reviver) => {
    const value = parse(text, reviver);
    const isAnswer = typeof text === "string" && text.includes(MARK);
    return isAnswer ? watched(value, [], note, known) : value;
  };
  Response.prototype.json = async function readJson() {
    return JSON.parse(await this.text());
  };
  try {
    return await work();
  } finally {
    JSON.parse = parse;
    Response.prototype.json = json;
  }
}

/** Read a result that is a stream, which asks for fields as it is read. */
async function readThrough(result) {
  const items = result?.[Symbol.asyncIterator]?.();
  for (let count = 0; items !== undefined && count < MOST_ITEMS; count += 1) {
    if ((await items.next()).done) return;
  }
}

/**
 * Make the call `run()`, whose answers carry `MARK`, and list the `fields` it
 * asks them for, in the order it does: `path` from the top of the answer,
 * `how` (`get`, `in`, `own` for `hasOwn`, or `keys` for a list of all of
 * them, whose path ends in `*`), and `isThere`. `error` is what the call
 * raised, if it did. One call at a time: `JSON` is shared.
 */
export async function lookups(run) {
  const found = new Map();
  const note = (target, path, key, how) => {
    if (typeof key !== "string" || NOT_THE_PACKAGE.has(key)) return;
    const at = [...path, key];
    const id = JSON.stringify([at, how]);
    if (key === MARK || found.has(id)) return;
    found.set(id, { path: at, how, isThere: how === "keys" || key in target });
  };
  const error = await whileWatching(note, async () => {
    try {
      await readThrough(await run());
    } catch (raised) {
      return raised;
    }
  });
  return { fields: [...found.values()], error };
}

/** A value of each kind for a field, to be asked for what is in it. */
const KINDS = [{}, [{}], "zz text", 5, false];

function withField(body, path, value) {
  const copy = structuredClone(body);
  const parent = path.slice(0, -1).reduce((node, key) => node[key], copy);
  parent[path.at(-1)] = value;
  return copy;
}

/**
 * Every field a call asks for, nested ones too: a field that is asked for and
 * missing is put in, once with each kind of value, and the call is made again.
 * `callWith(body)` makes the call with `body` for the JSON of its answer.
 * Each field comes with the first `body` in which it was missed. `depth` is
 * the longest path to go into, `most` the number of calls to stop at. Errors
 * are expected here: try the call with `lookups` first.
 */
export async function everyLookup(callWith, { depth = 3, most = 600 } = {}) {
  const missed = new Map();
  const bodies = [{ [MARK]: 1 }];
  for (let made = 0; made < Math.min(bodies.length, most); made += 1) {
    const body = bodies[made];
    const { fields } = await lookups(() => callWith(structuredClone(body)));
    for (const { path, how, isThere } of fields) {
      const id = JSON.stringify(path);
      if (isThere || missed.has(id)) continue;
      missed.set(id, { path, how, body });
      if (path.length > depth) continue;
      bodies.push(...KINDS.map((value) => withField(body, path, value)));
    }
  }
  return [...missed.values()];
}
