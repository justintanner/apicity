#!/usr/bin/env node
// Writes the vectors the Rust port of @apicity/har is tested against, and
// the JavaScript generated on top of it: rust/spec/har/vectors/*.jsonl.gz.
//
// The TypeScript package is the oracle: every generator calls the built
// package (packages/provider/har/dist) and records what came back. Nothing
// is written by hand, and running again on unchanged sources changes no file.
//
//   node rust/migrate/export-har-vectors.mjs            every area
//   node rust/migrate/export-har-vectors.mjs --area scrub --area bodies
//
// The generators are in rust/crates/apicity-har/vectors/<area>.mjs.
import "./lib/clean-env.mjs";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

const AREAS = ["rules", "scrub", "media", "bodies", "matching"];
const GENERATORS = path.resolve(
  import.meta.dirname,
  "../crates/apicity-har/vectors"
);

const { values } = parseArgs({
  options: { area: { type: "string", multiple: true, default: AREAS } },
});
for (const area of values.area) {
  if (!AREAS.includes(area)) {
    throw new Error(`--area takes one of: ${AREAS.join(", ")}`);
  }
  const file = path.join(GENERATORS, `${area}.mjs`);
  const { generate } = await import(pathToFileURL(file).href);
  await generate();
}
