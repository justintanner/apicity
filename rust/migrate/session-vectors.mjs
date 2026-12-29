// Play every scenario of `lib/scenarios.mjs` against the TypeScript packages
// and write down what came of it: `spec/sessions/<session>.jsonl.gz`.
//
//   node migrate/session-vectors.mjs [--session name]
import "./lib/clean-env.mjs";

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { eachOf, openerOf } from "./lib/openers.mjs";
import { play } from "./lib/play.mjs";
import {
  FEEDS,
  feedScenariosOf,
  scenariosOf,
  SESSIONS,
} from "./lib/scenarios.mjs";
import { writeVectorFile } from "./lib/vector-files.mjs";

const RUST = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SPEC = process.env.APICITY_SPEC_OUT ?? path.join(RUST, "spec");
const OUT = path.join(SPEC, "sessions");
const PACKAGES = path.join(RUST, "../packages/provider");

const moduleOf = (provider, name) =>
  import(path.join(PACKAGES, provider, "dist/src", `${name}.js`));

async function write(kind, scenarios) {
  const open = await openerOf(kind, moduleOf);
  const played = await eachOf(scenarios, (scenario) => play(open, scenario));
  const lines = played.map((one) => JSON.stringify(one));
  writeVectorFile(OUT, kind, lines);
  const failing = played.filter((one) => one.fails !== undefined).length;
  console.log(`${kind}: ${played.length} scenarios, ${failing} do not open`);
}

const { encodeMsgpack } = await moduleOf("fal", "msgpack");
const pack = (value) => Buffer.from(encodeMsgpack(value));

const asked = process.argv.indexOf("--session");
const isAsked = (kind) => asked < 0 || process.argv[asked + 1] === kind;
fs.mkdirSync(OUT, { recursive: true });
for (const kind of Object.keys(SESSIONS).filter(isAsked)) {
  await write(kind, scenariosOf(kind, pack));
}
for (const kind of Object.keys(FEEDS).filter(isAsked)) {
  await write(kind, feedScenariosOf(kind));
}
// A client that was refused may still wait for something.
process.exit(0);
