// Run once per mode. No provider credentials or external network access,
// even from a test's subprocess.
import "../migrate/lib/clean-env.mjs";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { REPO } from "../migrate/trace/lib/paths.mjs";
import { counts, manifest, read, work } from "./consumer.mjs";
import { suiteCounts } from "./counts.mjs";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { "without-source": { type: "boolean" }, shard: { type: "string" } },
});
const strict = values["without-source"];
const mode = strict ? "without-source" : "with-source";
const report = path.join(work, mode + ".json");
const ordinary = strict
  ? new Map(read(path.join(work, "with-source.json")).map((r) => [r.file, r]))
  : undefined;
const home = fs.mkdtempSync(path.join(work, "home-"));

function run(files, retry = false) {
  const args = [
    process.execPath,
    "node_modules/vitest/vitest.mjs",
    "run",
    "--config",
    "rust/suite/packed.config.mjs",
    ...(retry ? ["--maxWorkers=1"] : []),
    ...(files.length || !values.shard ? files : ["--shard", values.shard]),
  ];
  const online = Object.values(os.networkInterfaces())
    .flat()
    .some((i) => !i.internal);
  if (process.platform === "linux") {
    // unshare -r makes the caller root, which changes chmod-based cases.
    // A CI runner can instead supply its own loopback-only namespace.
    if (online || process.getuid() === 0) {
      args.unshift(
        "unshare",
        "--user",
        "--map-user=65534",
        "--map-group=65534"
      );
    }
    if (online)
      args.unshift(
        "unshare",
        "-rn",
        "sh",
        "-ec",
        'ip link set lo up; exec "$@"',
        "sh"
      );
  } else if (online) {
    throw new Error("Run the packed suite with only loopback");
  }
  fs.rmSync(report, { force: true });
  const result = spawnSync(args.shift(), args, {
    cwd: REPO,
    stdio: "inherit",
    env: {
      PATH: process.env.PATH,
      HOME: home,
      LANG: "C.UTF-8",
      APICITY_SUITE_STRICT: strict ? "1" : "0",
    },
  });
  if (result.error) throw result.error;
  if (![0, 1].includes(result.status) || !fs.existsSync(report)) {
    throw new Error(
      mode + " did not finish: " + (result.signal ?? result.status)
    );
  }
  const modules = read(report);
  const rows = new Map(modules.map((row) => [row.file, row]));
  // The join checks all shards. The second mode has to cover the same
  // files as the first, even if an import failed before collecting tests.
  const expected = files.length
    ? files
    : values.shard
      ? strict
        ? [...ordinary.keys()]
        : null
      : fs.globSync("tests/{integration,functional,unit}/**/*.test.{ts,tsx}", {
          cwd: REPO,
        });
  if (!rows.size || rows.size !== modules.length)
    throw new Error(mode + ": empty or duplicate file list");
  if (
    expected &&
    (rows.size !== expected.length || expected.some((file) => !rows.has(file)))
  ) {
    throw new Error(
      mode + ": expected " + expected.length + " files, got " + rows.size
    );
  }
  const slow = [...rows.values()]
    .filter((row) =>
      row.tests.some((t) => /^Test timed out in /.test(t.message))
    )
    .map((row) => row.file);
  if (slow.length) {
    if (retry) throw new Error("Repeated timeout in " + slow.join(", "));
    console.log("Retrying timed-out files serially", slow);
    for (const [file, row] of run(slow, true)) rows.set(file, row);
  }
  return rows;
}

try {
  // Corepack can't download a tool in the jail. Expose the installed pnpm.
  const version = manifest(REPO).packageManager.split("@")[1].split("+")[0];
  const pnpm = path.join(
    os.homedir(),
    ".cache/node/corepack/v1/pnpm",
    version,
    "bin/pnpm.cjs"
  );
  if (fs.existsSync(pnpm)) {
    fs.symlinkSync(pnpm, path.join(home, "pnpm"));
    process.env.PATH = home + path.delimiter + process.env.PATH;
  }
  const rows = [...run([]).values()];
  fs.writeFileSync(report, JSON.stringify(rows, null, 2) + "\n");
  console.log(mode, rows.length, "files");
  const { failed, blocked, schemas } = suiteCounts(rows, ordinary);
  if (strict) {
    counts("without", {
      "tests.withoutSource.failed": failed,
      "tests.withoutSource.blocked": blocked,
    });
  } else {
    fs.writeFileSync(
      path.join(work, "schema-tests.tsv"),
      schemas
        .map(([file, name]) => file + "\t" + name + "\n")
        .sort()
        .join("")
    );
    counts("packed", {
      "tests.failed": failed,
      "schema.tests.failed": schemas.length,
    });
  }
} finally {
  fs.rmSync(home, { recursive: true, force: true });
}
