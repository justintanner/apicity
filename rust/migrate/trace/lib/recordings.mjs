// The recordings Polly replays: a fingerprint to prove a run left them as
// they were, and the list of them to tell which ones no traced call used.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { RECORDINGS_DIR } from "./paths.mjs";

const RECORDING_FILE = "recording.har";

/** Every file under `directory`, as sorted paths relative to it. */
function listFiles(directory, prefix = "") {
  const files = [];
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...listFiles(path.join(directory, entry.name), relative));
    } else {
      files.push(relative);
    }
  }
  return files;
}

/**
 * One hash over the name and content of every file under tests/recordings.
 * Taken before and after a run: a difference means a recording was written,
 * changed or removed.
 */
export function recordingsFingerprint() {
  const hash = createHash("sha256");
  for (const file of listFiles(RECORDINGS_DIR)) {
    hash.update(`${file}\0`);
    hash.update(fs.readFileSync(path.join(RECORDINGS_DIR, file)));
    hash.update("\0");
  }
  return hash.digest("hex");
}

/**
 * The directory of every recording, relative to tests/recordings, sorted:
 * the `recording` an exchange names.
 */
export function recordingIds() {
  return listFiles(RECORDINGS_DIR)
    .filter((file) => path.posix.basename(file) === RECORDING_FILE)
    .map((file) => path.posix.dirname(file));
}
