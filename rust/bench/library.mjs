// Time the two libraries beside the clients, in process, for the two
// JavaScript runtimes:
//
//   ts    `@apicity/cost` and `@apicity/har` (`packages/provider/*/dist`)
//   wasm  their generated twins over the Rust crates compiled to
//         WebAssembly (`rust/bindings/js/{cost,har}`)
//
//   node rust/bench/library.mjs <ts|wasm> [--rounds <n>] [--json]
//
// The cases are those of `apicity-test bench-library`: the inputs of the
// golden vectors that came back with an answer.

// First: it empties the environment some packages look into.
import "../migrate/lib/clean-env.mjs";

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const RUST_DIR = path.resolve(import.meta.dirname, "..");
const PACKAGES = path.resolve(RUST_DIR, "../packages/provider");

/** Where each runtime has a library. */
const ENTRIES = {
  ts: (name) => path.join(PACKAGES, name, "dist/src/index.js"),
  wasm: (name) => path.join(RUST_DIR, "bindings/js", name, "index.js"),
};

/** The work of `crates/apicity-test/src/bench_library.rs`. */
const WORKS = [
  {
    name: "estimate what a call costs",
    library: "cost",
    files: "estimate-",
    fn: "computeEstimate",
    call: ({ computeEstimate }, { input }) => computeEstimate(input),
  },
  {
    name: "read a recording and scrub it",
    library: "har",
    files: "scrub-hars",
    fn: "scrubHar",
    call: ({ scrubHar }, { text }) => scrubHar(JSON.parse(text).har),
  },
];

function readVectors({ library, files }) {
  const folder = path.join(RUST_DIR, "spec", library, "vectors");
  const names = fs.readdirSync(folder).filter((at) => at.startsWith(files));
  return names.sort().flatMap((name) => {
    const packed = fs.readFileSync(path.join(folder, name));
    const lines = zlib.gunzipSync(packed).toString("utf8").trimEnd();
    return lines.split("\n").map((line) => JSON.parse(line));
  });
}

/** The inputs of the vectors that came back with an answer. */
const casesOf = (work) =>
  readVectors(work)
    .filter((vector) => vector.fn === work.fn && "out" in vector)
    .map(({ in: input }) => ({ input, text: JSON.stringify(input) }));

function answers(module, call, entry) {
  try {
    call(module, entry);
    return 1;
  } catch {
    return 0;
  }
}

function time(module, call, cases, rounds) {
  const started = performance.now();
  let calls = 0;
  for (let round = 0; round < rounds; round += 1) {
    for (const entry of cases) calls += answers(module, call, entry);
  }
  return { calls, milliseconds: performance.now() - started };
}

async function measure(entryOf, work, rounds) {
  const module = await import(entryOf(work.library));
  await module.init?.();
  const cases = casesOf(work);
  // One untimed round, so the timed ones run compiled code.
  time(module, work.call, cases, 1);
  const { calls, milliseconds } = time(module, work.call, cases, rounds);
  const nanosPerCall = (milliseconds * 1e6) / Math.max(calls, 1);
  return {
    name: work.name,
    cases: cases.length,
    calls,
    milliseconds,
    nanosPerCall,
  };
}

const [runtime, ...rest] = process.argv.slice(2);
const entryOf = ENTRIES[runtime];
if (entryOf === undefined) {
  console.error("usage: library.mjs <ts|wasm> [--rounds n] [--json]");
  process.exit(2);
}
const at = rest.indexOf("--rounds");
const rounds = at < 0 ? 20 : Number(rest[at + 1]);
const timings = [];
for (const work of WORKS) timings.push(await measure(entryOf, work, rounds));
if (rest.includes("--json")) {
  console.log(JSON.stringify({ runtime, rounds, timings }));
} else {
  for (const { name, cases, nanosPerCall } of timings) {
    console.log(
      `${name}: ${cases} cases, ${Math.round(nanosPerCall)} ns a call`
    );
  }
}
