// Reads the recordings an exchange names: tests/recordings/<recording>/
// recording.har. Polly matched each replayed request to the entry with its
// `_id` and `_order`, so the pair an exchange carries names one entry.
import fs from "node:fs";
import path from "node:path";

import { RECORDINGS_DIR } from "./paths.mjs";

function entryKey(id, order) {
  return `${id} ${order}`;
}

/** The entries of one recording, by `_id` and `_order`. */
function readEntries(recording) {
  const file = path.join(RECORDINGS_DIR, recording, "recording.har");
  const entries = new Map();
  if (!fs.existsSync(file)) return entries;
  const har = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const entry of har.log?.entries ?? []) {
    entries.set(entryKey(entry._id, entry._order), entry);
  }
  return entries;
}

/** The response body of an entry as text, or undefined when it has none. */
function bodyText(entry) {
  const content = entry.response?.content;
  if (typeof content?.text !== "string") return undefined;
  if (content.encoding !== "base64") return content.text;
  return Buffer.from(content.text, "base64").toString("utf8");
}

/**
 * The response body of an entry as `JSON.stringify` writes its parsed form,
 * or undefined when the body is not JSON. Two answers are the same answer
 * when these texts are equal.
 */
export function answerJson(entry) {
  const text = bodyText(entry);
  if (text === undefined) return undefined;
  try {
    return JSON.stringify(JSON.parse(text));
  } catch {
    return undefined;
  }
}

/**
 * `entryFor(exchange)` returns the recorded entry an exchange replayed, or
 * undefined when the recording has no such entry. Each recording is read
 * once.
 */
export function createRecordingReader() {
  const recordings = new Map();
  return function entryFor(exchange) {
    if (exchange.id === null || exchange.order === null) return undefined;
    let entries = recordings.get(exchange.recording);
    if (!entries) {
      entries = readEntries(exchange.recording);
      recordings.set(exchange.recording, entries);
    }
    return entries.get(entryKey(exchange.id, exchange.order));
  };
}
