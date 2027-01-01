// Run after the Rust workflow's shared oracle step and TypeScript build.
// It has already selected the packages, lockfile, tests and recordings that
// this spec answers for. Never re-select a base or fetch newer TypeScript.
import "../migrate/lib/clean-env.mjs";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { REPO } from "../migrate/trace/lib/paths.mjs";
import { read, work } from "./consumer.mjs";
import { checkCounts, formatCounts } from "./counts.mjs";

const {
  values: { check },
} = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { check: { type: "boolean" } },
});
if (process.versions.node !== "22.17.1") throw new Error("Use Node 22.17.1");
const baseline = path.join(import.meta.dirname, "parity.tsv");
const start = performance.now();

function run(name, ...args) {
  const before = performance.now();
  const load = os.loadavg()[0];
  execFileSync(
    process.execPath,
    ["--max-old-space-size=8192", "rust/suite/" + name + ".mjs", ...args],
    { cwd: REPO, stdio: "inherit" }
  );
  const minutes = ((performance.now() - before) / 60000).toFixed(2);
  console.error(
    [name, ...args].join(" "),
    minutes,
    "min, load",
    load.toFixed(2)
  );
}

run("pack");
run("face", ...(check ? ["--check"] : []));
run("callers");
run("packed");
run("packed", "--without-source");
const current = {};
for (const stage of ["pack", "face", "callers", "packed", "without"]) {
  Object.assign(current, read(path.join(work, stage + ".json")));
}
const report = formatCounts(current);
process.stdout.write(report);
if (check) checkCounts(fs.readFileSync(baseline, "utf8"), current);
else fs.writeFileSync(baseline, report);
console.error(
  "Parity",
  ((performance.now() - start) / 60000).toFixed(2),
  "min"
);
