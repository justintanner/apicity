// From the repository root, after building TypeScript and the bindings:
//   node rust/suite/capture.mjs [--check] [--exports /tmp/exports.jsonl]
// --exports writes a separate report of stand-in export reads and calls.
// Each line identifies the file and test (null for activity outside a test).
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
    exports: { type: "string" },
    "max-workers": { type: "string" },
    shard: { type: "string" },
    join: { type: "string" },
    "on-drift": { type: "string" },
  },
});
if (process.versions.node !== "22.17.1") throw new Error("Use Node 22.17.1");
if (
  values.exports !== undefined &&
  (values.shard !== undefined || values.join !== undefined)
)
  throw new Error(
    "--exports needs every test result in one process. A --shard omits files and --join has no live test results."
  );
const maxWorkers = values["max-workers"];
if (
  maxWorkers !== undefined &&
  (!/^[1-9]\d*$/.test(maxWorkers) || Number.parseInt(maxWorkers, 10) < 1)
) {
  throw new Error(`--max-workers must be a positive integer, got ${maxWorkers}`);
}
if (values.shard && (values.join || values.check || !values.out))
  throw new Error("Use --shard N/M with --out <part directory> only");
if ((values.join || values["on-drift"]) && !values.check)
  throw new Error("Use --join and --on-drift only with --check");
const out = path.resolve(values.out ?? path.join(REPO, "rust/spec/suite"));
const work = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-suite-"));
const home = path.join(work, "home");

// A loopback jail made with unshare -rn reports uid 0. Root can open a
// chmod 000 file, changing which HAR and grant checks run. Map the owner
// of the checkout to an unprivileged uid inside the jail, as in CI.
const [runner, ...prefix] =
  process.getuid?.() === 0
    ? [
        "unshare",
        "--user",
        "--map-user=65534",
        "--map-group=65534",
        process.execPath,
      ]
    : [process.execPath];

function run(strict, filters, retry = false) {
  const report = strict ? "strict" : "fallback";
  const finished = path.join(work, report + ".json");
  fs.rmSync(finished, { force: true });
  const result = spawnSync(
    runner,
    [
      ...prefix,
      "node_modules/vitest/vitest.mjs",
      "run",
      "--config",
      "rust/suite/capture.config.mjs",
      ...(retry
        ? ["--maxWorkers=1"]
        : maxWorkers
          ? [`--maxWorkers=${maxWorkers}`]
          : []),
      ...(filters ?? (values.shard ? ["--shard", values.shard] : [])),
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
  if (result.error) throw result.error;
  if (![0, 1].includes(result.status) || !fs.existsSync(finished)) {
    throw new Error(
      `${report} run did not finish (${result.signal ?? result.status})`
    );
  }
  const modules = JSON.parse(fs.readFileSync(finished, "utf8"));
  // For a shard the join checks completeness across runners. Retries
  // and fallback still have to return exactly their requested files.
  const expected =
    filters ??
    (values.shard
      ? null
      : fs.globSync("tests/{integration,functional,unit}/**/*.test.{ts,tsx}", {
          cwd: REPO,
        }));
  const files = new Map(modules.map((row) => [row.file, row.tests]));
  if (!files.size || files.size !== modules.length)
    throw new Error(report + ": empty or duplicate file list");
  if (
    expected &&
    (files.size !== expected.length ||
      expected.some((file) => !files.has(file)))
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

function writeExports(target, strict, fallback) {
  const lines = [];
  for (const file of [...strict.keys()].sort()) {
    const tests = strict.get(file);
    const read = (suffix) => {
      const source = path.join(work, "exports", file + "." + suffix);
      if (!fs.existsSync(source) && tests.every((t) => t.result === "skipped"))
        return {};
      return JSON.parse(fs.readFileSync(source, "utf8"));
    };
    const first = read("strict");
    const second = fallback.has(file) ? read("fallback") : {};
    for (const [index, test] of [null, ...tests].entries()) {
      const id = test?.id ?? "";
      lines.push(
        JSON.stringify({
          file,
          index: index - 1,
          test: test?.name ?? null,
          strict: first[id] ?? [],
          fallback: second[id] ?? [],
        })
      );
    }
  }
  fs.writeFileSync(target, lines.join("\n") + "\n", { flag: "wx" });
}

async function capture() {
  fs.mkdirSync(home);
  if (values.exports !== undefined) fs.mkdirSync(path.join(work, "exports"));
  // The pack-list tests start pnpm offline with HOME unset. Where pnpm
  // is a Corepack shim, expose the pinned executable directly, as on CI.
  const { packageManager } = JSON.parse(
    fs.readFileSync(path.join(REPO, "package.json"), "utf8")
  );
  const version = packageManager.split("@")[1].split("+")[0];
  const pnpm = path.join(
    os.homedir(),
    ".cache/node/corepack/v1/pnpm",
    version,
    "bin/pnpm.cjs"
  );
  if (fs.existsSync(pnpm)) {
    const bin = path.join(work, "bin");
    fs.mkdirSync(bin);
    fs.symlinkSync(pnpm, path.join(bin, "pnpm"));
    process.env.PATH = bin + path.delimiter + process.env.PATH;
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
  return { strict, fallback };
}

try {
  const inputs = values.join ? { join: values.join } : await capture();
  await render({
    work,
    ...inputs,
    out,
    check: values.check,
    shard: values.shard,
    onDrift: values["on-drift"],
  });
  if (values.exports !== undefined)
    writeExports(values.exports, inputs.strict, inputs.fallback);
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
