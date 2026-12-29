// Time how long a fresh Node process takes to import one provider's module,
// make a client and make its first call:
//
//   ts    the TypeScript package (`packages/provider/*/dist`)
//   wasm  the generated JavaScript over WebAssembly (`rust/bindings/js`)
//
//   node rust/bench/load.mjs [--runs <n>] [--json]
//
// Each figure is taken inside the process, from before the import until
// after the call, so starting Node is not part of it. `fetch` is a stub.

import { spawnSync } from "node:child_process";
import path from "node:path";

const RUST_DIR = path.resolve(import.meta.dirname, "..");
const PACKAGES = path.resolve(RUST_DIR, "../packages/provider");

/** One call of a small, a middling and the largest package. */
const CASES = {
  quo: ["createQuo", "v1.messages", { content: "hi", from: "a", to: [] }],
  openai: ["createOpenAi", "post.v1.embeddings", { model: "m", input: "hi" }],
  fal: ["createFal", "get.v1.models", {}],
};

const ENTRIES = {
  ts: (name) => path.join(PACKAGES, name, "dist/src/index.js"),
  wasm: (name) => path.join(RUST_DIR, "bindings/js", name, "index.js"),
};

/** What each process runs; it prints milliseconds. */
const SCRIPT = `
const [entry, factory, place, request] = JSON.parse(process.argv[1]);
const start = performance.now();
const module = await import(entry);
const imported = performance.now();
const fetch = async () => Response.json({});
const client = module[factory]({ apiKey: "key-1", fetch });
const fn = place.split(".").reduce((node, key) => node[key], client);
await fn(request);
console.log(JSON.stringify([imported - start, performance.now() - start]));
`;

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

function once(runtime, name) {
  const [factory, place, request] = CASES[name];
  const job = JSON.stringify([ENTRIES[runtime](name), factory, place, request]);
  const command = ["--input-type=module", "--eval", SCRIPT, job];
  const env = { PATH: process.env.PATH, HOME: "/nonexistent" };
  const ran = spawnSync(process.execPath, command, { env, encoding: "utf8" });
  if (ran.status !== 0) throw new Error(`${runtime} ${name}: ${ran.stderr}`);
  return JSON.parse(ran.stdout);
}

const rest = process.argv.slice(2);
const at = rest.indexOf("--runs");
const runs = at < 0 ? 20 : Number(rest[at + 1]);
const report = [];
for (const name of Object.keys(CASES)) {
  const taken = { ts: [], wasm: [] };
  // Taking turns, so that both see the same machine; the first is not counted.
  for (let run = 0; run <= runs; run += 1) {
    for (const runtime of Object.keys(taken)) {
      const times = once(runtime, name);
      if (run > 0) taken[runtime].push(times);
    }
  }
  for (const [runtime, all] of Object.entries(taken)) {
    report.push({
      provider: name,
      runtime,
      importMs: median(all.map(([imported]) => imported)),
      firstCallMs: median(all.map(([, called]) => called)),
    });
  }
}
if (rest.includes("--json")) console.log(JSON.stringify({ runs, report }));
else console.table(report);
