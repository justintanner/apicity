// Unit tables of one source file and the compact id lists of the map.
//
// A file's units are its istanbul statements, functions and branch
// locations, in ast-v8-to-istanbul's AST order; a branch with N locations
// takes N consecutive location ids. `digest` hashes the tables, so two maps
// (or two scripts) that disagree about a file are caught. `merged` lists the
// units the probe could not attribute (see probe.mjs).
import { createHash } from "node:crypto";

export function digestTables(tables, reads) {
  const merged = { s: [], f: [], b: [] };
  for (const kind of ["s", "f", "b"]) {
    reads[kind].forEach((read, id) => {
      if (read === null) merged[kind].push(id);
    });
  }
  const locations = tables.branches.reduce((sum, b) => sum + b[5], 0);
  const digest = createHash("sha256")
    .update(JSON.stringify(tables))
    .digest("hex")
    .slice(0, 16);
  return { digest, ...tables, locations, merged };
}

// Sorted ids as "a-b" runs: import-time statements are long contiguous runs.
export function encodeIds(ids) {
  const parts = [];
  for (let i = 0; i < ids.length; ) {
    let j = i;
    while (j + 1 < ids.length && ids[j + 1] === ids[j] + 1) j += 1;
    parts.push(i === j ? `${ids[i]}` : `${ids[i]}-${ids[j]}`);
    i = j + 1;
  }
  return parts.join(",");
}

export function decodeIds(text) {
  const ids = [];
  if (!text) return ids;
  for (const part of text.split(",")) {
    const dash = part.indexOf("-");
    if (dash === -1) {
      ids.push(Number(part));
    } else {
      const end = Number(part.slice(dash + 1));
      for (let k = Number(part.slice(0, dash)); k <= end; k += 1) ids.push(k);
    }
  }
  return ids;
}
