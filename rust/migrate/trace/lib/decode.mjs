// Turns the description of a value back into something the CLI's real
// `bindArguments` can be handed, so a recovered input can be checked.
//
// Only what the check needs is rebuilt. A file or a byte buffer becomes an
// empty stand-in of the right class: `bindArguments` asks what a value is
// (`instanceof Blob`), never what it holds, and the check compares stand-ins
// by identity. One description always decodes to the same object, so "the
// same argument" survives the round trip.

/** The markers a description may use in place of a value. */
const KNOWN_TAGS = new Set([
  "$undefined",
  "$number",
  "$bigint",
  "$fn",
  "$symbol",
  "$bytes",
  "$blob",
  "$response",
  "$stream",
  "$error",
  "$date",
  "$cycle",
  "$deep",
  "$asyncIterable",
  "$unread",
  "$signal",
  "$url",
  "$urlSearchParams",
  "$headers",
  "$formData",
  "$request",
  "$map",
  "$set",
  "$regexp",
  "$promise",
  "$getter",
]);

/** The markers the runner adds when it builds the trace lines. */
const TRACE_ONLY_TAGS = new Set(["$text", "$otp", "$responder"]);

/** Whether `key` is one of the markers a trace line can hold. */
export function isMarkerKey(key) {
  return KNOWN_TAGS.has(key) || TRACE_ONLY_TAGS.has(key);
}

/** The markers that stand for a value an input can carry. */
const INPUT_TAGS = new Set(["$undefined", "$bytes", "$blob"]);

/**
 * The marker of a description, or undefined for plain JSON. An object counts
 * only when every key is a marker, so a request that really has a `$ref`
 * key stays an object.
 */
export function tagOf(node) {
  if (node === null || typeof node !== "object" || Array.isArray(node)) {
    return undefined;
  }
  const keys = Object.keys(node);
  if (keys.length === 0) return undefined;
  return keys.every((key) => KNOWN_TAGS.has(key)) ? keys[0] : undefined;
}

/** Whether the description is `{ $undefined: true }`. */
export function isUndefinedNode(node) {
  return tagOf(node) === "$undefined";
}

/** A value that cannot be rebuilt: a function, a signal, a stream. */
class Unbuildable {
  constructor(tag) {
    this.tag = tag;
  }
}

function standIn(tag) {
  if (tag === "$undefined") return undefined;
  if (tag === "$blob") return new Blob([]);
  if (tag === "$bytes") return Buffer.alloc(0);
  return new Unbuildable(tag);
}

/**
 * Where the first marker an input cannot carry sits, as `{ tag, path }`, or
 * undefined when the description is JSON, files, bytes and `undefined` only.
 */
export function firstUnbuildable(node, path = "") {
  const tag = tagOf(node);
  if (tag !== undefined) {
    return INPUT_TAGS.has(tag) ? undefined : { tag, path };
  }
  if (node === null || typeof node !== "object") return undefined;
  for (const [key, child] of Object.entries(node)) {
    const here = Array.isArray(node) ? `${path}[${key}]` : `${path}.${key}`;
    const found = firstUnbuildable(child, here);
    if (found) return found;
  }
  return undefined;
}

/** A decoder that gives one object per description, however often asked. */
export function createDecoder() {
  const built = new Map();

  function build(node) {
    const tag = tagOf(node);
    if (tag !== undefined) return standIn(tag);
    if (Array.isArray(node)) return node.map(decode);
    const out = {};
    for (const [key, child] of Object.entries(node)) out[key] = decode(child);
    return out;
  }

  function decode(node) {
    if (node === null || typeof node !== "object") return node;
    if (!built.has(node)) built.set(node, build(node));
    return built.get(node);
  }

  return decode;
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Deep equality for decoded values: JSON by content and key order, anything
 * else (a file, bytes) by identity.
 */
export function sameValue(a, b) {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => sameValue(item, b[index]));
  }
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  const keys = Object.keys(a);
  const others = Object.keys(b);
  if (keys.length !== others.length) return false;
  return keys.every(
    (key, index) => key === others[index] && sameValue(a[key], b[key])
  );
}
