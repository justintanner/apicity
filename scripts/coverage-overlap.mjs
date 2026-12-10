#!/usr/bin/env node
// Per-test branch coverage of the replay suite, and what it overlaps.
//
//   pnpm run coverage:overlap -- measure [--out DIR] [--workers N]
//       [--verify N] [--allow-busy] [test files...]
//     One replay run of the suite (or the named files) under V8 coverage,
//     attributed per test file and per test; writes DIR/map.json.gz.
//   pnpm run coverage:overlap -- analyze --map MAP [--out FILE]
//     Units each test file and each test covers, and those no other test
//     file (or test) covers; writes the analysis JSON.
//   pnpm run coverage:overlap -- compare --before MAP --after MAP
//       [--drop FILE]... [--drop-test FILE::NAME]...
//     Whether the suite's covered units are identical in both maps; --drop
//     removes files or tests from the after map first, to preview a
//     deletion. Exits 1 when a branch (or any unit) is lost.
//
// What it cannot see: code run in child processes (scripts the tests spawn),
// files outside packages/*/src and scripts/, and a branch whose istanbul
// location is shared by two AST nodes (`merged` in the map's tables).
import { spawnSync, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import {
  describeUnit,
  fileUnits,
  readMap,
  unitIndex,
  writeMap,
} from "./lib/coverage-overlap/map.mjs";
import { CROSS_CUTTING_TESTS } from "./lib/cross-cutting-tests.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const options = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--") continue;
    if (!arg.startsWith("--")) {
      options._.push(arg);
      continue;
    }
    const [key, inline] = arg.slice(2).split("=", 2);
    const flag = ["allow-busy", "keep-work"].includes(key);
    const value = flag ? true : (inline ?? argv[(i += 1)]);
    if (["drop", "drop-test"].includes(key)) {
      (options[key] ??= []).push(value);
    } else {
      options[key] = value;
    }
  }
  return options;
}

function busyVitest() {
  try {
    return execFileSync("pgrep", ["-af", "vitest"], { encoding: "utf-8" })
      .split("\n")
      .filter((line) => line && !line.includes("coverage-overlap.mjs"))
      .filter((line) => !line.startsWith(`${process.pid} `));
  } catch {
    return [];
  }
}

function measure(options) {
  const out = path.resolve(options.out ?? "coverage-overlap");
  const work = path.join(out, ".work");
  const workers = Number(options.workers ?? 4);
  if (!options["allow-busy"]) {
    const busy = busyVitest();
    if (busy.length) {
      console.error(
        "coverage-overlap: another vitest is running; a measuring run is a " +
          "full suite, so it waits for a quiet box (--allow-busy overrides):\n" +
          busy.join("\n")
      );
      return 2;
    }
  }
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const results = path.join(work, "results.json");
  const raw = path.join(work, "raw.json");
  const started = Date.now();
  const run = spawnSync(
    path.join(root, "node_modules", ".bin", "vitest"),
    [
      "run",
      "--config",
      "scripts/lib/coverage-overlap/vitest.config.mjs",
      `--maxWorkers=${workers}`,
      "--reporter=dot",
      "--reporter=json",
      `--outputFile.json=${results}`,
      ...options._,
    ],
    {
      cwd: root,
      stdio: "inherit",
      env: {
        ...process.env,
        COVERAGE_OVERLAP_ROOT: root,
        COVERAGE_OVERLAP_RECORDS: path.join(work, "records"),
        COVERAGE_OVERLAP_RAW: raw,
        COVERAGE_OVERLAP_TMP: path.join(work, "vitest"),
        COVERAGE_OVERLAP_VERIFY: String(options.verify ?? 0),
      },
    }
  );
  const wallMs = Date.now() - started;
  if (!fs.existsSync(raw) || !fs.existsSync(results)) {
    console.error("coverage-overlap: the run wrote no coverage map");
    return run.status || 1;
  }
  const coverage = JSON.parse(fs.readFileSync(raw, "utf-8"));
  const report = JSON.parse(fs.readFileSync(results, "utf-8"));
  const tests = {};
  const failures = [];
  for (const result of report.testResults) {
    const file = path.relative(root, result.name).split(path.sep).join("/");
    const entry = coverage.tests[file] ?? { file: {}, tests: [] };
    const durations = new Map();
    for (const assertion of result.assertionResults) {
      const name = [...assertion.ancestorTitles, assertion.title].join(" > ");
      durations.set(
        name,
        (durations.get(name) ?? 0) + (assertion.duration ?? 0)
      );
      if (assertion.status === "failed") failures.push(`${file} > ${name}`);
    }
    tests[file] = {
      durationMs: Math.round(result.endTime - result.startTime),
      status: result.status,
      skipped: result.assertionResults.filter(
        (a) => a.status !== "passed" && a.status !== "failed"
      ).length,
      file: entry.file,
      tests: entry.tests.map((test) => ({
        ...test,
        durationMs: Math.round(durations.get(test.name) ?? 0),
      })),
    };
    if (result.status === "failed" && !result.assertionResults.length) {
      failures.push(`${file}: ${result.message}`);
    }
  }
  const head = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf-8",
  }).trim();
  const dirty =
    execFileSync("git", ["status", "--porcelain"], {
      cwd: root,
      encoding: "utf-8",
    }).trim() !== "";
  const map = {
    version: 1,
    head,
    dirty,
    createdAt: new Date().toISOString(),
    workers,
    wallMs,
    filter: options._,
    failures,
    scripts: coverage.scripts,
    tests,
  };
  const mapFile = path.join(out, "map.json.gz");
  writeMap(mapFile, map);
  if (!options["keep-work"]) fs.rmSync(work, { recursive: true, force: true });
  const testCount = Object.values(tests).reduce(
    (n, t) => n + t.tests.length,
    0
  );
  console.log(
    `coverage-overlap: ${Object.keys(tests).length} files, ${testCount} tests, ` +
      `${failures.length} failures, ${(wallMs / 1000).toFixed(0)}s -> ${path.relative(root, mapFile)}`
  );
  return run.status ?? 1;
}

function recordingHint(file) {
  const text = fs.existsSync(path.join(root, file))
    ? fs.readFileSync(path.join(root, file), "utf-8")
    : "";
  return /\bsetupPolly\s*\(/.test(text);
}

function analyze(options) {
  if (!options.map) throw new Error("analyze needs --map");
  const map = readMap(options.map);
  const index = unitIndex(map);
  const files = Object.keys(map.tests).sort();
  const coverers = new Uint32Array(index.size);
  const unitsOf = new Map();
  for (const file of files) {
    const units = fileUnits(index, map.tests[file]);
    unitsOf.set(file, units);
    for (const unit of units) coverers[unit] += 1;
  }
  const crossCutting = new Set(CROSS_CUTTING_TESTS);
  const count = (units, pick) => {
    const out = { s: 0, f: 0, b: 0 };
    for (const unit of units) if (pick(unit)) out[index.kindOf(unit)] += 1;
    return out;
  };
  const rows = [];
  for (const file of files) {
    const entry = map.tests[file];
    const units = unitsOf.get(file);
    const unique = count(units, (u) => coverers[u] === 1);
    // Within the file: how many of its windows (own window, each test) cover a unit.
    const own = new Set(index.ids(entry.file));
    const perTest = entry.tests.map((test) => new Set(index.ids(test.covered)));
    const inFile = new Map();
    for (const unit of own) inFile.set(unit, 1);
    for (const set of perTest)
      for (const unit of set) inFile.set(unit, (inFile.get(unit) ?? 0) + 1);
    const tests = entry.tests.map((test, i) => {
      const uniqueTest = count(
        perTest[i],
        (u) => coverers[u] === 1 && inFile.get(u) === 1
      );
      return {
        name: test.name,
        durationMs: test.durationMs,
        covered: count(perTest[i], () => true),
        unique: uniqueTest,
      };
    });
    rows.push({
      file,
      durationMs: entry.durationMs,
      status: entry.status,
      tests: tests.length,
      covered: count(units, () => true),
      unique,
      recording: recordingHint(file),
      crossCutting: crossCutting.has(file),
      testRows: tests,
    });
  }
  const suite = count(
    {
      [Symbol.iterator]: function* () {
        for (let u = 0; u < index.size; u += 1) if (coverers[u] > 0) yield u;
      },
    },
    () => true
  );
  const analysis = {
    head: map.head,
    createdAt: map.createdAt,
    suite: {
      files: files.length,
      tests: rows.reduce((n, r) => n + r.tests, 0),
      covered: suite,
    },
    files: rows,
  };
  const outFile =
    options.out ?? path.join(path.dirname(options.map), "analysis.json");
  fs.writeFileSync(outFile, `${JSON.stringify(analysis, null, 1)}\n`);
  const candidates = rows.filter((r) => r.unique.b === 0);
  console.log(
    `coverage-overlap: ${files.length} files, ${analysis.suite.tests} tests; suite covers ` +
      `${suite.b} branch locations, ${suite.f} functions, ${suite.s} statements; ` +
      `${candidates.length} files cover no branch of their own -> ${outFile}`
  );
  return 0;
}

function suiteUnits(map, index, dropFiles = new Set(), dropTests = new Set()) {
  const covered = new Set();
  for (const [file, entry] of Object.entries(map.tests)) {
    if (dropFiles.has(file)) continue;
    for (const unit of index.ids(entry.file)) covered.add(unit);
    for (const test of entry.tests) {
      if (dropTests.has(`${file}::${test.name}`)) continue;
      for (const unit of index.ids(test.covered)) covered.add(unit);
    }
  }
  return covered;
}

function compare(options) {
  if (!options.before || !options.after)
    throw new Error("compare needs --before and --after");
  const before = readMap(options.before);
  const after = readMap(options.after);
  const differing = Object.keys(before.scripts).filter(
    (p) =>
      after.scripts[p] && after.scripts[p].digest !== before.scripts[p].digest
  );
  // Units are keyed by their index in the file's tables, so two tables that
  // agree on every unit's kind and start may be compared even when an end
  // column moved: Vite rewrites a dynamic import() of a file that exists
  // differently from one that does not, which shifts the source-mapped end of
  // the enclosing expression without changing the source.
  const starts = {
    statements: (u) => u.slice(0, 2),
    functions: (u) => u.slice(0, 3),
    branches: (u) => [...u.slice(0, 3), u[5]],
  };
  const sameUnits = (x, y) =>
    Object.entries(starts).every(
      ([kind, start]) =>
        x[kind].length === y[kind].length &&
        x[kind].every(
          (u, i) =>
            JSON.stringify(start(u)) === JSON.stringify(start(y[kind][i]))
        )
    );
  const mismatched = differing.filter(
    (p) => !sameUnits(before.scripts[p], after.scripts[p])
  );
  const shifted = differing.filter((p) => !mismatched.includes(p));
  if (shifted.length) {
    console.error(
      `coverage-overlap: same units, end positions moved (no source change): ${shifted.join(", ")}`
    );
  }
  if (mismatched.length) {
    console.error(
      `coverage-overlap: source changed between the maps: ${mismatched.join(", ")}`
    );
    return 1;
  }
  const beforeIndex = unitIndex(before);
  const afterIndex = unitIndex(after);
  const keyOf = (index, unit) => index.names[unit].join("|");
  const beforeKeys = new Set(
    [...suiteUnits(before, beforeIndex)].map((u) => keyOf(beforeIndex, u))
  );
  const afterUnits = suiteUnits(
    after,
    afterIndex,
    new Set(options.drop ?? []),
    new Set(options["drop-test"] ?? [])
  );
  const afterKeys = new Set([...afterUnits].map((u) => keyOf(afterIndex, u)));
  const lost = [...beforeKeys].filter((k) => !afterKeys.has(k));
  const gained = [...afterKeys].filter((k) => !beforeKeys.has(k));
  const byKind = (keys) => {
    const out = { s: 0, f: 0, b: 0 };
    for (const key of keys) out[key.split("|")[1]] += 1;
    return out;
  };
  const files = (m, drop) => Object.keys(m.tests).filter((f) => !drop.has(f));
  const tests = (m, dropFiles, dropTests) =>
    Object.entries(m.tests).reduce(
      (n, [file, e]) =>
        dropFiles.has(file)
          ? n
          : n +
            e.tests.filter((t) => !dropTests.has(`${file}::${t.name}`)).length,
      0
    );
  const dropFiles = new Set(options.drop ?? []);
  const dropTests = new Set(options["drop-test"] ?? []);
  const summary = {
    before: {
      files: files(before, new Set()).length,
      tests: tests(before, new Set(), new Set()),
      covered: byKind(beforeKeys),
    },
    after: {
      files: files(after, dropFiles).length,
      tests: tests(after, dropFiles, dropTests),
      covered: byKind(afterKeys),
    },
    lost: byKind(lost),
    gained: byKind(gained),
  };
  console.log(JSON.stringify(summary, null, 1));
  for (const key of lost.slice(0, 50)) {
    const [p, kind, id] = key.split("|");
    const unit = beforeIndex.names.findIndex(
      (n) => n[0] === p && n[1] === kind && n[2] === Number(id)
    );
    console.log(`lost: ${describeUnit(before, beforeIndex, unit)}`);
  }
  return lost.length ? 1 : 0;
}

// `pnpm run coverage:overlap -- compare …` passes the `--` through.
const argv = process.argv.slice(2);
const [command, ...rest] = argv[0] === "--" ? argv.slice(1) : argv;
const options = parseArgs(rest);
const commands = { measure, analyze, compare };
if (!commands[command]) {
  console.error(
    "usage: coverage-overlap.mjs measure|analyze|compare [options]"
  );
  process.exit(2);
}
process.exitCode = commands[command](options);
