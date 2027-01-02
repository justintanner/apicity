// EXPERIMENT ac-1see66. Hold every schema vector against each module, in
// turns, and say how long the judgments took and whether they are right.
//   judge-speed.mjs [--rounds 5] <label=module.wasm> …
//   judge-speed.mjs --first <module.wasm>      one cold judgment, in ms
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { hostFor } from "./host.mjs";

const RUST = path.resolve(import.meta.dirname, "../..");
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function open(file) {
  const bytes = fs.readFileSync(file);
  const module = new WebAssembly.Module(bytes);
  const host = hostFor(() => own);
  const own = new WebAssembly.Instance(module, { host }).exports;
  const write = (block) => {
    const ptr = own.apicity_alloc(block.length);
    new Uint8Array(own.memory.buffer, ptr, block.length).set(block);
    return ptr;
  };
  return (name, ...blocks) => {
    const places = blocks.map((block) => [write(block), block.length]);
    const block = own[`apicity_${name}`](...places.flat());
    const length = new DataView(own.memory.buffer).getUint32(block, true);
    const text = decoder.decode(
      new Uint8Array(own.memory.buffer, block + 4, length)
    );
    own.apicity_free(block, 4 + length);
    for (const [ptr, size] of places) own.apicity_free(ptr, size);
    return text;
  };
}

async function textsOf(name) {
  const dir = path.join(RUST, "bindings/js", name);
  const [{ default: checks }, { default: spec }] = await Promise.all([
    import(path.join(dir, "checks.js")),
    import(path.join(dir, "spec.js")),
  ]);
  return { checks, spec };
}

const args = process.argv.slice(2);
if (args[0] === "--first") {
  const { checks, spec } = await textsOf("binance");
  const before = performance.now();
  const ask = open(args[1]);
  const { provider } = JSON.parse(
    ask("load", encoder.encode(spec), encoder.encode(checks))
  );
  const schema = JSON.parse(checks).named.BinanceAvgPriceRequestSchema;
  const answer = JSON.parse(
    ask(
      "check",
      encoder.encode(
        JSON.stringify({ provider, schema, value: { symbol: "ETH" } })
      )
    )
  );
  const ms = performance.now() - before;
  if (answer.data?.symbol !== "ETH") throw new Error(JSON.stringify(answer));
  console.log(ms.toFixed(2));
  process.exit();
}

const rounds = args[0] === "--rounds" ? Number(args.splice(0, 2)[1]) : 5;
const modules = args.map((arg) => {
  const [label, file] = arg.split("=");
  return {
    label,
    ask: open(file),
    times: [],
    wrong: 0,
    size: fs.statSync(file).size,
  };
});
const questions = [];
const wanted = [];
for (const file of fs.readdirSync(path.join(RUST, "spec/schema-vectors"))) {
  const name = file.replace(".jsonl.gz", "");
  const { checks, spec } = await textsOf(name);
  const table = JSON.parse(checks);
  let provider;
  for (const { ask } of modules) {
    ({ provider } = JSON.parse(
      ask("load", encoder.encode(spec), encoder.encode(checks))
    ));
  }
  const text = zlib
    .gunzipSync(fs.readFileSync(path.join(RUST, "spec/schema-vectors", file)))
    .toString();
  for (const line of text.trimEnd().split("\n")) {
    const [key, value, verdict] = JSON.parse(line);
    const schema = key.startsWith("guard ")
      ? table.guards[key.slice(6)]
      : table.endpoints[key];
    if (schema === undefined) throw new Error("no schema " + name + " " + key);
    const missing = value?.$undefined !== undefined;
    // Inside a value the JavaScript side says `undefined` with this word.
    if (!missing && line.includes('{"$undefined":true}')) continue;
    questions.push(
      encoder.encode(
        JSON.stringify({ provider, schema, ...(missing ? {} : { value }) })
      )
    );
    wanted.push({ missing, verdict: JSON.stringify(verdict) });
  }
}
function said(text, missing) {
  const { ok, data, issues, error } = JSON.parse(text);
  if (!ok)
    return JSON.stringify(
      error.kind === "unsupported"
        ? { unsupported: error.message }
        : { thrown: error.message }
    );
  if (issues) return JSON.stringify({ issues });
  return JSON.stringify(missing && data === null ? {} : { data });
}
for (const module of modules) {
  questions.forEach((question, i) => {
    if (
      said(module.ask("check", question), wanted[i].missing) !==
      wanted[i].verdict
    )
      module.wrong++;
  });
}
for (let round = 0; round < rounds; round++) {
  for (const module of round % 2 ? [...modules].reverse() : modules) {
    const before = performance.now();
    for (const question of questions) module.ask("check", question);
    module.times.push(performance.now() - before);
  }
}
console.log(
  "module\tbytes\tjudgments\tnot as zod\tmedian µs each\tfastest\tslowest"
);
for (const { label, times, wrong, size } of modules) {
  times.sort((a, b) => a - b);
  const each = (ms) => ((1000 * ms) / questions.length).toFixed(2);
  console.log(
    [
      label,
      size,
      questions.length,
      wrong,
      each(times[times.length >> 1]),
      each(times[0]),
      each(times.at(-1)),
    ].join("\t")
  );
}
