// Write down the order in which the TypeScript CLI lists the endpoints:
// `spec/catalog.json`, runs of `[provider, how many]`.
//
//   node rust/migrate/catalog.mjs
//
// `scripts/endpoint-docs.tsv` interleaves the providers, and the files of
// `spec/providers` only keep the order within one.
import "./lib/clean-env.mjs";

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadCatalog } from "./lib/providers.mjs";

const RUST = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SPEC = process.env.APICITY_SPEC_OUT ?? path.join(RUST, "spec");

const runs = [];
for (const { provider } of await loadCatalog()) {
  if (runs.at(-1)?.[0] === provider) runs.at(-1)[1] += 1;
  else runs.push([provider, 1]);
}
const lines = runs.map((run) => JSON.stringify(run)).join(",\n");
fs.writeFileSync(path.join(SPEC, "catalog.json"), `[\n${lines}\n]\n`);
console.log(`${runs.length} runs of endpoints`);
