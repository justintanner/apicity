// What every generator of vectors shares.
//
// A vector is one line of JSON: {"id", "fn", "in", "out"} or, when the
// TypeScript threw, {"id", "fn", "in", "throws"}. The tests that replay them
// compare exactly.
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

// Numbers JSON cannot carry are written as {"$number": "NaN"}; an absent
// result as {"$undefined": true}. A property whose value is undefined is left
// out, as JSON.stringify leaves it out; an undefined array item is null.
const special = { count: 0 };

function tagged(name) {
  special.count += 1;
  return { $number: name };
}

function encodeNumber(value) {
  if (Number.isNaN(value)) return tagged("NaN");
  if (value === Infinity) return tagged("Infinity");
  if (value === -Infinity) return tagged("-Infinity");
  if (Object.is(value, -0)) return tagged("-0");
  return value;
}

function encodeObject(value) {
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    if (item === undefined) continue;
    out[key] = encode(item);
  }
  return out;
}

/** A value as the vector files write it. */
export function encode(value) {
  if (value === undefined) return { $undefined: true };
  if (value === null) return null;
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return encodeNumber(value);
  if (Array.isArray(value)) {
    return value.map((item) => (item === undefined ? null : encode(item)));
  }
  if (value instanceof Error) return { $error: value.message };
  if (typeof value !== "object") {
    throw new Error(`cannot encode a ${typeof value}`);
  }
  return encodeObject(value);
}

function thrown(error) {
  return { throws: error instanceof Error ? error.message : String(error) };
}

const line = (id, fn, input, outcome) =>
  JSON.stringify({ id, fn, in: encode(input), ...outcome });

/**
 * One vector: what was called, with what, and what came back. `run` is
 * called here so a throw is recorded as the outcome and not lost. A result
 * no vector can carry (a function) is an error of the generator, so it is
 * not caught.
 */
export function vector(id, fn, input, run) {
  let result;
  try {
    result = run();
  } catch (error) {
    return line(id, fn, input, thrown(error));
  }
  return line(id, fn, input, { out: encode(result) });
}

/** The same for a call that returns a promise. */
export async function vectorAsync(id, fn, input, run) {
  let result;
  try {
    result = await run();
  } catch (error) {
    return line(id, fn, input, thrown(error));
  }
  return line(id, fn, input, { out: encode(result) });
}

function assertUniqueIds(name, lines) {
  const ids = new Set();
  for (const text of lines) {
    const { id } = JSON.parse(text);
    if (ids.has(id)) throw new Error(`${name}: duplicate vector id ${id}`);
    ids.add(id);
  }
}

/**
 * Write one vector file of `dir`, `<name>.jsonl.gz`. The gzip header carries
 * no time and its operating-system byte is fixed, so the bytes depend on the
 * lines alone: running again on unchanged sources leaves the file untouched.
 */
export function writeVectorFile(dir, name, lines) {
  assertUniqueIds(name, lines);
  fs.mkdirSync(dir, { recursive: true });
  const packed = gzipSync(`${lines.join("\n")}\n`, { level: 9 });
  packed[9] = 3;
  const file = path.join(dir, `${name}.jsonl.gz`);
  const previous = fs.existsSync(file) ? fs.readFileSync(file) : null;
  if (!previous || !previous.equals(packed)) fs.writeFileSync(file, packed);
  console.error(
    `${name}: ${lines.length} vectors, ${packed.length} bytes gzipped` +
      (special.count > 0 ? ` (${special.count} tagged numbers so far)` : "")
  );
  return { name, vectors: lines.length, bytes: packed.length };
}

/**
 * A repeatable random source (mulberry32), for generators that sample: the
 * same seed gives the same vectors on every run and every machine.
 */
export function randomSource(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
