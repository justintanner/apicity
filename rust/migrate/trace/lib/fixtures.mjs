// An index of tests/fixtures by content. A test that uploads a file reads it
// from there, so a recorded argument with the same sha256 can name the file
// instead of carrying megabytes of base64.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { FIXTURES_DIR, repoRelative } from "./paths.mjs";

/** Bytes up to this size are inlined, so only larger files need an entry. */
const INLINE_BYTES_LIMIT = 4096;

/** Every file under `directory`, sorted, as absolute paths. */
function listFiles(directory) {
  const files = [];
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(full));
    else if (entry.isFile()) files.push(full);
  }
  return files;
}

/**
 * `{ sha256: "tests/fixtures/…" }` for every fixture too large to inline.
 * Two files with the same bytes keep the path that sorts first.
 */
export function fixtureIndex() {
  const index = {};
  for (const file of listFiles(FIXTURES_DIR)) {
    if (fs.statSync(file).size <= INLINE_BYTES_LIMIT) continue;
    const sha256 = createHash("sha256")
      .update(fs.readFileSync(file))
      .digest("hex");
    index[sha256] ??= repoRelative(file);
  }
  return index;
}
