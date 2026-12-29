#!/usr/bin/env node
// Writes the differential vectors the Rust port of @apicity/cost is tested
// against: rust/spec/cost/vectors/*.jsonl.gz.
//
// The TypeScript package is the oracle. Each area's generator calls the
// built package (packages/provider/cost/dist) over a systematic input set
// and records every input with what came back, or with what was thrown. The
// Rust tests in rust/crates/apicity-cost/tests replay every line and compare
// exactly. Nothing here is written by hand: an expected value is always what
// the TypeScript returned.
//
//   node rust/migrate/export-cost-vectors.mjs            every area
//   node rust/migrate/export-cost-vectors.mjs --area actual --area frontier
//
// The generators live beside the tests that replay them, in
// rust/crates/apicity-cost/vectors/<area>.mjs; each exports
// `async function generate()` and writes its own files with `writeVectors`.
// The output is deterministic: no clock, no unseeded random number, a fixed
// gzip header. Running again on unchanged sources changes no file.
//
// Run `pnpm run build` first if the package sources changed, and
// `node rust/migrate/export-cost.mjs` if the tables did.
import path from "node:path";
import { pathToFileURL } from "node:url";

const AREAS = [
  "tables",
  "script",
  "estimate",
  "endpoint",
  "actual",
  "frontier",
  "gate",
];

const GENERATORS = path.resolve(
  import.meta.dirname,
  "../crates/apicity-cost/vectors"
);

function selectedAreas(argv) {
  const picked = [];
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] !== "--area") {
      throw new Error(`unknown argument ${argv[index]}`);
    }
    index += 1;
    const area = argv[index];
    if (!AREAS.includes(area)) {
      throw new Error(`--area takes one of: ${AREAS.join(", ")}`);
    }
    picked.push(area);
  }
  return picked.length > 0 ? picked : AREAS;
}

async function runArea(area) {
  const file = path.join(GENERATORS, `${area}.mjs`);
  const generator = await import(pathToFileURL(file).href);
  await generator.generate();
}

async function main() {
  for (const area of selectedAreas(process.argv.slice(2))) {
    await runArea(area);
  }
}

await main();
