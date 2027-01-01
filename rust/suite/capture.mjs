// From the repository root, after building TypeScript and the bindings:
//   node rust/suite/capture.mjs [--check]
// Only use a loopback-only network namespace. The normal CI job tests the
// packages themselves. Here a failed case gets a second chance on the same
// bindings, with only the missing exports supplied by the packages.
import "../migrate/lib/clean-env.mjs";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { REPO } from "../migrate/trace/lib/paths.mjs";
import { recordingsFingerprint } from "../migrate/trace/lib/recordings.mjs";
import { render } from "./capture-files.mjs";

const { values } = parseArgs({
  options: {
    check: { type: "boolean" },
    out: { type: "string" },
  },
});
if (process.versions.node !== "22.17.1") throw new Error("Use Node 22.17.1");
const out = path.resolve(values.out ?? path.join(REPO, "rust/spec/suite"));
const work = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-suite-"));
const home = path.join(work, "home");

function run(strict, filters, retry = false) {
  const report = strict ? "strict" : "fallback";
  const finished = path.join(work, report + ".json");
  fs.rmSync(finished, { force: true });
  const result = spawnSync(
    process.execPath,
    [
      "node_modules/vitest/vitest.mjs",
      "run",
      "--config",
      "rust/suite/capture.config.mjs",
      ...(retry ? ["--maxWorkers=1"] : []),
      ...(filters ?? []),
    ],
    {
      cwd: REPO,
      stdio: "inherit",
      env: {
        PATH: process.env.PATH,
        HOME: home,
        LANG: "C.UTF-8",
        APICITY_SPEC_OUT: work,
        APICITY_SUITE_STRICT: strict ? "1" : "0",
      },
    }
  );
  if (![0, 1].includes(result.status) || !fs.existsSync(finished)) {
    throw new Error(
      `${report} run did not finish (${result.signal ?? result.status})`
    );
  }
  const modules = JSON.parse(fs.readFileSync(finished, "utf8"));
  const expected =
    filters ??
    fs.globSync("tests/{integration,functional,unit}/**/*.test.{ts,tsx}", {
      cwd: REPO,
    });
  const files = new Map(modules.map((row) => [row.file, row.tests]));
  if (
    files.size !== expected.length ||
    expected.some((file) => !files.has(file))
  ) {
    throw new Error(
      `${report}: expected ${expected.length} files, got ${files.size}`
    );
  }
  // A slow worker can time out halfway through a corpus scan. Rerun
  // only those files, alone, from fresh modules. Never keep a partial run
  // or label a timeout as a missing export.
  const slow = modules
    .filter((row) => row.tests.some((t) => t.timeout))
    .map((row) => row.file);
  if (slow.length) {
    if (retry) throw new Error("Repeated timeout in " + slow.join(", "));
    console.log("Retrying timed-out files serially", slow);
    for (const [file, tests] of run(strict, slow, true)) files.set(file, tests);
  }
  return files;
}

try {
  // The tool tests start pnpm offline. Expose Corepack's existing tool cache
  // in the empty home, without exposing user settings or provider keys.
  fs.mkdirSync(home);
  const cache = path.join(os.homedir(), ".cache/node/corepack");
  if (fs.existsSync(cache)) {
    fs.mkdirSync(path.join(home, ".cache/node"), { recursive: true });
    fs.symlinkSync(cache, path.join(home, ".cache/node/corepack"), "dir");
  }
  const before = recordingsFingerprint();
  const strict = run(true);
  const failed = [...strict.keys()].filter((file) =>
    strict.get(file).some((test) => test.result === "failed")
  );
  console.log(
    `Strict run finished. Checking missing exports in ${failed.length} files.`
  );
  const fallback = failed.length ? run(false, failed) : new Map();
  if (recordingsFingerprint() !== before) throw new Error("Recordings changed");
  await render({ work, strict, fallback, out, check: values.check });
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
