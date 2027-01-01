// A JSON-safe copy of a value, taken at once.
//
// `describeValue` in rust/migrate/lib/capture.mjs defines the encoding the
// Rust side already reads (`$undefined`, `$bytes`, `$blob`, `$asyncIterable`
// and the rest). It is async and reads streams to their end, which a tracer
// cannot do: an argument has to be copied before the endpoint runs and may
// change it, a result before the test goes on, and nothing the test still
// needs may be consumed. So this module writes the same encoding in one
// synchronous pass. The only late part is a Blob's bytes, which cannot
// change: its read is queued on `pending` and fills the node in afterwards.
//
// Differences from `describeValue`, all additions:
//   - an AbortSignal is `{ $signal: { aborted } }`, not `{}`;
//   - URL, URLSearchParams, Headers, FormData, Map, Set, RegExp, Promise and
//     Request have their own tags instead of an empty object;
//   - a stream or async iterable inside a value is marked, never read;
//   - an accessor property is `{ $getter: true }`, never called;
//   - `$cycle` marks a real cycle only, not a value met twice;
//   - bytes larger than the inline limit keep their bytes when `inline` is
//     set: as `path`, when a file under tests/fixtures has the same sha256,
//     else as `base64`.
import { describeError, sha256Hex } from "../../lib/capture.mjs";
import { readWorkJson } from "./sink.mjs";

/** The inline limit of `describeBytes` in capture.mjs. */
const INLINE_BYTES_LIMIT = 4096;

/** Deeper than any JSON an endpoint takes or returns. */
const MAX_DEPTH = 64;

/** Constructor names of objects no rule below knows, with their counts. */
export const unknownClasses = new Map();

let fixtureIndex;

/** The file under tests/fixtures with these bytes, if there is one. */
function fixturePath(sha256) {
  fixtureIndex ??= readWorkJson("fixtures.json");
  return fixtureIndex[sha256];
}

/** Add the bytes to a node that already says their size and sha256. */
function attachBytes(node, buffer, options) {
  if (buffer.length <= INLINE_BYTES_LIMIT) {
    node.base64 = buffer.toString("base64");
    return;
  }
  if (!options.inline) return;
  const fixture = fixturePath(node.sha256);
  if (fixture) node.path = fixture;
  else node.base64 = buffer.toString("base64");
}

function bytesNode(buffer, extra, options) {
  const node = { ...extra, size: buffer.length, sha256: sha256Hex(buffer) };
  attachBytes(node, buffer, options);
  return node;
}

/** A Blob's size and type now, its sha256 and bytes when the read is done. */
function blobNode(blob, options) {
  const node = { type: blob.type };
  if (typeof blob.name === "string") node.filename = blob.name;
  node.size = blob.size;
  node.sha256 = null;
  const read = blob.arrayBuffer().then(
    (bytes) => {
      const buffer = Buffer.from(bytes);
      node.sha256 = sha256Hex(buffer);
      attachBytes(node, buffer, options);
    },
    (error) => {
      node.error = String(error?.message ?? error);
    }
  );
  options.pending.push(read);
  return node;
}

function viewBytes(view) {
  return Buffer.from(view.buffer, view.byteOffset, view.byteLength);
}

function isInstance(value, name) {
  const type = globalThis[name];
  return typeof type === "function" && value instanceof type;
}

/** An AbortSignal, remembered so the call can say if it aborted later. */
function signalNode(signal, options) {
  const node = { $signal: { aborted: signal.aborted } };
  options.signals?.push({ signal, node });
  return node;
}

function formDataNode(form, options, depth, ancestors) {
  const parts = [];
  for (const [name, part] of form.entries()) {
    parts.push([name, encode(part, options, depth + 1, ancestors)]);
  }
  return { $formData: parts };
}

function mapNode(map, options, depth, ancestors) {
  const entries = [];
  for (const [key, item] of map.entries()) {
    entries.push([
      encode(key, options, depth + 1, ancestors),
      encode(item, options, depth + 1, ancestors),
    ]);
  }
  return { $map: entries };
}

/**
 * The values with a rule of their own. Returns undefined for a plain object
 * or array, which `encode` walks.
 */
function encodeSpecial(value, options, depth, ancestors) {
  if (value instanceof ArrayBuffer) {
    return {
      $bytes: bytesNode(Buffer.from(value), { as: "ArrayBuffer" }, options),
    };
  }
  if (ArrayBuffer.isView(value)) {
    const as = value.constructor?.name ?? "Uint8Array";
    return { $bytes: bytesNode(viewBytes(value), { as }, options) };
  }
  if (isInstance(value, "Blob")) return { $blob: blobNode(value, options) };
  if (isInstance(value, "Response")) {
    return { $response: { status: value.status } };
  }
  if (isInstance(value, "ReadableStream")) return { $stream: { unread: true } };
  if (value instanceof Error) return { $error: describeError(value) };
  if (value instanceof Date) {
    const time = value.getTime();
    return { $date: Number.isNaN(time) ? null : value.toISOString() };
  }
  if (isInstance(value, "AbortSignal")) return signalNode(value, options);
  if (isInstance(value, "URL")) return { $url: value.href };
  if (isInstance(value, "URLSearchParams")) {
    return { $urlSearchParams: value.toString() };
  }
  if (isInstance(value, "Headers")) return { $headers: [...value.entries()] };
  if (isInstance(value, "FormData")) {
    return formDataNode(value, options, depth, ancestors);
  }
  if (isInstance(value, "Request")) {
    return { $request: { method: value.method, url: value.url } };
  }
  if (value instanceof Map) return mapNode(value, options, depth, ancestors);
  if (value instanceof Set) {
    const items = [...value].map((item) =>
      encode(item, options, depth + 1, ancestors)
    );
    return { $set: items };
  }
  if (value instanceof RegExp) return { $regexp: String(value) };
  if (value instanceof Promise) return { $promise: true };
  if (typeof value[Symbol.asyncIterator] === "function") {
    return { $asyncIterable: [], $unread: true };
  }
  return undefined;
}

function isPlainObject(value) {
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function countUnknownClass(value) {
  const name = value.constructor?.name ?? "(no constructor)";
  unknownClasses.set(name, (unknownClasses.get(name) ?? 0) + 1);
}

/** Own enumerable properties, read without calling a getter. */
function encodeProperties(value, options, depth, ancestors) {
  const out = {};
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor && !("value" in descriptor)) {
      out[key] = { $getter: true };
      continue;
    }
    out[key] = encode(value[key], options, depth + 1, ancestors);
  }
  return out;
}

function encodeArray(value, options, depth, ancestors) {
  const out = [];
  for (let index = 0; index < value.length; index++) {
    out.push(encode(value[index], options, depth + 1, ancestors));
  }
  return out;
}

function encodeObject(value, options, depth, ancestors) {
  if (ancestors.has(value)) return { $cycle: true };
  if (depth > MAX_DEPTH) return { $deep: true };
  const special = encodeSpecial(value, options, depth, ancestors);
  if (special !== undefined) return special;
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return encodeArray(value, options, depth, ancestors);
    }
    if (!isPlainObject(value)) countUnknownClass(value);
    return encodeProperties(value, options, depth, ancestors);
  } finally {
    ancestors.delete(value);
  }
}

function encode(value, options, depth, ancestors) {
  if (value === undefined) return { $undefined: true };
  if (value === null) return null;
  const type = typeof value;
  if (type === "string" || type === "boolean") return value;
  if (type === "number") {
    return Number.isFinite(value) ? value : { $number: String(value) };
  }
  if (type === "bigint") return { $bigint: value.toString() };
  if (type === "function") return { $fn: true };
  if (type === "symbol") return { $symbol: String(value) };
  return encodeObject(value, options, depth, ancestors);
}

/**
 * Copy `value` now. `options.pending` collects the promises of Blob reads
 * still to finish, `options.signals` every AbortSignal met, and
 * `options.inline` says whether large bytes must stay recoverable.
 */
export function snapshot(value, options) {
  return encode(value, options, 0, new Set());
}

/** What an endpoint threw, as capture.mjs describes it. */
export function snapshotError(error) {
  return describeError(error);
}
