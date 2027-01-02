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
import { join, inventory } from "../../.github/scripts/test-shards.mjs";
import { checkCounts, formatCounts, suiteCounts } from "./counts.mjs";

const {
  values: { check, join: parts, prepare },
} = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    check: { type: "boolean" },
    join: { type: "string" },
    prepare: { type: "boolean" },
  },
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

if ((parts || prepare) && (!check || (parts && prepare)))
  throw new Error("Use --prepare or --join <dir> with --check");
if (!parts) {
  run("pack");
  run("face", ...(check ? ["--check"] : []));
  run("callers");
  if (prepare) {
    console.log(
      "Packed checks and baseline comparison follow in the join job."
    );
    process.exit(0);
  }
  run("packed");
  run("packed", "--without-source");
}
const current = {};
for (const stage of ["pack", "face", "callers"]) {
  Object.assign(current, read(path.join(work, stage + ".json")));
}
if (parts) {
  const ordinary = join(parts, "with-source.json");
  const strict = join(parts, "without-source.json");
  inventory(ordinary);
  const rows = [...ordinary.values()].map(({ row }) => row);
  const without = [...strict.values()].map(({ row }) => row);
  const first = suiteCounts(rows);
  const second = suiteCounts(
    without,
    new Map(rows.map((row) => [row.file, row]))
  );
  Object.assign(current, {
    "tests.failed": first.failed,
    "schema.tests.failed": first.schemas.length,
    "tests.withoutSource.failed": second.failed,
    "tests.withoutSource.blocked": second.blocked,
  });
} else {
  for (const stage of ["packed", "without"]) {
    Object.assign(current, read(path.join(work, stage + ".json")));
  }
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
