// Reads a vitest JSON report and compares two of them: the suite as it is,
// and the suite under the tracer. The tracer must not change what a test
// observes, so the two must agree on every test.
import fs from "node:fs";

import { compareText } from "./collect.mjs";
import { REPO } from "./paths.mjs";

/** A report's file path, relative to the repository. */
function relativeName(name) {
  const prefix = `${REPO}/`;
  return name.startsWith(prefix) ? name.slice(prefix.length) : name;
}

/** "suite > nested suite > test", as the tracer names a test. */
function testName(assertion) {
  return [...assertion.ancestorTitles, assertion.title].join(" > ");
}

/**
 * `files` maps each test file to its status, `tests` each test to a list of
 * statuses: a name can repeat within a file, and the list keeps them all.
 */
export function readReport(file) {
  const report = JSON.parse(fs.readFileSync(file, "utf8"));
  const files = new Map();
  const tests = new Map();
  for (const result of report.testResults) {
    const name = relativeName(result.name);
    files.set(name, result.status);
    for (const assertion of result.assertionResults) {
      const key = `${name} > ${testName(assertion)}`;
      const statuses = tests.get(key) ?? [];
      statuses.push(assertion.status);
      tests.set(key, statuses);
    }
  }
  return { files, tests };
}

/** How many entries of a status map have each status. */
export function statusCounts(map) {
  const counts = {};
  for (const value of map.values()) {
    for (const status of Array.isArray(value) ? value : [value]) {
      counts[status] = (counts[status] ?? 0) + 1;
    }
  }
  return counts;
}

/** The part of a status map whose keys belong to one of `files`. */
function withinFiles(map, files, fileOf) {
  const out = new Map();
  for (const [key, value] of map) {
    if (files.has(fileOf(key))) out.set(key, value);
  }
  return out;
}

function sameStatus(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Keys whose status differs, or that only one side has. */
function differences(baseline, traced) {
  const out = [];
  const keys = new Set([...baseline.keys(), ...traced.keys()]);
  for (const key of [...keys].sort(compareText)) {
    const before = baseline.get(key) ?? null;
    const after = traced.get(key) ?? null;
    if (sameStatus(before, after)) continue;
    out.push({ name: key, baseline: before, traced: after });
  }
  return out;
}

/**
 * Compare the traced run with the baseline over the files the traced run
 * ran. `files` and `tests` list every disagreement; both empty means the
 * tracer changed no result.
 */
export function compareReports(baseline, traced) {
  const scope = new Set(traced.files.keys());
  const baselineFiles = withinFiles(baseline.files, scope, (key) => key);
  const baselineTests = withinFiles(
    baseline.tests,
    scope,
    (key) => key.split(" > ")[0]
  );
  return {
    baseline: {
      files: statusCounts(baselineFiles),
      tests: statusCounts(baselineTests),
    },
    traced: {
      files: statusCounts(traced.files),
      tests: statusCounts(traced.tests),
    },
    files: differences(baselineFiles, traced.files),
    tests: differences(baselineTests, traced.tests),
  };
}
