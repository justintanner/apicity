// Reads what the workers wrote: one JSON-lines file per test file under
// <work>/files. A worker writes a record again whenever it changes, so the
// last line of each record is the one that counts.
import fs from "node:fs";
import path from "node:path";

/** Code-unit order, the same on every machine. */
export function compareText(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** A test name, with null (outside any test) first. */
function compareTestName(a, b) {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return compareText(a, b);
}

function recordKey(test, number) {
  return `${test === null ? "\u0000" : `\u0001${test}`}\u0000${number}`;
}

function emptyFile() {
  return {
    file: null,
    ended: false,
    startedAt: null,
    endedAt: null,
    clients: new Map(),
    calls: new Map(),
    loose: new Map(),
    notes: [],
    classes: {},
  };
}

/** Put one line where it belongs; a later line replaces an earlier one. */
function addLine(target, line) {
  if (line.t === "file") {
    target.file = line.file;
    target.startedAt = line.at ?? null;
  } else if (line.t === "end") {
    target.ended = true;
    target.endedAt = line.at ?? null;
  } else if (line.t === "client") target.clients.set(line.index, line);
  else if (line.t === "call") {
    target.calls.set(recordKey(line.test, line.seq), line);
  } else if (line.t === "exchange") {
    target.loose.set(recordKey(line.test, line.n), line);
  } else if (line.t === "note") target.notes.push(line);
  else if (line.t === "classes") target.classes = line.counts;
}

function readWorkerFile(file) {
  const target = emptyFile();
  for (const text of fs.readFileSync(file, "utf8").split("\n")) {
    if (text !== "") addLine(target, JSON.parse(text));
  }
  return target;
}

function sortedCalls(calls) {
  return [...calls.values()].sort(
    (a, b) => compareTestName(a.test, b.test) || a.seq - b.seq
  );
}

function sortedLoose(loose) {
  return [...loose.values()].sort(
    (a, b) => compareTestName(a.test, b.test) || a.n - b.n
  );
}

/**
 * Every test file the workers saw, sorted by path, each with its clients,
 * its calls (by test name, then sequence) and its unattributed exchanges.
 */
export function collectFiles(work) {
  const directory = path.join(work, "files");
  if (!fs.existsSync(directory)) return [];
  const files = [];
  for (const name of fs.readdirSync(directory).sort()) {
    if (!name.endsWith(".jsonl")) continue;
    const raw = readWorkerFile(path.join(directory, name));
    if (raw.file === null) continue;
    files.push({
      file: raw.file,
      ended: raw.ended,
      // The time the worker lived, when it wrote both ends of it down.
      window:
        raw.startedAt !== null && raw.endedAt !== null
          ? { from: raw.startedAt, to: raw.endedAt }
          : null,
      clients: raw.clients,
      calls: sortedCalls(raw.calls),
      loose: sortedLoose(raw.loose),
      notes: raw.notes,
      classes: raw.classes,
    });
  }
  return files.sort((a, b) => compareText(a.file, b.file));
}

/** The guard violations of a run, one object per refused action. */
export function collectViolations(work) {
  const file = path.join(work, "violations.jsonl");
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter((text) => text !== "")
    .map((text) => JSON.parse(text));
}
