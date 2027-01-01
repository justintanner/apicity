// Time one provider call, in process, for the two JavaScript runtimes:
//
//   ts    the TypeScript packages (`packages/provider/*/dist`), the oracle
//   wasm  the generated JavaScript bindings over the Rust core compiled to
//         WebAssembly (`rust/bindings/js`)
//
//   node rust/bench/sdk.mjs <ts|wasm> [--rounds <n>] [--json] [provider …]
//
// The cases are the ones `apicity-test bench` times for the native core: the
// golden vectors that sent exactly one request, were answered by the plain
// JSON responder and returned, for endpoints with a request binding and a
// response rule. Arguments are bound and clients are built before the clock
// starts; one call is the function, a canned `fetch` and the answer.
//
// `fetch` is replaced by a stub that builds a `Response`, so the figure
// holds no network. The stub is timed on its own as well: both runtimes pay
// it on every call, and the native core does not.

// First: it empties the environment some packages look into.
import "../migrate/lib/clean-env.mjs";

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

import { bindArguments, functionFor } from "../bindings/js/test/calls.mjs";
import { init } from "../bindings/js/runtime/core.js";

const RUST_DIR = path.resolve(import.meta.dirname, "..");
const REPO = path.resolve(RUST_DIR, "..");
const SPEC_DIR = path.join(RUST_DIR, "spec");
const VECTOR_DIR = path.join(SPEC_DIR, "vectors");

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

/** Where each runtime has the module of a provider. */
const ENTRIES = {
  ts: (spec) => {
    const folder = spec.package.slice("@apicity/".length);
    return path.join(REPO, "packages/provider", folder, "dist/src/index.js");
  },
  wasm: (spec) => path.join(RUST_DIR, "bindings/js", spec.provider, "index.js"),
};

/** Whether the benchmark can run `vector`: one request, the JSON responder. */
function isBenchable(vector, endpoint) {
  return (
    endpoint !== undefined &&
    endpoint.transport === "http" &&
    endpoint.http != null &&
    endpoint.response != null &&
    (vector.requests?.length ?? vector.requestCount) === 1 &&
    vector.responder === "json" &&
    vector.outcome?.ok === true &&
    // Opening a stream and never reading it is not a whole call.
    vector.outcome.value?.$asyncIterable === undefined
  );
}

function readVectors(name) {
  const file = path.join(VECTOR_DIR, `${name}.jsonl.gz`);
  const text = zlib.gunzipSync(fs.readFileSync(file)).toString("utf8");
  const lines = text.split("\n").filter((line) => line.trim() !== "");
  return lines.map((line) => JSON.parse(line));
}

/** `factory`, but one client for each set of options. */
function pooled(factory) {
  const clients = new Map();
  return (options) => {
    const key = JSON.stringify(options);
    if (!clients.has(key)) clients.set(key, factory(options));
    return clients.get(key);
  };
}

/** Every case of one provider: a function and its bound arguments. */
async function providerCases(entryOf, name, meta, stub) {
  const spec = readJson(path.join(SPEC_DIR, "providers", `${name}.json`));
  const module = await import(entryOf(spec));
  const all = [...spec.endpoints, ...(spec.functions ?? [])];
  const endpoints = new Map(
    all.map((endpoint) => [`${endpoint.method} ${endpoint.dotPath}`, endpoint])
  );
  const provider = {
    factory: pooled(module[spec.factory]),
    options: meta[name]?.options ?? {},
  };
  const cases = [];
  for (const vector of readVectors(name)) {
    const endpoint = endpoints.get(`${vector.method} ${vector.dotPath}`);
    if (!isBenchable(vector, endpoint)) continue;
    const fn = functionFor(provider, endpoint, vector, { fetch: stub });
    cases.push({ fn, args: bindArguments(endpoint, vector.input) });
  }
  return cases;
}

async function callOnce({ fn, args }) {
  try {
    await fn(...args);
    return 1;
  } catch {
    return 0;
  }
}

async function timeCalls(cases, rounds) {
  const started = performance.now();
  let calls = 0;
  for (let round = 0; round < rounds; round++) {
    for (const entry of cases) calls += await callOnce(entry);
  }
  return { calls, milliseconds: performance.now() - started };
}

/** The stub alone: build the canned `Response` and read it as JSON. */
async function timeStub(stub, total) {
  const started = performance.now();
  for (let index = 0; index < total; index++) {
    await (await stub()).json();
  }
  return { calls: total, milliseconds: performance.now() - started };
}

function withRates(name, timing) {
  return {
    name,
    ...timing,
    nanosPerCall: (timing.milliseconds * 1e6) / Math.max(timing.calls, 1),
    callsPerSecond: (timing.calls * 1000) / timing.milliseconds,
  };
}

function parseArgs(argv) {
  const [runtime, ...rest] = argv;
  const out = { runtime, rounds: 20, json: false, providers: [] };
  for (let index = 0; index < rest.length; index++) {
    if (rest[index] === "--rounds") out.rounds = Number(rest[++index]);
    else if (rest[index] === "--json") out.json = true;
    else out.providers.push(rest[index]);
  }
  return out;
}

function printTimings(report) {
  console.log(`${report.cases} cases, ${report.rounds} rounds`);
  for (const timing of report.timings) {
    console.log(
      `${timing.name}: ${timing.calls} calls in ` +
        `${timing.milliseconds.toFixed(1)} ms, ` +
        `${Math.round(timing.nanosPerCall)} ns a call, ` +
        `${Math.round(timing.callsPerSecond)} calls a second`
    );
  }
}

/** The providers to time: all, or those named. */
function namesOf(wanted) {
  return fs
    .readdirSync(VECTOR_DIR)
    .filter((file) => file.endsWith(".jsonl.gz"))
    .map((file) => file.slice(0, -".jsonl.gz".length))
    .filter((name) => wanted.length === 0 || wanted.includes(name))
    .sort();
}

async function main() {
  const { runtime, rounds, json, providers } = parseArgs(process.argv.slice(2));
  const entryOf = ENTRIES[runtime];
  if (entryOf === undefined) {
    console.error(
      "usage: sdk.mjs <ts|wasm> [--rounds n] [--json] [provider …]"
    );
    process.exitCode = 2;
    return;
  }
  const { text, status, headers } = readJson(
    path.join(VECTOR_DIR, "responders.json")
  ).json;
  const stub = async () => new Response(text, { status, headers });
  const meta = readJson(path.join(VECTOR_DIR, "meta.json"));
  if (runtime === "wasm") await init();
  const cases = [];
  for (const name of namesOf(providers)) {
    cases.push(...(await providerCases(entryOf, name, meta, stub)));
  }
  // One untimed round, so the timed ones run compiled code.
  await timeCalls(cases, 1);
  const calls = await timeCalls(cases, rounds);
  const floor = await timeStub(stub, calls.calls);
  const report = {
    runtime,
    cases: cases.length,
    rounds,
    timings: [
      withRates("build a request and read the answer", calls),
      withRates("the fetch stub alone", floor),
    ],
  };
  if (json) console.log(JSON.stringify(report));
  else printTimings(report);
}

await main();
