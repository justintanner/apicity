// Where a worker writes what it saw: one JSON object per line, appended as
// soon as it is known, so a test file that dies still leaves its lines. The
// runner reads every file under <work>/files when vitest has finished.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { WORK_ENV } from "../lib/paths.mjs";

// Kept from load time: a test that stubs `fs` must not redirect these.
const appendFileSync = fs.appendFileSync;
const mkdirSync = fs.mkdirSync;
const readFileSync = fs.readFileSync;

let sinkFile;

/** The work directory the runner made for this run. */
export function workDirectory() {
  const work = process.env[WORK_ENV];
  if (!work) {
    throw new Error(
      `trace: ${WORK_ENV} is not set. ` +
        "Start the tracer with `node rust/migrate/trace/run.mjs`."
    );
  }
  return work;
}

/** One output file per test file, named by a hash of its path. */
export function openSink(testFile) {
  const directory = path.join(workDirectory(), "files");
  mkdirSync(directory, { recursive: true });
  const name = createHash("sha1").update(testFile).digest("hex");
  sinkFile = path.join(directory, `${name}.jsonl`);
}

/** Append one line. Synchronous, so it is on disk before the test goes on. */
export function writeLine(line) {
  if (!sinkFile) throw new Error("trace: a line was written before openSink");
  appendFileSync(sinkFile, `${JSON.stringify(line)}\n`);
}

/** A JSON file the runner left in the work directory. */
export function readWorkJson(name) {
  return JSON.parse(readFileSync(path.join(workDirectory(), name), "utf8"));
}
