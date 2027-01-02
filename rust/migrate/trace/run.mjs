#!/usr/bin/env node
// Runs the integration suite under the tracer and writes the trace files.
//
//   node rust/migrate/trace/run.mjs [options] [test-file …]
//
// `--help` has the options. Each line of a trace file is one endpoint call,
// as lib/merge.mjs puts it together.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { collectFiles, collectViolations } from "./lib/collect.mjs";
import { leakedNames, tracedEnvironment } from "./lib/env.mjs";
import { fixtureIndex } from "./lib/fixtures.mjs";
import { gzipText } from "../lib/gzip.mjs";
import { buildTraces, loadBinder } from "./lib/merge.mjs";
import { REPO, TRACES_DIR } from "./lib/paths.mjs";
import { recordingIds, recordingsFingerprint } from "./lib/recordings.mjs";
import { compareReports, readReport } from "./lib/report.mjs";
import { readProviderSpecs } from "./lib/specs.mjs";
import { summarize } from "./lib/summary.mjs";
import { runVitest } from "./lib/vitest-run.mjs";

/** With no test file named, the whole integration suite is traced. */
const DEFAULT_FILTER = "tests/integration/";

const USAGE = `usage: node rust/migrate/trace/run.mjs [options] [test-file …]

Runs the integration tests in replay mode with every provider endpoint call
recorded, and writes rust/spec/traces/<provider>.jsonl.gz.

  test-file …        trace only these files (default: all of ${DEFAULT_FILTER})
  --work <dir>       keep the workers' raw output in <dir>
                     (default: a temporary directory, removed afterwards)
  --merge-only       do not run the tests: merge what --work already holds
  --out <dir>        write the trace files to <dir> (default: rust/spec/traces
                     for the whole suite, <work>/traces for named test files)
  --baseline <file>  compare the test results with this vitest JSON report of
                     the untouched suite, and fail when they differ
  --check            write nothing: fail unless the trace files already in
                     the output directory are byte for byte what this run
                     would write
  --help             show this text
`;

/** The runner stops here: the message, then a non-zero exit. */
class RunError extends Error {}

function takeValue(argv, index, flag) {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("--")) {
    throw new RunError(`${flag} needs a value`);
  }
  return value;
}

/** Read the command line into options. */
function parseArgs(argv) {
  const options = {
    filters: [],
    mergeOnly: false,
    check: false,
    help: false,
    maxWorkers: undefined,
  };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--merge-only") options.mergeOnly = true;
    else if (arg === "--check") options.check = true;
    else if (arg === "--max-workers") {
      const value = takeValue(argv, index, arg);
      if (!/^[1-9]\d*$/.test(value)) {
        throw new RunError(`${arg} must be a positive integer`);
      }
      options.maxWorkers = value;
      index++;
    } else if (arg === "--work" || arg === "--out" || arg === "--baseline") {
      options[arg.slice(2)] = path.resolve(takeValue(argv, index, arg));
      index++;
    } else if (arg.startsWith("--")) {
      throw new RunError(`unknown option ${arg}\n\n${USAGE}`);
    } else options.filters.push(arg);
  }
  if (options.mergeOnly && !options.work) {
    throw new RunError("--merge-only needs --work <dir> from an earlier run");
  }
  return options;
}

/** The directory the workers write to: the caller's, or a temporary one. */
function prepareWork(options) {
  if (options.mergeOnly) return { work: options.work, temporary: false };
  if (options.work) {
    fs.rmSync(options.work, { recursive: true, force: true });
    fs.mkdirSync(options.work, { recursive: true });
    return { work: options.work, temporary: false };
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-trace-"));
  return { work, temporary: true };
}

/**
 * Run the suite under the tracer. The recordings are fingerprinted before
 * and after: a traced run that changed one is a failed run.
 */
async function runSuite(work, env, filters, maxWorkers) {
  fs.writeFileSync(
    path.join(work, "fixtures.json"),
    JSON.stringify(fixtureIndex())
  );
  const before = recordingsFingerprint();
  const result = await runVitest({
    env,
    filters: filters.length > 0 ? filters : [DEFAULT_FILTER],
    reportFile: path.join(work, "report.json"),
    logFile: path.join(work, "vitest.log"),
    maxWorkers,
  });
  if (recordingsFingerprint() !== before) {
    throw new RunError(
      "tests/recordings changed during the run: nothing was written. " +
        "Look at `git status tests/recordings`."
    );
  }
  const run = { code: result.code, signal: result.signal, filters };
  fs.writeFileSync(path.join(work, "run.json"), JSON.stringify(run));
  return run;
}

/** The vitest run that filled `work`: its exit and the files it was given. */
function readRun(work) {
  const file = path.join(work, "run.json");
  if (!fs.existsSync(file)) {
    throw new RunError(`${work} holds no finished run (run.json is missing)`);
  }
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/** The tracer's own errors, which the workers wrote down as notes. */
function tracerErrors(files) {
  const errors = [];
  for (const file of files) {
    for (const note of file.notes) {
      if (note.kind === "tracer-error")
        errors.push({ file: file.file, ...note });
    }
  }
  return errors;
}

function describeProblem(problem) {
  return `  ${JSON.stringify(problem)}`;
}

/** Stop unless the run was clean: no refused action, no tracer error. */
function requireCleanRun(work, files) {
  const violations = collectViolations(work);
  if (violations.length > 0) {
    throw new RunError(
      `the guards refused ${violations.length} action(s); nothing was ` +
        `written:\n${violations.slice(0, 20).map(describeProblem).join("\n")}`
    );
  }
  const errors = tracerErrors(files);
  if (errors.length > 0) {
    throw new RunError(
      `the tracer itself failed ${errors.length} time(s); nothing was ` +
        `written:\n${errors.slice(0, 20).map(describeProblem).join("\n")}`
    );
  }
  const unfinished = files.filter((file) => !file.ended);
  if (unfinished.length > 0) {
    const names = unfinished.map((file) => `  ${file.file}`).join("\n");
    throw new RunError(
      `${unfinished.length} test file(s) did not finish; nothing was ` +
        `written:\n${names}`
    );
  }
}

/** JSON lines: one object per line, a newline after each. */
function jsonLines(lines) {
  return lines.map((line) => `${JSON.stringify(line)}\n`).join("");
}

/** The text of every output file, by file name. */
function renderOutputs(traces, summary) {
  const byProvider = new Map();
  for (const { line } of traces.calls) {
    const lines = byProvider.get(line.provider) ?? [];
    lines.push(line);
    byProvider.set(line.provider, lines);
  }
  const texts = new Map();
  for (const provider of [...byProvider.keys()].sort()) {
    texts.set(`${provider}.jsonl.gz`, jsonLines(byProvider.get(provider)));
  }
  texts.set("unattributed.jsonl.gz", jsonLines(traces.unattributed));
  texts.set("summary.json", `${JSON.stringify(summary, null, 2)}\n`);
  return texts;
}

/** Stop if a value that was kept out of the run shows up in the output. */
function requireNoLeak(texts, withheld) {
  for (const [name, text] of texts) {
    const leaked = leakedNames(text, withheld);
    if (leaked.length === 0) continue;
    throw new RunError(
      `${name} holds the value of ${leaked.join(", ")}, which the run ` +
        "was not given; nothing was written"
    );
  }
}

/** Whether a file in the output directory is one this tool writes. */
function isTraceFile(name) {
  return name.endsWith(".jsonl.gz") || name === "summary.json";
}

/** Write through a rename, so a reader never sees half a file. */
function writeFile(file, bytes) {
  const partial = `${file}.partial`;
  fs.writeFileSync(partial, bytes);
  fs.renameSync(partial, file);
}

/** The bytes of an output file: gzip for a trace, the text otherwise. */
function outputBytes(name, text) {
  return name.endsWith(".gz") ? gzipText(text) : Buffer.from(text, "utf8");
}

/** Write the output files and remove trace files of an earlier run. */
function writeOutputs(out, texts) {
  fs.mkdirSync(out, { recursive: true });
  for (const name of fs.readdirSync(out)) {
    if (isTraceFile(name) && !texts.has(name)) fs.rmSync(path.join(out, name));
  }
  for (const [name, text] of texts) {
    writeFile(path.join(out, name), outputBytes(name, text));
  }
}

/**
 * The names of the files that differ from what this run would write: one
 * that is missing, one with other bytes, and a trace file this run would
 * not write at all.
 */
function differingOutputs(out, texts) {
  const differing = [];
  const present = fs.existsSync(out) ? fs.readdirSync(out) : [];
  for (const name of present) {
    if (isTraceFile(name) && !texts.has(name)) differing.push(name);
  }
  for (const [name, text] of texts) {
    const file = path.join(out, name);
    const same =
      fs.existsSync(file) &&
      fs.readFileSync(file).equals(outputBytes(name, text));
    if (!same) differing.push(name);
  }
  return differing.sort();
}

/** Compare instead of writing; returns whether every file is the same. */
function checkOutputs(out, texts) {
  const differing = differingOutputs(out, texts);
  if (differing.length === 0) {
    console.log(
      `check: ${texts.size} files in ${displayPath(out)} are the same`
    );
    return true;
  }
  console.log(
    `check: ${differing.length} file(s) differ in ${displayPath(out)}`
  );
  for (const name of differing) console.log(`  ${name}`);
  return false;
}

/** A path inside the repository relative to it, any other as it is. */
function displayPath(target) {
  const relative = path.relative(REPO, target);
  return relative === "" || relative.startsWith("..") ? target : relative;
}

function printCounts(title, rows) {
  console.log(title);
  for (const [label, value] of rows) {
    console.log(`  ${String(value).padStart(7)}  ${label}`);
  }
}

/** The summary, as the lines a person reads. */
function printSummary(summary, run) {
  const { testFiles, tests, calls, endpoints, inputs } = summary;
  const { exchanges, recordings } = summary;
  console.log(`vitest exit code: ${run.code}`);
  console.log(`test files: ${JSON.stringify(testFiles.results)}`);
  console.log(`tests:      ${JSON.stringify(tests.results)}`);
  printCounts("calls", [
    ["test files run", testFiles.run],
    ["test files with at least one endpoint call", testFiles.withCalls],
    ["endpoint calls recorded", calls.total],
    ["of them made from inside another call", calls.nested],
    ["of them made outside any test", calls.outsideTests],
    ["returned", calls.outcomes.ok ?? 0],
    ["threw", calls.outcomes.error ?? 0],
    ["never settled", calls.outcomes.pending ?? 0],
    ["returned the recorded answer unchanged", calls.returnedTheRecordedAnswer],
  ]);
  printCounts("catalog endpoints", [
    ["calls mapped to a catalog endpoint", endpoints.mapped],
    ["calls not mapped", endpoints.unmapped],
    ...Object.entries(endpoints.byKind).map(([kind, count]) => [
      `function kind: ${kind}`,
      count,
    ]),
  ]);
  for (const row of endpoints.unmappedAccessPaths) {
    console.log(`  ${String(row.count).padStart(7)}  unmapped ${row.function}`);
  }
  printCounts("inputs", [
    ["recovered and verified through bindArguments", inputs.recoveredExactly],
    ["recovered, with a note", inputs.recoveredWithNote],
    ["recovered against variantOf", inputs.recoveredAgainstVariantOf],
    ["recovered against legacyOf", inputs.recoveredAgainstLegacyOf],
    ["not recovered", inputs.notRecovered],
  ]);
  for (const row of inputs.notes) {
    console.log(`  ${String(row.count).padStart(7)}  ${row.note}`);
  }
  printCounts("exchanges", [
    ["attributed to a call", exchanges.attributed],
    ["unattributed", exchanges.unattributed],
    ["attributed but never answered", exchanges.attributedWithoutAnswer],
    ["calls with no exchange", exchanges.callsWithNone],
    ["calls with one exchange", exchanges.callsWithOne],
    ["calls with more than one", exchanges.callsWithMoreThanOne],
    ...Object.entries(exchanges.checkedAgainstRecordings).map(
      ([state, count]) => [`entry in its recording.har: ${state}`, count]
    ),
  ]);
  printCounts("recordings", [
    ["recordings under tests/recordings", recordings.total],
    ["used by at least one call", recordings.usedByCalls],
    ["used by no call (listed in summary.json)", recordings.notUsedByCalls],
  ]);
}

/** Compare with the untouched suite; returns whether the results agree. */
function checkBaseline(baselineFile, reportFile) {
  const comparison = compareReports(
    readReport(baselineFile),
    readReport(reportFile)
  );
  console.log("baseline (same test files, untouched suite)");
  console.log(`  files: ${JSON.stringify(comparison.baseline.files)}`);
  console.log(`  tests: ${JSON.stringify(comparison.baseline.tests)}`);
  console.log("traced");
  console.log(`  files: ${JSON.stringify(comparison.traced.files)}`);
  console.log(`  tests: ${JSON.stringify(comparison.traced.tests)}`);
  const differences = [...comparison.files, ...comparison.tests];
  console.log(`differences: ${differences.length}`);
  for (const difference of differences.slice(0, 50)) {
    console.log(describeProblem(difference));
  }
  return differences.length === 0;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return 0;
  }
  const { work, temporary } = prepareWork(options);
  const specs = readProviderSpecs();
  const { env, withheld } = tracedEnvironment(process.env, specs, work);
  const run = options.mergeOnly
    ? readRun(work)
    : await runSuite(work, env, options.filters, options.maxWorkers);

  const files = collectFiles(work);
  requireCleanRun(work, files);
  const reportFile = path.join(work, "report.json");
  const traces = buildTraces({
    files,
    specs,
    binder: await loadBinder(),
    fixtures: fixtureIndex(),
  });
  const summary = summarize({
    traces,
    files,
    report: readReport(reportFile),
    recordings: recordingIds(),
  });
  const texts = renderOutputs(traces, summary);
  requireNoLeak(texts, withheld);

  // Named test files give a partial trace, which never goes where the
  // whole suite's trace lives unless --out says so.
  const partial = run.filters.length > 0;
  const out = options.out ?? (partial ? path.join(work, "traces") : TRACES_DIR);
  printSummary(summary, run);
  const unchanged = options.check ? checkOutputs(out, texts) : true;
  if (!options.check) {
    writeOutputs(out, texts);
    console.log(`written to ${displayPath(out)}`);
  }

  const agrees = options.baseline
    ? checkBaseline(options.baseline, reportFile)
    : true;
  // The raw output of a partial run is where its traces are: keep it.
  if (temporary && !partial) fs.rmSync(work, { recursive: true, force: true });
  else console.log(`raw worker output kept in ${work}`);
  return run.code === 0 && agrees && unchanged ? 0 : 1;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error) => {
    console.error(error instanceof RunError ? error.message : error);
    process.exitCode = 1;
  }
);
