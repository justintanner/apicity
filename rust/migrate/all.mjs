// Derive everything in `rust/spec` from the TypeScript packages again, in the
// order in which its parts need each other, and say what changed.
//
//   node rust/migrate/all.mjs [--traces] [--check [--against-worktree]]
//
// Run it after `pnpm run build`. `--traces` also runs the integration suite
// under the tracer (`trace/run.mjs`), which finds out what every recording is
// used for; that takes some minutes more. Some steps try the requests it
// finds, and it needs what they say of the endpoints: when it finds others
// than before, all of them run once more.
//
// Exits 1 when a script fails. With --check, also fail if the regenerated
// spec differs from HEAD, including new files. The daily follow adds
// --against-worktree to check its fresh output before committing it.
import "./lib/clean-env.mjs";

import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PROVIDERS } from "./lib/providers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, "../..");

/** The scripts; one with `each` runs once for every provider. */
const STEPS = [
  { script: "catalog" },
  { script: "export-schemas" },
  { script: "extract", each: true },
  { script: "silence", each: true },
  { script: "gate" },
  { script: "fields", each: true },
  { script: "failures", each: true },
  { script: "infer" },
  { script: "helper-vectors" },
  { script: "beside-vectors" },
  { script: "schema-vectors" },
  { script: "surface" },
  { script: "answers" },
  { script: "schema-types" },
  { script: "schema-documents" },
  { script: "session-vectors" },
  { script: "export-cost" },
  { script: "export-cost-vectors" },
  { script: "export-har-vectors" },
];
const TRACES = { script: "trace/run" };

/** Those with the most endpoints, so that nobody waits for one at the end. */
const LONGEST = ["fal", "elevenlabs", "kie", "simplefunctions", "telegram"];

/** How many processes run at a time. */
const AT_ONCE = Math.max(1, Math.floor(os.availableParallelism() * 0.6));

/** Run one script; what it printed is thrown when it fails. */
function run(script, argument) {
  const command = [path.join(HERE, `${script}.mjs`)];
  if (Array.isArray(argument)) command.push(...argument);
  else if (argument !== undefined) command.push(argument);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, command, { cwd: REPO });
    const printed = [];
    child.stdout.on("data", (chunk) => printed.push(chunk));
    child.stderr.on("data", (chunk) => printed.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      const name = [
        script,
        Array.isArray(argument) ? argument.join(" ") : argument,
      ]
        .filter(Boolean)
        .join(" ");
      const text = Buffer.concat(printed).toString("utf8");
      if (code === 0) resolve();
      else reject(new Error(`${name} ended with ${code}:\n${text}`));
    });
  });
}

/** Run a script for every provider, several at a time. */
async function runEach(script) {
  const others = Object.keys(PROVIDERS).filter((at) => !LONGEST.includes(at));
  const left = [...LONGEST, ...others];
  const worker = async () => {
    while (left.length > 0) await run(script, left.shift());
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
}

async function take({ script, each, args }) {
  const start = performance.now();
  await (each ? runEach(script) : run(script, args));
  const seconds = (performance.now() - start) / 1000;
  console.log(`${script}: ${seconds.toFixed(1)} s`);
}

/** The files of `rust/spec` that are not as they were committed. */
function changedFiles() {
  const command = [
    "status",
    "--porcelain",
    "--untracked-files=all",
    "--",
    "rust/spec",
  ];
  const text = execFileSync("git", command, { cwd: REPO, encoding: "utf8" });
  return text.split("\n").filter((line) => line !== "");
}

/** Say so when the crates have another version than the packages. */
function compareVersions() {
  const manifest = path.join(REPO, "packages/cli/package.json");
  const { version } = JSON.parse(fs.readFileSync(manifest, "utf8"));
  const workspace = fs.readFileSync(path.join(HERE, "../Cargo.toml"), "utf8");
  if (workspace.includes(`\nversion = "${version}"\n`)) return;
  console.log(`rust/Cargo.toml does not have the packages' version ${version}`);
}

/** Compare generated files by name and content, excluding temporary probes. */
function digestFiles(folder) {
  const digest = createHash("sha256");
  const files = fs.globSync("**/*", { cwd: folder, exclude: ["raw/**"] });
  for (const name of files.sort()) {
    const file = path.join(folder, name);
    if (!fs.statSync(file).isFile()) continue;
    const contents = fs.readFileSync(file);
    digest.update(JSON.stringify([name, contents.length])).update(contents);
  }
  return digest.digest("hex");
}

async function takeAll(steps) {
  for (const step of steps) await take(step);
}

async function deriveAll(withTraces, maxWorkers) {
  await takeAll(STEPS);
  if (!withTraces) return;
  const traces = path.join(HERE, "../spec/traces");
  const before = digestFiles(traces);
  await take({
    ...TRACES,
    args: maxWorkers ? ["--max-workers", maxWorkers] : undefined,
  });
  if (digestFiles(traces) !== before) await takeAll(STEPS);
}

const asked = process.argv.slice(2);
const maxWorkersIndex = asked.indexOf("--max-workers");
const maxWorkers =
  maxWorkersIndex >= 0 ? asked[maxWorkersIndex + 1] : undefined;
if (
  maxWorkersIndex >= 0 &&
  (!maxWorkers || !/^[1-9]\d*$/.test(maxWorkers))
) {
  console.error("--max-workers must be a positive integer");
  process.exit(1);
}
const spec = path.join(HERE, "../spec");
const before =
  asked.includes("--check") && asked.includes("--against-worktree")
    ? digestFiles(spec)
    : undefined;
try {
  await deriveAll(asked.includes("--traces"), maxWorkers);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
compareVersions();
if (before !== undefined) {
  if (digestFiles(spec) === before) process.exit(0);
  console.error("Regenerating rust/spec changed the daily follow's output.");
  process.exit(1);
}
const changed = changedFiles();
console.log(`${changed.length} files of rust/spec differ from the last commit`);
for (const line of changed) console.log(line);
process.exit(asked.includes("--check") && changed.length > 0 ? 1 : 0);
