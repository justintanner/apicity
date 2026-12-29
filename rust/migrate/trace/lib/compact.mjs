// Keeps megabytes of base64 out of the trace. Two kinds of bytes are named
// instead of written out, in `args` and `input` only.
//
// A file under tests/fixtures. A test that sends an image inside a JSON
// body builds a data URL from one; written out, 86 such strings alone are
// 33 MB. A string that is exactly the base64 of a fixture file, with or
// without a `data:` prefix, is written as a marker naming the file:
//
//   { "$text": { "size", "sha256", "prefix", "path", "encoding": "base64" } }
//
// The text is `prefix` followed by the padded standard base64 of the bytes
// of the file at `path` (relative to the repository). `size` and `sha256`
// are of the text itself, as UTF-8.
//
// Zero bytes. In replay a retired input (tests/retired-input-helpers.ts) is
// a stand-in file of the right size filled with zeros, and written out
// those were 85% of the trace. A string that is the base64 of zero bytes
// is written with `zeros`, the number of bytes, in place of `path`:
//
//   { "$text": { "size", "sha256", "prefix", "zeros", "encoding": "base64" } }
//
// and a `$blob` or `$bytes` of more than 4096 zero bytes carries
// `"zeros": true` in place of its `base64`: every one of its `size` bytes
// is zero.
//
// Nothing else is shortened: any other string or bytes stay as they are.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { REPO } from "./paths.mjs";

/** Shorter strings are never the base64 of an indexed fixture. */
const MIN_LENGTH = 4096;

const DATA_URL_PREFIX = /^data:[^,]{0,200};base64,/;
const BASE64_TAIL = /^[A-Za-z0-9+/]+={0,2}$/;

/** The base64 of zero bytes is the letter A, padded. */
const ZERO_BASE64 = /^A+={0,2}$/;

function sha256Hex(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** The marker for `text`, or undefined when it is not a fixture's base64. */
function fixtureMarker(text, fixtures) {
  const prefix = DATA_URL_PREFIX.exec(text)?.[0] ?? "";
  const encoded = text.slice(prefix.length);
  if (!BASE64_TAIL.test(encoded.slice(-64))) return undefined;
  const bytes = Buffer.from(encoded, "base64");
  const file = fixtures[sha256Hex(bytes)];
  if (file === undefined) return undefined;
  // Proof that the marker gives back the very same text.
  const onDisk = fs.readFileSync(path.join(REPO, file));
  if (prefix + onDisk.toString("base64") !== text) return undefined;
  return {
    $text: {
      size: Buffer.byteLength(text),
      sha256: sha256Hex(text),
      prefix,
      path: file,
      encoding: "base64",
    },
  };
}

/**
 * How many zero bytes `encoded` is the standard base64 of, or undefined
 * when it is anything else.
 */
function zeroByteCount(encoded) {
  if (!ZERO_BASE64.test(encoded)) return undefined;
  const count = Buffer.from(encoded, "base64").length;
  // Proof that this many zero bytes give back the very same text.
  return Buffer.alloc(count).toString("base64") === encoded ? count : undefined;
}

/** The marker for `text`, or undefined when it is not zeros in base64. */
function zerosMarker(text) {
  const prefix = DATA_URL_PREFIX.exec(text)?.[0] ?? "";
  const zeros = zeroByteCount(text.slice(prefix.length));
  if (zeros === undefined) return undefined;
  return {
    $text: {
      size: Buffer.byteLength(text),
      sha256: sha256Hex(text),
      prefix,
      zeros,
      encoding: "base64",
    },
  };
}

/** The marker of a long string, or undefined when it has to stay. */
function textMarker(text, fixtures) {
  return zerosMarker(text) ?? fixtureMarker(text, fixtures);
}

/** Whether `described` is a `$blob` or `$bytes` of many zero bytes. */
function isZeroBytes(described) {
  return (
    typeof described.base64 === "string" &&
    described.size > MIN_LENGTH &&
    zeroByteCount(described.base64) === described.size
  );
}

/** The description with `"zeros": true` in place of its `base64`. */
function withoutZeros(described) {
  const out = {};
  for (const [key, item] of Object.entries(described)) {
    if (key !== "base64") out[key] = item;
  }
  out.zeros = true;
  return out;
}

/** The `$blob` or `$bytes` key of a node that describes bytes. */
function bytesKey(node) {
  const keys = Object.keys(node);
  if (keys.length !== 1) return undefined;
  const [key] = keys;
  const isBytes = key === "$blob" || key === "$bytes";
  return isBytes && typeof node[key] === "object" ? key : undefined;
}

/**
 * `compact(value)` returns the value with every fixture-backed or
 * zero-filled string replaced by its marker, and the base64 of zero-filled
 * bytes left out. `fixtures` is the index of lib/fixtures.mjs.
 */
export function createCompactor(fixtures) {
  const known = new Map();

  function compactText(text) {
    if (text.length <= MIN_LENGTH) return text;
    if (!known.has(text)) known.set(text, textMarker(text, fixtures));
    return known.get(text) ?? text;
  }

  function compactBytes(node, key) {
    const described = node[key];
    if (described === null || !isZeroBytes(described)) return node;
    return { [key]: withoutZeros(described) };
  }

  function compact(value) {
    if (typeof value === "string") return compactText(value);
    if (value === null || typeof value !== "object") return value;
    if (Array.isArray(value)) return value.map(compact);
    const key = bytesKey(value);
    if (key !== undefined) return compactBytes(value, key);
    const out = {};
    for (const [name, item] of Object.entries(value)) out[name] = compact(item);
    return out;
  }

  return compact;
}
