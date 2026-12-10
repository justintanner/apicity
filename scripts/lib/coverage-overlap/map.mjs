// Reading and querying a coverage-overlap map.
//
// map.json: { version, head, createdAt, scripts: { path: tables },
//   tests: { testFile: { durationMs, file: covered, tests: [{ id, name,
//   durationMs, covered }] } } }, where covered = { path: { s, f, b } } holds
// encodeIds() lists of statement, function and branch-location ids, and
// `file` is the test file's own window (import time, beforeAll/afterAll and
// the gaps between tests).
import fs from "node:fs";
import zlib from "node:zlib";
import { decodeIds } from "./units.mjs";

export const KINDS = ["s", "f", "b"];

export function readMap(file) {
  const raw = fs.readFileSync(file);
  const text = file.endsWith(".gz")
    ? zlib.gunzipSync(raw).toString("utf-8")
    : raw.toString("utf-8");
  return JSON.parse(text);
}

export function writeMap(file, map) {
  const text = JSON.stringify(map);
  fs.writeFileSync(file, file.endsWith(".gz") ? zlib.gzipSync(text) : text);
}

// A dense numbering of every unit of every source file in the map:
// index(path, kind, id) -> global unit number.
export function unitIndex(map) {
  const base = new Map();
  const names = [];
  let next = 0;
  for (const path of Object.keys(map.scripts).sort()) {
    const tables = map.scripts[path];
    const sizes = {
      s: tables.statements.length,
      f: tables.functions.length,
      b: tables.locations,
    };
    const offsets = {};
    for (const kind of KINDS) {
      offsets[kind] = next;
      for (let id = 0; id < sizes[kind]; id += 1) names.push([path, kind, id]);
      next += sizes[kind];
    }
    base.set(path, offsets);
  }
  return {
    size: next,
    names,
    kindOf: (unit) => names[unit][1],
    ids(covered) {
      const out = [];
      for (const [path, kinds] of Object.entries(covered ?? {})) {
        const offsets = base.get(path);
        if (!offsets) throw new Error(`${path} is covered but has no tables`);
        for (const kind of KINDS) {
          for (const id of decodeIds(kinds[kind])) out.push(offsets[kind] + id);
        }
      }
      return out;
    },
  };
}

// Every unit a test file covers: its own window and all its tests.
export function fileUnits(index, entry) {
  const set = new Set(index.ids(entry.file));
  for (const test of entry.tests) {
    for (const unit of index.ids(test.covered)) set.add(unit);
  }
  return set;
}

// Human-readable name of a unit, e.g. "packages/x/src/a.ts:12:4 branch if[1]".
export function describeUnit(map, index, unit) {
  const [path, kind, id] = index.names[unit];
  const tables = map.scripts[path];
  if (kind === "s") {
    const [line, column] = tables.statements[id];
    return `${path}:${line}:${column} statement`;
  }
  if (kind === "f") {
    const [name, line, column] = tables.functions[id];
    return `${path}:${line}:${column} function ${name}`;
  }
  let next = 0;
  for (const [type, line, column, , , count] of tables.branches) {
    if (id < next + count) {
      return `${path}:${line}:${column} branch ${type}[${id - next}]`;
    }
    next += count;
  }
  return `${path} branch #${id}`;
}
