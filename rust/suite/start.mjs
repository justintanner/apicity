// Fresh-process import and first call from each installed tarball. Use one
// successful single-request vector on both sides, with its canned response.
// No credentials, real network or compilation warm-up between samples.
import "../migrate/lib/clean-env.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { generated, installed, names, packages, read } from "./consumer.mjs";

const spec = path.resolve(import.meta.dirname, "../spec");
const vectors = path.join(spec, "vectors");
const meta = read(path.join(vectors, "meta.json"));
const replies = read(path.join(vectors, "responders.json"));
const runs = Number(process.argv[2] ?? 5);
assert.ok(Number.isInteger(runs) && runs > 0);

function example(name) {
  if (name === "cost" || name === "har") return { name };
  const {
    factory,
    endpoints,
    functions = [],
  } = read(path.join(spec, "providers", name + ".json"));
  const file = path.join(vectors, name + ".jsonl.gz");
  const lines = gunzipSync(fs.readFileSync(file)).toString().trim().split("\n");
  for (const line of lines) {
    const vector = JSON.parse(line);
    if (
      !vector.outcome?.ok ||
      vector.outcome.value?.$asyncIterable ||
      (vector.requests?.length ?? vector.requestCount) !== 1
    )
      continue;
    if (vector.responder !== "json" && typeof vector.responder !== "object")
      continue;
    const endpoint = [...endpoints, ...functions].find(
      (item) => item.method === vector.method && item.dotPath === vector.dotPath
    );
    if (!endpoint || endpoint.transport === "websocket") continue;
    const reply =
      typeof vector.responder === "string" ? replies.json : vector.responder;
    return {
      name,
      factory,
      options: meta[name]?.options,
      endpoint,
      vector,
      reply,
    };
  }
  throw new Error("Missing first call for " + name);
}

const helpers = new URL("../bindings/js/test/calls.mjs", import.meta.url);
const script = `
import fs from "node:fs";
import assert from "node:assert/strict";
import { bindArguments, functionFor } from "${helpers}";
const { name, factory, options, endpoint, vector, reply } = JSON.parse(fs.readFileSync(0, "utf8"));
let requests = 0;
globalThis.fetch = async () => {
  requests++;
  return new Response(reply.text, { status: reply.status, headers: reply.headers });
};
const args = endpoint && bindArguments(endpoint, vector.input);
const start = performance.now();
const mod = await import("@apicity/" + name);
const imported = performance.now();
if (name === "har") {
  assert.equal(mod.responseObject({response:{status:200,content:{text:'{"ok":true}'}}}).ok, true);
} else if (name === "cost") {
  assert.equal(mod.parseTtl("2m"), 120);
} else {
  const fn = functionFor({ factory: mod[factory], options }, endpoint, vector, { fetch });
  await fn(...args);
  assert.equal(requests, 1);
}
console.log(JSON.stringify([imported - start, performance.now() - start]));
`;

function bytes(dir) {
  return fs.readdirSync(dir, { recursive: true }).reduce((size, file) => {
    const stat = fs.statSync(path.join(dir, file));
    return size + (stat.isFile() ? stat.size : 0);
  }, 0);
}

function sample(cwd, input) {
  const output = execFileSync(
    process.execPath,
    ["--input-type=module", "-e", script],
    {
      input,
      cwd,
      encoding: "utf8",
      env: { PATH: process.env.PATH },
      timeout: 30000,
    }
  );
  return JSON.parse(output.trim().split("\n").at(-1));
}

function median(list) {
  return list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
}

console.log(
  "Medians of",
  runs,
  "fresh processes. Ready includes import, client and first call."
);
console.log(
  "package\told bytes\tnew bytes\told import ms\tnew import ms\told ready ms\tnew ready ms\t>25%\tcall"
);
for (const name of names) {
  const job = example(name);
  const input = JSON.stringify(job);
  const sides = [packages, generated];
  const sizes = sides.map((dir) => bytes(installed(dir, name)));
  const samples = [[], []];
  for (let i = 0; i < runs; i++) {
    for (const index of i % 2 ? [1, 0] : [0, 1])
      samples[index].push(sample(sides[index], input));
  }
  const times = (field) =>
    samples.map((rows) => median(rows.map((row) => row[field])));
  const imported = times(0);
  const ready = times(1);
  const regressions = Object.entries({ sizes, imported, ready })
    .filter(([, [a, b]]) => b > 1.25 * a)
    .map(([field]) => field);
  console.log(
    [
      name,
      ...sizes,
      ...[...imported, ...ready].map((n) => n.toFixed(2)),
      regressions.join(",") || "-",
      job.endpoint?.accessPath ??
        (name === "cost" ? "parseTtl" : "responseObject"),
    ].join("\t")
  );
}
console.log(
  "Shared @apicity/core bytes (once)",
  bytes(installed(generated, "core"))
);
